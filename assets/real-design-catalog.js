(function () {
  const grid = document.querySelector("[data-real-design-grid]");
  if (!grid) return;

  const search = document.querySelector("[data-real-design-search]");
  const sort = document.querySelector("[data-real-design-sort]");
  const count = document.querySelector("[data-real-design-count]");
  const range = document.querySelector("[data-real-design-range]");
  const loadMore = document.querySelector("[data-real-design-load-more]");
  let designs = [];
  let filtered = [];
  let visibleCount = 60;
  let lightbox;
  let editingDesign = null;
  let bulkModal = null;

  function imageSrc(file) {
    return encodeURI(file);
  }

  function token() {
    return localStorage.getItem("stitch.token") || "";
  }

  function exportPdf() {
    const items = (filtered.length ? filtered : designs).slice();
    const printWindow = window.open("", "_blank", "width=1200,height=900");
    if (!printWindow) return;
    const cards = items
      .map((item) => `
        <article>
          <img src="${imageSrc(item.file)}" alt="${item.code}">
          <h2>${item.code}</h2>
        </article>
      `)
      .join("");
    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Real Design Info Export</title>
          <style>
            body { font-family: Arial, sans-serif; color: #103713; padding: 24px; }
            h1 { margin: 0 0 18px; }
            .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
            article { break-inside: avoid; border: 1px solid #d8ddd2; border-radius: 10px; padding: 12px; }
            img { width: 100%; aspect-ratio: 4 / 3; object-fit: contain; background: #f5f4ec; border-radius: 8px; }
            h2 { font-size: 18px; margin: 10px 0 0; }
            @media print { body { padding: 12px; } }
          </style>
        </head>
        <body>
          <h1>Real Design Info</h1>
          <div class="grid">${cards}</div>
          <script>window.addEventListener("load", () => setTimeout(() => window.print(), 500));</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  }

  function createActionButtons() {
    if (document.querySelector("[data-export-real-design-pdf]")) return;
    const exportButton = document.createElement("button");
    exportButton.className = "admin-add-design";
    exportButton.type = "button";
    exportButton.dataset.exportRealDesignPdf = "true";
    exportButton.setAttribute("aria-label", "Export real designs to PDF");
    exportButton.style.right = "102px";
    exportButton.style.display = "grid";
    exportButton.innerHTML = `<span class="material-symbols-outlined text-[28px]">picture_as_pdf</span>`;
    exportButton.addEventListener("click", exportPdf);
    document.body.appendChild(exportButton);

    if (!isAdmin() || document.querySelector("[data-bulk-real-design-upload]")) return;
    const bulkButton = document.createElement("button");
    bulkButton.className = "admin-add-design";
    bulkButton.type = "button";
    bulkButton.dataset.bulkRealDesignUpload = "true";
    bulkButton.setAttribute("aria-label", "Bulk upload real designs");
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
    const submit = modal.querySelector("[data-bulk-real-design-submit]");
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

  function applyFilters() {
    const query = (search?.value || "").trim().toLowerCase();
    filtered = designs.filter((item) => `${item.code} ${item.name}`.toLowerCase().includes(query));
    const sortValue = sort?.value || "code";
    filtered.sort((a, b) => String(a[sortValue]).localeCompare(String(b[sortValue]), undefined, { numeric: true }));
    visibleCount = 60;
    render();
  }

  function card(item) {
    const src = imageSrc(item.file);
    const designKey = encodeURIComponent(item.file);
    const adminActions = isAdmin()
      ? `<div class="mt-4 flex gap-2">
          <button class="design-secondary-button flex-1" type="button" data-edit-real-design data-real-design-key="${designKey}">Edit</button>
          <button class="design-secondary-button flex-1" type="button" data-delete-real-design data-real-design-key="${designKey}">Delete</button>
        </div>`
      : "";
    return `
      <article class="design-card level-1-card rounded-xl overflow-hidden flex flex-col group">
        <button class="relative design-image overflow-hidden bg-surface-container-high w-full text-left" type="button" data-open-real-design="${src}" data-real-design-code="${item.code}">
          <img loading="lazy" decoding="async" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" src="${src}" alt="${item.code} real blouse design">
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
            <span class="design-chip">${item.folder}</span>
          </div>
          <div class="space-y-4 flex-grow">
            <div class="flex items-center justify-between gap-4">
              <span class="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-2">
                <span class="material-symbols-outlined text-[18px]">image</span> Real Image
              </span>
              <span class="font-label-md text-label-md text-secondary">Folder 100</span>
            </div>
            <div class="flex items-center justify-between gap-4">
              <span class="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-2">
                <span class="material-symbols-outlined text-[18px]">description</span> File Name
              </span>
              <span class="font-label-md text-label-md text-primary text-right break-all">${item.name}</span>
            </div>
          </div>
          <div class="mt-6 pt-6 border-t border-outline-variant flex items-center justify-between">
            <span class="font-label-sm text-label-sm text-on-surface-variant">Filename code</span>
            <span class="design-count-pill">REAL</span>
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
          <h3 class="font-headline-md text-headline-md text-primary mb-2">No real designs found</h3>
          <p class="font-body-md text-body-md text-on-surface-variant">Try another design code or filename.</p>
        </div>
      `;
    }
    if (count) count.textContent = designs.length.toLocaleString();
    if (range) range.textContent = `${visible.length.toLocaleString()} shown`;
    if (loadMore) {
      loadMore.hidden = visibleCount >= filtered.length;
      loadMore.textContent = `Load more designs (${Math.max(filtered.length - visibleCount, 0)} remaining)`;
    }
    requestAnimationFrame(() => {
      document.querySelectorAll(".design-card").forEach((element, index) => {
        element.style.setProperty("--motion-delay", `${Math.min(index * 35, 520)}ms`);
        element.classList.add("is-visible", "premium-card", "design-card-ready");
      });
    });
  }

  function ensureLightbox() {
    if (lightbox) return lightbox;
    lightbox = document.createElement("div");
    lightbox.className = "design-lightbox";
    lightbox.innerHTML = `
      <div class="design-lightbox-panel" role="dialog" aria-modal="true" aria-label="Real design image preview">
        <div class="design-lightbox-header">
          <div>
            <p class="font-label-sm text-label-sm text-on-surface-variant uppercase">Real Design Preview</p>
            <h2 class="font-headline-md text-headline-md text-primary" data-real-lightbox-title>Design</h2>
          </div>
          <button class="design-lightbox-close" type="button" aria-label="Close preview">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <img class="design-lightbox-image" data-real-lightbox-image alt="">
      </div>
    `;
    document.body.appendChild(lightbox);
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox || event.target.closest(".design-lightbox-close")) closeLightbox();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeLightbox();
    });
    return lightbox;
  }

  function openLightbox(button) {
    const box = ensureLightbox();
    const image = box.querySelector("[data-real-lightbox-image]");
    const title = box.querySelector("[data-real-lightbox-title]");
    const code = button.dataset.realDesignCode || "Design";
    image.src = button.dataset.openRealDesign;
    image.alt = `${code} real blouse design`;
    title.textContent = code;
    box.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  function isAdmin() {
    try {
      return JSON.parse(localStorage.getItem("stitch.user") || "null")?.role === "admin";
    } catch {
      return false;
    }
  }

  function findDesignByButton(button) {
    const file = decodeURIComponent(button.dataset.realDesignKey || "");
    return designs.find((item) => item.file === file);
  }

  function ensureModal() {
    let modal = document.querySelector("[data-real-design-modal]");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.className = "design-modal";
    modal.dataset.realDesignModal = "true";
    modal.innerHTML = `
      <div class="design-modal-panel" role="dialog" aria-modal="true" aria-label="Add real design">
        <div class="design-modal-header">
          <div>
            <p class="font-label-sm text-label-sm text-on-surface-variant uppercase">Admin Action</p>
            <h2 class="font-headline-md text-headline-md text-primary" data-real-design-modal-title>Add Real Design</h2>
          </div>
          <button class="design-lightbox-close" type="button" data-close-real-design-modal aria-label="Close add design">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <form class="design-form" data-real-design-form>
          <label>
            Design Code
            <input data-real-custom-code required placeholder="Example: BH999">
          </label>
          <label>
            Real Design Image
            <input data-real-custom-image type="file" accept="image/*">
          </label>
          <img class="design-preview-thumb" data-real-custom-preview alt="Real design preview">
          <p class="design-form-error" data-real-design-error></p>
          <div class="design-form-actions">
            <button class="design-secondary-button" type="button" data-close-real-design-modal>Cancel</button>
            <button class="design-primary-button" type="submit" data-real-design-submit>Add Design</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener("click", (event) => {
      if (event.target === modal || event.target.closest("[data-close-real-design-modal]")) closeModal();
    });
    const imageInput = modal.querySelector("[data-real-custom-image]");
    const preview = modal.querySelector("[data-real-custom-preview]");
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
    modal.querySelector("[data-real-design-form]").addEventListener("submit", (event) => {
      event.preventDefault();
      submitRealDesign(modal);
    });
    return modal;
  }

  function ensureBulkModal() {
    if (bulkModal) return bulkModal;
    bulkModal = document.createElement("div");
    bulkModal.className = "design-modal";
    bulkModal.dataset.bulkRealDesignModal = "true";
    bulkModal.innerHTML = `
      <div class="design-modal-panel" role="dialog" aria-modal="true" aria-label="Bulk upload real designs">
        <div class="design-modal-header">
          <div>
            <p class="font-label-sm text-label-sm text-on-surface-variant uppercase">Admin Action</p>
            <h2 class="font-headline-md text-headline-md text-primary">Bulk Add Real Designs</h2>
          </div>
          <button class="design-lightbox-close" type="button" data-close-bulk-real-design-modal aria-label="Close bulk upload">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <form class="design-form" data-bulk-real-design-form>
          <p class="design-form-note">Folder or ZIP image filenames should be the design code. Example: BH2462.jpg</p>
          <label>
            Image Folder
            <input data-bulk-real-design-folder type="file" accept="image/*" multiple webkitdirectory>
          </label>
          <label>
            ZIP File
            <input data-bulk-real-design-zip type="file" accept=".zip,application/zip">
          </label>
          ${progressMarkup("bulk-real-design")}
          <p class="design-form-error" data-bulk-real-design-error></p>
          <div class="design-form-actions">
            <button class="design-secondary-button" type="button" data-close-bulk-real-design-modal>Cancel</button>
            <button class="design-primary-button" type="submit" data-bulk-real-design-submit>Upload Real Designs</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(bulkModal);
    bulkModal.addEventListener("click", (event) => {
      if (event.target === bulkModal || event.target.closest("[data-close-bulk-real-design-modal]")) closeBulkModal();
    });
    bulkModal.querySelector("[data-bulk-real-design-form]").addEventListener("submit", (event) => {
      event.preventDefault();
      submitBulkRealDesigns();
    });
    return bulkModal;
  }

  function openBulkModal() {
    const modal = ensureBulkModal();
    modal.querySelector("[data-bulk-real-design-form]").reset();
    modal.querySelector("[data-bulk-real-design-error]").textContent = "";
    resetBulkProgress(modal, "bulk-real-design");
    modal.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }

  function closeBulkModal() {
    if (!bulkModal) return;
    bulkModal.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  async function uploadRealDesignFile(file) {
    const code = file.name.replace(/\.[^.]+$/, "").trim();
    if (!code) return null;
    const formData = new FormData();
    formData.append("designCode", code);
    formData.append("image", file);
    const response = await fetch("/api/real-designs", {
      method: "POST",
      headers: { Authorization: `Bearer ${token()}` },
      body: formData,
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `Unable to upload ${file.name}.`);
    return payload.design;
  }

  async function submitBulkRealDesigns() {
    const modal = ensureBulkModal();
    const error = modal.querySelector("[data-bulk-real-design-error]");
    const submit = modal.querySelector("[data-bulk-real-design-submit]");
    const folderFiles = Array.from(modal.querySelector("[data-bulk-real-design-folder]").files || []);
    const zipFile = modal.querySelector("[data-bulk-real-design-zip]").files?.[0];
    error.textContent = "";
    resetBulkProgress(modal, "bulk-real-design");
    if (submit) {
      submit.disabled = true;
      submit.textContent = "Uploading 0%";
    }
    try {
      const uploaded = [];
      if (zipFile) {
        const formData = new FormData();
        formData.append("zip", zipFile);
        const payload = await uploadWithProgress("/api/real-designs/bulk", formData, token(), modal, "bulk-real-design", "Uploading ZIP...");
        setBulkProgress(modal, "bulk-real-design", 1, 1, "Processing complete");
        uploaded.push(...(payload.designs || []));
      }
      const imageFiles = folderFiles.filter((item) => item.type.startsWith("image/"));
      if (imageFiles.length) setBulkProgress(modal, "bulk-real-design", 0, imageFiles.length, "Starting folder upload...");
      for (const [index, file] of imageFiles.entries()) {
        const design = await uploadRealDesignFile(file);
        if (design) uploaded.push(design);
        setBulkProgress(modal, "bulk-real-design", index + 1, imageFiles.length, `${index + 1} of ${imageFiles.length} uploaded`);
      }
      designs = [...uploaded, ...designs];
      setBulkProgress(modal, "bulk-real-design", 1, 1, "Upload complete");
      applyFilters();
    } catch (bulkError) {
      error.textContent = bulkError.message;
    } finally {
      if (submit) {
        submit.disabled = false;
        submit.textContent = "Upload Real Designs";
      }
    }
  }

  function openModal(design = null) {
    const modal = ensureModal();
    editingDesign = design;
    modal.querySelector("[data-real-design-error]").textContent = isAdmin() ? "" : "Login with an admin account before adding designs.";
    modal.querySelector("[data-real-design-form]").reset();
    modal.querySelector("[data-real-custom-preview]").classList.remove("has-image");
    modal.querySelector("[data-real-design-modal-title]").textContent = design ? "Edit Real Design" : "Add Real Design";
    modal.querySelector("[data-real-design-submit]").textContent = design ? "Save Changes" : "Add Design";
    modal.querySelector("[data-real-custom-image]").required = !design;
    if (design) {
      modal.querySelector("[data-real-custom-code]").value = design.code || "";
      const preview = modal.querySelector("[data-real-custom-preview]");
      preview.src = imageSrc(design.file);
      preview.classList.add("has-image");
    }
    modal.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    const modal = document.querySelector("[data-real-design-modal]");
    if (!modal) return;
    modal.classList.remove("is-open");
    document.body.style.overflow = "";
    editingDesign = null;
  }

  async function submitRealDesign(modal) {
    const error = modal.querySelector("[data-real-design-error]");
    const code = modal.querySelector("[data-real-custom-code]").value.trim();
    const file = modal.querySelector("[data-real-custom-image]").files?.[0];
    const token = localStorage.getItem("stitch.token");
    if (!isAdmin()) {
      error.textContent = "Only admin accounts can add real designs.";
      return;
    }
    if (!code) {
      error.textContent = "Enter a design code.";
      return;
    }
    if (!file && !editingDesign) {
      error.textContent = "Choose a real design image.";
      return;
    }
    try {
      const formData = new FormData();
      const usePhpMethodOverride = !location.port;
      formData.append("designCode", code);
      if (editingDesign) formData.append("currentFile", editingDesign.file);
      if (editingDesign && usePhpMethodOverride) formData.append("_method", "PUT");
      if (file) formData.append("image", file);
      const response = await fetch("/api/real-designs", {
        method: editingDesign && !usePhpMethodOverride ? "PUT" : "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to save real design.");
      if (editingDesign) {
        designs = designs.map((item) => (item.file === editingDesign.file ? payload.design : item));
      } else {
        designs.unshift(payload.design);
      }
      closeModal();
      applyFilters();
    } catch (saveError) {
      error.textContent = saveError.message;
    }
  }

  async function deleteRealDesign(design) {
    if (!isAdmin() || !design) return;
    if (!confirm(`Delete real design ${design.code}? This cannot be undone.`)) return;
    const response = await fetch("/api/real-designs", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${localStorage.getItem("stitch.token")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ file: design.file }),
    });
    const payload = await response.json();
    if (!response.ok) {
      alert(payload.error || "Unable to delete real design.");
      return;
    }
    designs = designs.filter((item) => item.file !== design.file);
    applyFilters();
  }

  async function load() {
    try {
      const response = await fetch("/api/real-designs");
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load real designs.");
      designs = Array.isArray(payload.designs) ? payload.designs : [];
      applyFilters();
    } catch (error) {
      grid.innerHTML = `<div class="lg:col-span-3 bg-white rounded-xl border border-outline-variant p-gutter text-center text-on-surface-variant">${error.message}</div>`;
      if (count) count.textContent = "0";
      if (range) range.textContent = "0 shown";
    }
  }

  grid.addEventListener("click", (event) => {
    const edit = event.target.closest("[data-edit-real-design]");
    if (edit) {
      openModal(findDesignByButton(edit));
      return;
    }
    const del = event.target.closest("[data-delete-real-design]");
    if (del) {
      deleteRealDesign(findDesignByButton(del));
      return;
    }
    const button = event.target.closest("[data-open-real-design]");
    if (button) openLightbox(button);
  });
  document.querySelector("[data-add-real-design]")?.addEventListener("click", () => openModal());
  search?.addEventListener("input", applyFilters);
  sort?.addEventListener("change", applyFilters);
  loadMore?.addEventListener("click", () => {
    visibleCount += 60;
    render();
  });
  createActionButtons();
  load();
})();
