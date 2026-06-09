(function () {
  const baseDesigns = [];
  let designs = [];
  let serverDesigns = [];
  const grid = document.querySelector("[data-design-grid]");
  const search = document.querySelector("[data-design-search]");
  const stitchFilter = document.querySelector("[data-stitch-filter]");
  const sort = document.querySelector("[data-design-sort]");
  const loadMore = document.querySelector("[data-load-more]");
  const countEl = document.querySelector("[data-design-count]");
  const avgEl = document.querySelector("[data-design-average]");
  const highEl = document.querySelector("[data-design-highest]");
  const rangeEl = document.querySelector("[data-design-range]");
  let lightbox;
  let editingDesign = null;
  let bulkModal = null;

  if (!grid) return;

  let visibleCount = 60;
  let filtered = designs.slice();

  function formatNumber(value) {
    if (typeof value !== "number" || Number.isNaN(value)) return "Not set";
    return value.toLocaleString();
  }

  function formatShort(value) {
    if (typeof value !== "number" || Number.isNaN(value)) return "NA";
    if (value >= 1000) return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
    return String(value);
  }

  function complexity(stitches) {
    if (!stitches) return "Unpriced";
    if (stitches >= 200000) return "Couture";
    if (stitches >= 100000) return "Premium";
    if (stitches >= 50000) return "Detailed";
    return "Light";
  }

  function hours(stitches) {
    if (!stitches) return "Review";
    return `${Math.max(4, Math.round(stitches / 1800))} hrs`;
  }

  function refreshDesigns() {
    designs = [...serverDesigns, ...baseDesigns];
  }

  function token() {
    return localStorage.getItem("stitch.token") || "";
  }

  function exportPdf() {
    const items = (filtered.length ? filtered : designs).slice();
    const printWindow = window.open("", "_blank", "width=1200,height=900");
    if (!printWindow) return;
    const cards = items
      .map((item) => {
        const image = item.server || String(item.file).startsWith("data:") ? item.file : `../${item.file}`;
        return `
          <article>
            <img src="${image}" alt="${item.code}">
            <h2>${item.code}</h2>
            <p>${formatNumber(item.stitches)} stitches</p>
          </article>
        `;
      })
      .join("");
    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Design Info Export</title>
          <style>
            body { font-family: Arial, sans-serif; color: #103713; padding: 24px; }
            h1 { margin: 0 0 18px; }
            .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
            article { break-inside: avoid; border: 1px solid #d8ddd2; border-radius: 10px; padding: 12px; }
            img { width: 100%; aspect-ratio: 4 / 3; object-fit: contain; background: #f5f4ec; border-radius: 8px; }
            h2 { font-size: 18px; margin: 10px 0 4px; }
            p { margin: 0; color: #426915; font-weight: 700; }
            @media print { body { padding: 12px; } .grid { grid-template-columns: repeat(3, 1fr); } }
          </style>
        </head>
        <body>
          <h1>Design Info</h1>
          <div class="grid">${cards}</div>
          <script>window.addEventListener("load", () => setTimeout(() => window.print(), 500));</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  }

  function createActionButtons() {
    if (document.querySelector("[data-export-design-pdf]")) return;
    const exportButton = document.createElement("button");
    exportButton.className = "admin-add-design";
    exportButton.type = "button";
    exportButton.dataset.exportDesignPdf = "true";
    exportButton.setAttribute("aria-label", "Export designs to PDF");
    exportButton.style.right = "102px";
    exportButton.style.display = "grid";
    exportButton.innerHTML = `<span class="material-symbols-outlined text-[28px]">picture_as_pdf</span>`;
    exportButton.addEventListener("click", exportPdf);
    document.body.appendChild(exportButton);

    if (!isAdmin() || document.querySelector("[data-bulk-design-upload]")) return;
    const bulkButton = document.createElement("button");
    bulkButton.className = "admin-add-design";
    bulkButton.type = "button";
    bulkButton.dataset.bulkDesignUpload = "true";
    bulkButton.setAttribute("aria-label", "Bulk upload designs");
    bulkButton.style.right = "176px";
    bulkButton.style.display = "grid";
    bulkButton.innerHTML = `<span class="material-symbols-outlined text-[28px]">folder_zip</span>`;
    bulkButton.addEventListener("click", openBulkModal);
    document.body.appendChild(bulkButton);
  }

  function progressMarkup(type) {
    return `
      <div class="hidden" data-${type}-progress-wrap>
        <div class="flex items-center justify-between mb-2">
          <span class="font-label-sm text-label-sm text-on-surface-variant" data-${type}-progress-label>Ready</span>
          <span class="font-label-sm text-label-sm text-secondary" data-${type}-progress-percent>0%</span>
        </div>
        <div class="h-2 rounded-full bg-surface-container-high overflow-hidden">
          <div class="h-full bg-secondary rounded-full transition-all duration-300" data-${type}-progress-bar style="width: 0%"></div>
        </div>
      </div>
    `;
  }

  function setBulkProgress(modal, type, current, total, label = "") {
    const wrap = modal.querySelector(`[data-${type}-progress-wrap]`);
    const labelEl = modal.querySelector(`[data-${type}-progress-label]`);
    const percentEl = modal.querySelector(`[data-${type}-progress-percent]`);
    const bar = modal.querySelector(`[data-${type}-progress-bar]`);
    if (!wrap || !labelEl || !percentEl || !bar) return;
    const safeTotal = Math.max(Number(total) || 1, 1);
    const percent = Math.min(100, Math.max(0, Math.round(((Number(current) || 0) / safeTotal) * 100)));
    wrap.classList.remove("hidden");
    labelEl.textContent = label || `${current} of ${safeTotal} uploaded`;
    percentEl.textContent = `${percent}%`;
    bar.style.width = `${percent}%`;
    const submit = modal.querySelector("[data-bulk-design-submit]");
    if (submit?.disabled) submit.textContent = `Uploading ${percent}%`;
  }

  function resetBulkProgress(modal, type) {
    const wrap = modal.querySelector(`[data-${type}-progress-wrap]`);
    if (wrap) wrap.classList.add("hidden");
    setBulkProgress(modal, type, 0, 1, "Ready");
  }

  function uploadWithProgress(url, formData, tokenValue, modal, type, label) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      if (tokenValue) xhr.setRequestHeader("Authorization", `Bearer ${tokenValue}`);
      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) setBulkProgress(modal, type, event.loaded, event.total, label);
      });
      xhr.addEventListener("load", () => {
        let payload = null;
        try {
          payload = JSON.parse(xhr.responseText || "{}");
        } catch {
          reject(new Error("Backend did not return valid JSON."));
          return;
        }
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error(payload.error || "Unable to upload ZIP."));
          return;
        }
        resolve(payload);
      });
      xhr.addEventListener("error", () => reject(new Error("Upload failed. Check your connection and try again.")));
      xhr.send(formData);
    });
  }

  async function fetchServerDesigns() {
    try {
      const response = await fetch("/api/designs");
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) return;
      if (!response.ok) return;
      const payload = await response.json();
      serverDesigns = Array.isArray(payload.designs) ? payload.designs : [];
      refreshDesigns();
      renderStats();
      applyFilters();
    } catch {
      serverDesigns = [];
    }
  }

  function filterByRange(item, range) {
    const stitches = item.stitches || 0;
    if (range === "under-50000") return stitches > 0 && stitches < 50000;
    if (range === "50000-100000") return stitches >= 50000 && stitches < 100000;
    if (range === "100000-200000") return stitches >= 100000 && stitches < 200000;
    if (range === "200000-plus") return stitches >= 200000;
    if (range === "missing") return !item.stitches;
    return true;
  }

  function applyFilters() {
    const query = (search?.value || "").trim().toLowerCase();
    const range = stitchFilter?.value || "all";
    filtered = designs.filter((item) => {
      const haystack = `${item.code} ${item.name} ${item.tier}`.toLowerCase();
      return haystack.includes(query) && filterByRange(item, range);
    });

    const sortValue = sort?.value || "code";
    filtered.sort((a, b) => {
      if (sortValue === "stitches-desc") return (b.stitches || -1) - (a.stitches || -1);
      if (sortValue === "stitches-asc") return (a.stitches || Infinity) - (b.stitches || Infinity);
      if (sortValue === "tier") return String(a.tier).localeCompare(String(b.tier)) || String(a.code).localeCompare(String(b.code));
      return String(a.code).localeCompare(String(b.code), undefined, { numeric: true });
    });

    visibleCount = 60;
    render();
  }

  function card(item) {
    const stitchText = formatNumber(item.stitches);
    const stitchShort = formatShort(item.stitches);
      const alt = `${item.code} embroidery design with ${stitchText} total stitches`;
      const imageSrc = item.server || String(item.file).startsWith("data:") ? item.file : `../${item.file}`;
      const openSrc = item.file;
      const mirrorBadge = item.mirror ? '<span class="design-chip">Mirror</span>' : "";
      const customBadge = item.custom ? '<span class="design-chip">Custom</span>' : "";
      const designKey = encodeURIComponent(item.server ? `server:${item.id}` : `file:${item.file}`);
      const adminActions = isAdmin()
        ? `<div class="mt-4 flex gap-2">
            <button class="design-secondary-button flex-1" type="button" data-edit-design data-design-key="${designKey}">Edit</button>
            <button class="design-secondary-button flex-1" type="button" data-delete-design data-design-key="${designKey}">Delete</button>
          </div>`
        : "";
    return `
      <article class="design-card level-1-card rounded-xl overflow-hidden flex flex-col group">
        <button class="relative design-image overflow-hidden bg-surface-container-high w-full text-left" type="button" data-open-design="${openSrc}" data-design-server="${item.server ? "true" : "false"}" data-design-code="${item.code}" data-design-stitches="${stitchText}">
          <img loading="lazy" decoding="async" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" src="${imageSrc}" alt="${alt}">
          <div class="absolute top-4 right-4 bg-white/90 backdrop-blur px-3 py-1 rounded-full shadow-sm">
            <span class="font-label-sm text-label-sm text-secondary">#${item.code}</span>
          </div>
          <div class="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/55 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
            <span class="inline-flex items-center gap-2 text-white font-label-md text-label-md">
              <span class="material-symbols-outlined text-[18px]">open_in_full</span> Open image
            </span>
          </div>
        </button>
        <div class="p-stack-md flex flex-grow flex-col">
          <div class="flex items-start justify-between gap-3 mb-4">
            <div>
              <p class="font-label-sm text-label-sm text-on-surface-variant uppercase">Design Code</p>
              <h3 class="font-headline-md text-headline-md text-primary">${item.code}</h3>
            </div>
            <span class="design-chip">${item.tier}</span>
          </div>
          <div class="space-y-4 flex-grow">
            <div class="flex items-center justify-between">
              <span class="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-2">
                <span class="material-symbols-outlined text-[18px]">texture</span> Total Stitches
              </span>
              <span class="font-label-md text-label-md font-bold text-primary">${stitchText}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-2">
                <span class="material-symbols-outlined text-[18px]">signal_cellular_alt</span> Complexity
              </span>
              <span class="font-label-md text-label-md text-secondary">${complexity(item.stitches)}</span>
            </div>
          </div>
          <div class="mt-6 pt-6 border-t border-outline-variant flex items-center justify-between">
            <span class="font-label-sm text-label-sm text-on-surface-variant">${item.name}</span>
            <div class="flex items-center gap-2">
              ${customBadge}
              ${mirrorBadge}
              <span class="design-count-pill">${stitchShort}</span>
            </div>
          </div>
          ${adminActions}
        </div>
      </article>
    `;
  }

  function render() {
    const visible = filtered.slice(0, visibleCount);
    grid.innerHTML = visible.map(card).join("");

    if (!visible.length) {
      grid.innerHTML = `
        <div class="lg:col-span-3 bg-white rounded-xl border border-outline-variant p-gutter text-center">
          <h3 class="font-headline-md text-headline-md text-primary mb-2">No designs found</h3>
          <p class="font-body-md text-body-md text-on-surface-variant">Try another design code or stitch-count filter.</p>
        </div>
      `;
    }

    if (loadMore) {
      loadMore.hidden = visibleCount >= filtered.length;
      loadMore.textContent = `Load more designs (${Math.max(filtered.length - visibleCount, 0)} remaining)`;
    }

    if (countEl) countEl.textContent = filtered.length.toLocaleString();
    if (rangeEl) rangeEl.textContent = `${visible.length.toLocaleString()} shown`;

    requestAnimationFrame(() => {
      document.querySelectorAll(".design-card").forEach((element, index) => {
        element.style.setProperty("--motion-delay", `${Math.min(index * 35, 520)}ms`);
        element.classList.add("is-visible", "premium-card", "design-card-ready");
      });
    });
  }

  function renderStats() {
    const withStitches = designs.filter((item) => typeof item.stitches === "number");
    const total = withStitches.reduce((sum, item) => sum + item.stitches, 0);
    const average = withStitches.length ? Math.round(total / withStitches.length) : 0;
    const highest = withStitches.reduce((best, item) => (!best || item.stitches > best.stitches ? item : best), null);

    if (countEl) countEl.textContent = designs.length.toLocaleString();
    if (avgEl) avgEl.textContent = formatShort(average);
    if (highEl && highest) highEl.textContent = `${highest.code} / ${formatShort(highest.stitches)}`;
  }

  function ensureLightbox() {
    if (lightbox) return lightbox;
    lightbox = document.createElement("div");
    lightbox.className = "design-lightbox";
    lightbox.innerHTML = `
      <div class="design-lightbox-panel" role="dialog" aria-modal="true" aria-label="Design image preview">
        <div class="design-lightbox-header">
          <div>
            <p class="font-label-sm text-label-sm text-on-surface-variant uppercase">Design Preview</p>
            <h2 class="font-headline-md text-headline-md text-primary" data-lightbox-title>Design</h2>
          </div>
          <button class="design-lightbox-close" type="button" aria-label="Close preview">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <img class="design-lightbox-image" data-lightbox-image alt="">
      </div>
    `;
    document.body.appendChild(lightbox);

    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox || event.target.closest(".design-lightbox-close")) {
        closeLightbox();
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeLightbox();
    });
    return lightbox;
  }

  function openLightbox(button) {
    const box = ensureLightbox();
    const image = box.querySelector("[data-lightbox-image]");
    const title = box.querySelector("[data-lightbox-title]");
    const code = button.dataset.designCode || "Design";
    const stitches = button.dataset.designStitches || "Not set";
    image.src =
      button.dataset.designServer === "true" || button.dataset.openDesign.startsWith("data:")
        ? button.dataset.openDesign
        : `../${button.dataset.openDesign}`;
    image.alt = `${code} design image`;
    title.textContent = `${code} / ${stitches} stitches`;
    box.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }

  function ensureAddModal() {
    let modal = document.querySelector("[data-design-modal]");
    if (modal) return modal;

    modal = document.createElement("div");
    modal.className = "design-modal";
    modal.dataset.designModal = "true";
    modal.innerHTML = `
      <div class="design-modal-panel" role="dialog" aria-modal="true" aria-label="Add custom design">
        <div class="design-modal-header">
          <div>
            <p class="font-label-sm text-label-sm text-on-surface-variant uppercase">Admin Action</p>
            <h2 class="font-headline-md text-headline-md text-primary" data-design-modal-title>Add Custom Design</h2>
          </div>
          <button class="design-lightbox-close" type="button" data-close-design-modal aria-label="Close add design">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <form class="design-form" data-design-form>
          <p class="design-form-note">Only admin accounts can add designs. Uploaded images are stored on the Node server and catalog records are stored in MySQL.</p>
          <label>
            Design Code
            <input data-custom-code required placeholder="Example: BH999">
          </label>
          <label>
            Total Stitches
            <input data-custom-stitches required inputmode="numeric" placeholder="Example: 96000">
          </label>
          <label>
            Design Image
            <input data-custom-image type="file" accept="image/*">
          </label>
          <img class="design-preview-thumb" data-custom-preview alt="Custom design preview">
          <p class="design-form-error" data-design-error></p>
          <div class="design-form-actions">
            <button class="design-secondary-button" type="button" data-close-design-modal>Cancel</button>
            <button class="design-primary-button" type="submit" data-design-submit>Add Design</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener("click", (event) => {
      if (event.target === modal || event.target.closest("[data-close-design-modal]")) closeAddModal();
    });

    const imageInput = modal.querySelector("[data-custom-image]");
    const preview = modal.querySelector("[data-custom-preview]");
    imageInput.addEventListener("change", () => {
      const file = imageInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        preview.src = String(reader.result || "");
        preview.classList.add("has-image");
      };
      reader.readAsDataURL(file);
    });

    modal.querySelector("[data-design-form]").addEventListener("submit", (event) => {
      event.preventDefault();
      submitCustomDesign(modal);
    });

    return modal;
  }

  function ensureBulkModal() {
    if (bulkModal) return bulkModal;
    bulkModal = document.createElement("div");
    bulkModal.className = "design-modal";
    bulkModal.dataset.bulkDesignModal = "true";
    bulkModal.innerHTML = `
      <div class="design-modal-panel" role="dialog" aria-modal="true" aria-label="Bulk upload designs">
        <div class="design-modal-header">
          <div>
            <p class="font-label-sm text-label-sm text-on-surface-variant uppercase">Admin Action</p>
            <h2 class="font-headline-md text-headline-md text-primary">Bulk Add Designs</h2>
          </div>
          <button class="design-lightbox-close" type="button" data-close-bulk-design-modal aria-label="Close bulk upload">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <form class="design-form" data-bulk-design-form>
          <p class="design-form-note">Folder or ZIP image filenames must use: designcode-totalstitches. Example: BH2462-135000.jpg</p>
          <label>
            Image Folder
            <input data-bulk-design-folder type="file" accept="image/*" multiple webkitdirectory>
          </label>
          <label>
            ZIP File
            <input data-bulk-design-zip type="file" accept=".zip,application/zip">
          </label>
          ${progressMarkup("bulk-design")}
          <p class="design-form-error" data-bulk-design-error></p>
          <div class="design-form-actions">
            <button class="design-secondary-button" type="button" data-close-bulk-design-modal>Cancel</button>
            <button class="design-primary-button" type="submit" data-bulk-design-submit>Upload Designs</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(bulkModal);
    bulkModal.addEventListener("click", (event) => {
      if (event.target === bulkModal || event.target.closest("[data-close-bulk-design-modal]")) closeBulkModal();
    });
    bulkModal.querySelector("[data-bulk-design-form]").addEventListener("submit", (event) => {
      event.preventDefault();
      submitBulkDesigns();
    });
    return bulkModal;
  }

  function openBulkModal() {
    const modal = ensureBulkModal();
    modal.querySelector("[data-bulk-design-form]").reset();
    modal.querySelector("[data-bulk-design-error]").textContent = "";
    resetBulkProgress(modal, "bulk-design");
    modal.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }

  function closeBulkModal() {
    if (!bulkModal) return;
    bulkModal.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  function parseDesignFileName(fileName) {
    const stem = fileName.replace(/\.[^.]+$/, "");
    const match = stem.match(/^(.+)-(\d+)$/);
    if (!match) return null;
    return { code: match[1].trim().toUpperCase(), stitches: Number(match[2]) };
  }

  async function uploadDesignFile(file, parsed) {
    const formData = new FormData();
    formData.append("designCode", parsed.code);
    formData.append("totalStitches", String(parsed.stitches));
    formData.append("image", file);
    const response = await fetch("/api/designs", {
      method: "POST",
      headers: { Authorization: `Bearer ${token()}` },
      body: formData,
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `Unable to upload ${file.name}.`);
    return payload.design;
  }

  async function submitBulkDesigns() {
    const modal = ensureBulkModal();
    const error = modal.querySelector("[data-bulk-design-error]");
    const submit = modal.querySelector("[data-bulk-design-submit]");
    const folderFiles = Array.from(modal.querySelector("[data-bulk-design-folder]").files || []);
    const zipFile = modal.querySelector("[data-bulk-design-zip]").files?.[0];
    error.textContent = "";
    resetBulkProgress(modal, "bulk-design");
    if (submit) {
      submit.disabled = true;
      submit.textContent = "Uploading 0%";
    }
    try {
      if (zipFile) {
        const formData = new FormData();
        formData.append("zip", zipFile);
        const payload = await uploadWithProgress("/api/designs/bulk", formData, token(), modal, "bulk-design", "Uploading ZIP...");
        setBulkProgress(modal, "bulk-design", 1, 1, "Processing complete");
        serverDesigns = [...(payload.designs || []), ...serverDesigns];
      }
      if (folderFiles.length) {
        const uploaded = [];
        const imageFiles = folderFiles.filter((item) => item.type.startsWith("image/"));
        setBulkProgress(modal, "bulk-design", 0, imageFiles.length, "Starting folder upload...");
        for (const [index, file] of imageFiles.entries()) {
          const parsed = parseDesignFileName(file.name);
          if (parsed && parsed.code && parsed.stitches) uploaded.push(await uploadDesignFile(file, parsed));
          setBulkProgress(modal, "bulk-design", index + 1, imageFiles.length, `${index + 1} of ${imageFiles.length} uploaded`);
        }
        serverDesigns = [...uploaded, ...serverDesigns];
      }
      refreshDesigns();
      renderStats();
      applyFilters();
      setBulkProgress(modal, "bulk-design", 1, 1, "Upload complete");
    } catch (bulkError) {
      error.textContent = bulkError.message;
    } finally {
      if (submit) {
        submit.disabled = false;
        submit.textContent = "Upload Designs";
      }
    }
  }

  function isAdmin() {
    try {
      return JSON.parse(localStorage.getItem("stitch.user") || "null")?.role === "admin";
    } catch {
      return false;
    }
  }

  function findDesignByButton(button) {
    const rawKey = decodeURIComponent(button.dataset.designKey || "");
    if (rawKey.startsWith("server:")) {
      const id = rawKey.slice("server:".length);
      return designs.find((item) => item.server && String(item.id) === String(id));
    }
    if (rawKey.startsWith("file:")) {
      const file = rawKey.slice("file:".length);
      return designs.find((item) => !item.server && item.file === file);
    }
    return null;
  }

  function openAddModal(design = null) {
    const modal = ensureAddModal();
    modal.classList.add("is-open");
    document.body.style.overflow = "hidden";
    modal.querySelector("[data-design-error]").textContent = "";
    modal.querySelector("[data-design-form]").reset();
    modal.querySelector("[data-custom-preview]").classList.remove("has-image");
    editingDesign = design;
    modal.querySelector("[data-design-modal-title]").textContent = design ? "Edit Design" : "Add Custom Design";
    modal.querySelector("[data-design-submit]").textContent = design ? "Save Changes" : "Add Design";
    modal.querySelector("[data-custom-image]").required = !design;
    if (design) {
      modal.querySelector("[data-custom-code]").value = design.code || "";
      modal.querySelector("[data-custom-stitches]").value = design.stitches || "";
      const preview = modal.querySelector("[data-custom-preview]");
      preview.src = design.server || String(design.file).startsWith("data:") ? design.file : `../${design.file}`;
      preview.classList.add("has-image");
    }
    if (!isAdmin()) {
      modal.querySelector("[data-design-error]").textContent = "Login with an admin account before adding designs.";
    }
    setTimeout(() => modal.querySelector("[data-custom-code]")?.focus(), 40);
  }

  function closeAddModal() {
    const modal = document.querySelector("[data-design-modal]");
    if (!modal) return;
    modal.classList.remove("is-open");
    document.body.style.overflow = "";
    editingDesign = null;
  }

  async function submitCustomDesign(modal) {
    const error = modal.querySelector("[data-design-error]");
    const code = modal.querySelector("[data-custom-code]").value.trim().toUpperCase();
    const stitches = Number(modal.querySelector("[data-custom-stitches]").value.replace(/,/g, "").trim());
    const file = modal.querySelector("[data-custom-image]").files?.[0];
    const token = localStorage.getItem("stitch.token");

    if (!isAdmin()) {
      error.textContent = "Only admin accounts can add designs.";
      return;
    }

    if (!code) {
      error.textContent = "Enter a design code.";
      return;
    }
    if (!Number.isFinite(stitches) || stitches <= 0) {
      error.textContent = "Enter a valid stitch count.";
      return;
    }
    if (!file && !editingDesign) {
      error.textContent = "Choose a design image.";
      return;
    }

    try {
      let response;
      if (editingDesign?.server) {
        const formData = new FormData();
        formData.append("designCode", code);
        formData.append("totalStitches", String(stitches));
        const usePhpMethodOverride = !location.port;
        if (usePhpMethodOverride) formData.append("_method", "PUT");
        if (file) formData.append("image", file);
        response = await fetch(`/api/designs/${editingDesign.id}`, {
          method: usePhpMethodOverride ? "POST" : "PUT",
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
      } else if (editingDesign) {
        response = await fetch("/api/catalog-designs", {
          method: "PUT",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ file: String(editingDesign.file || ""), designCode: code, totalStitches: stitches }),
        });
      } else {
        const formData = new FormData();
        formData.append("designCode", code);
        formData.append("totalStitches", String(stitches));
        formData.append("image", file);
        response = await fetch("/api/designs", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
      }
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error("Backend API is not responding. Start the Node server and open the app from its port.");
      }
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to save design.");
      if (editingDesign?.server) {
        serverDesigns = serverDesigns.map((item) => (String(item.id) === String(payload.design.id) ? payload.design : item));
      } else if (editingDesign) {
        const index = baseDesigns.findIndex((item) => item.file === editingDesign.file);
        if (index >= 0) baseDesigns[index] = payload.design;
      } else {
        serverDesigns.unshift(payload.design);
      }
      modal.querySelector("[data-design-form]").reset();
      modal.querySelector("[data-custom-preview]").classList.remove("has-image");
      refreshDesigns();
      renderStats();
      applyFilters();
      closeAddModal();
    } catch (uploadError) {
      error.textContent = uploadError.message;
    }
  }

  async function deleteDesign(design) {
    if (!isAdmin()) return;
    if (!design) return;
    if (!confirm(`Delete design ${design.code}? This cannot be undone.`)) return;
    const token = localStorage.getItem("stitch.token");
    const response = await fetch(design.server ? `/api/designs/${design.id}` : "/api/catalog-designs", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: design.server ? undefined : JSON.stringify({ file: design.file }),
    });
    const payload = await response.json();
    if (!response.ok) {
      alert(payload.error || "Unable to delete design.");
      return;
    }
    if (design.server) {
      serverDesigns = serverDesigns.filter((item) => String(item.id) !== String(design.id));
    } else {
      const index = baseDesigns.findIndex((item) => item.file === design.file);
      if (index >= 0) baseDesigns.splice(index, 1);
    }
    refreshDesigns();
    renderStats();
    applyFilters();
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  search?.addEventListener("input", applyFilters);
  stitchFilter?.addEventListener("change", applyFilters);
  sort?.addEventListener("change", applyFilters);
  loadMore?.addEventListener("click", () => {
    visibleCount += 60;
    render();
  });
  grid.addEventListener("click", (event) => {
    const edit = event.target.closest("[data-edit-design]");
    if (edit) {
      openAddModal(findDesignByButton(edit));
      return;
    }
    const del = event.target.closest("[data-delete-design]");
    if (del) {
      deleteDesign(findDesignByButton(del));
      return;
    }
    const button = event.target.closest("[data-open-design]");
    if (button) openLightbox(button);
  });
  document.querySelector("[data-add-design]")?.addEventListener("click", () => openAddModal());

  refreshDesigns();
  renderStats();
  applyFilters();
  createActionButtons();
  fetchServerDesigns();
})();
