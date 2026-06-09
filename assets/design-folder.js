(function () {
  const grid = document.querySelector("[data-folder-design-grid]");
  if (!grid) return;

  const search = document.querySelector("[data-folder-design-search]");
  const categoryFilter = document.querySelector("[data-folder-design-category]");
  const count = document.querySelector("[data-folder-design-count]");
  const shown = document.querySelector("[data-folder-design-shown]");
  const addButton = document.querySelector("[data-add-folder-design]");
  const token = () => localStorage.getItem("stitch.token") || "";
  let designs = [];
  let filtered = [];
  let lightbox;
  let modal;

  function isAdmin() {
    try {
      return JSON.parse(localStorage.getItem("stitch.user") || "null")?.role === "admin";
    } catch {
      return false;
    }
  }

  function categoryLabel(value) {
    if (String(value || "").toLowerCase() === "cutwork") return "Cut Work";
    return String(value || "Design")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function categories() {
    const values = new Set(["cutwork"]);
    designs.forEach((item) => values.add(item.category || item.folder || "Design"));
    return [...values].sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b)));
  }

  function renderCategoryFilter() {
    if (!categoryFilter) return;
    const previous = categoryFilter.value || "all";
    categoryFilter.innerHTML = [
      `<option value="all">All Categories</option>`,
      ...categories().map((category) => `<option value="${category}">${categoryLabel(category)}</option>`),
    ].join("");
    categoryFilter.value = [...categoryFilter.options].some((option) => option.value === previous) ? previous : "all";
  }

  function applyFilters() {
    const query = (search?.value || "").trim().toLowerCase();
    const selectedCategory = categoryFilter?.value || "all";
    filtered = designs.filter((item) => {
      const category = item.category || item.folder || "Design";
      const haystack = `${item.code} ${category}`.toLowerCase();
      return (!query || haystack.includes(query)) && (selectedCategory === "all" || category === selectedCategory);
    });
    filtered.sort((a, b) => {
      return String(a.category || a.folder || "").localeCompare(String(b.category || b.folder || "")) || String(a.code).localeCompare(String(b.code), undefined, { numeric: true });
    });
    render();
  }

  function card(item) {
    const imageSrc = encodeURI(item.image || item.file || "");
    const category = item.category || item.folder || "Design";
    return `
      <article class="design-card level-1-card rounded-xl overflow-hidden flex flex-col group">
        <button class="block relative overflow-hidden w-full text-left" type="button" data-open-folder-design="${imageSrc}" data-folder-design-code="${item.code}">
          <img loading="lazy" decoding="async" class="design-image w-full object-contain bg-surface-container-high" src="${imageSrc}" alt="${item.code} design">
          <div class="absolute top-4 right-4 bg-white/90 backdrop-blur px-3 py-1 rounded-full shadow-sm">
            <span class="font-label-sm text-label-sm text-secondary">${category}</span>
          </div>
          <div class="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/55 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
            <span class="inline-flex items-center gap-2 text-white font-label-md text-label-md">
              <span class="material-symbols-outlined text-[18px]">open_in_full</span> Open image
            </span>
          </div>
        </button>
        <div class="p-stack-md flex flex-grow flex-col">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="font-label-sm text-label-sm text-on-surface-variant uppercase">Design Code</p>
              <h3 class="font-headline-md text-headline-md text-primary break-words">${item.code}</h3>
            </div>
            <span class="design-count-pill">${String(item.page || "").padStart(2, "0")}</span>
          </div>
        </div>
      </article>
    `;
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
            <h2 class="font-headline-md text-headline-md text-primary" data-folder-lightbox-title>Design</h2>
          </div>
          <button class="design-lightbox-close" type="button" aria-label="Close preview">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <img class="design-lightbox-image" data-folder-lightbox-image alt="">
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
    const image = box.querySelector("[data-folder-lightbox-image]");
    const title = box.querySelector("[data-folder-lightbox-title]");
    const code = button.dataset.folderDesignCode || "Design";
    image.src = button.dataset.openFolderDesign;
    image.alt = `${code} design image`;
    title.textContent = code;
    box.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  function render() {
    grid.innerHTML = filtered.length
      ? filtered.map(card).join("")
      : `<div class="lg:col-span-3 bg-white rounded-xl border border-outline-variant p-gutter text-center">
          <h3 class="font-headline-md text-headline-md text-primary mb-2">No designs found</h3>
          <p class="font-body-md text-body-md text-on-surface-variant">Try another design code or category search.</p>
        </div>`;
    if (count) count.textContent = designs.length.toLocaleString();
    if (shown) shown.textContent = filtered.length.toLocaleString();
  }

  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement("div");
    modal.className = "design-modal";
    modal.innerHTML = `
      <div class="design-modal-panel" role="dialog" aria-modal="true" aria-label="Add design PDF">
        <div class="design-lightbox-header">
          <div>
            <p class="font-label-sm text-label-sm text-on-surface-variant uppercase">Admin Action</p>
            <h2 class="font-headline-md text-headline-md text-primary">Add Design PDF</h2>
          </div>
          <button class="design-lightbox-close" type="button" data-close-folder-modal aria-label="Close add PDF">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <form class="design-form" data-folder-design-form>
          <label>
            Category
            <select data-folder-upload-category>
              <option value="cutwork">Cut Work</option>
              <option value="__new__">New Category</option>
            </select>
          </label>
          <label data-new-category-field class="hidden">
            New Category Name
            <input data-folder-upload-new-category placeholder="Example: Bridal">
          </label>
          <label>
            PDF File
            <input data-folder-upload-pdf type="file" accept="application/pdf,.pdf" required>
          </label>
          <p class="design-form-error" data-folder-upload-error></p>
          <div class="flex justify-end gap-3">
            <button class="design-secondary-button" type="button" data-close-folder-modal>Cancel</button>
            <button class="design-primary-button" type="submit">Upload PDF</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener("click", (event) => {
      if (event.target === modal || event.target.closest("[data-close-folder-modal]")) closeModal();
    });
    const categorySelect = modal.querySelector("[data-folder-upload-category]");
    const newCategoryField = modal.querySelector("[data-new-category-field]");
    categorySelect.addEventListener("change", () => {
      newCategoryField.classList.toggle("hidden", categorySelect.value !== "__new__");
    });
    modal.querySelector("[data-folder-design-form]").addEventListener("submit", submitPdf);
    return modal;
  }

  function refreshUploadCategories() {
    const box = ensureModal();
    const select = box.querySelector("[data-folder-upload-category]");
    const current = select.value || "cutwork";
    select.innerHTML = [
      ...categories().map((category) => `<option value="${category}">${categoryLabel(category)}</option>`),
      `<option value="__new__">New Category</option>`,
    ].join("");
    select.value = [...select.options].some((option) => option.value === current) ? current : "cutwork";
  }

  function openModal() {
    const box = ensureModal();
    refreshUploadCategories();
    box.querySelector("[data-folder-upload-error]").textContent = isAdmin() ? "" : "Login with an admin account before uploading PDFs.";
    box.querySelector("[data-folder-design-form]").reset();
    box.querySelector("[data-new-category-field]").classList.add("hidden");
    box.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  async function submitPdf(event) {
    event.preventDefault();
    const box = ensureModal();
    const error = box.querySelector("[data-folder-upload-error]");
    const categorySelect = box.querySelector("[data-folder-upload-category]");
    const newCategory = box.querySelector("[data-folder-upload-new-category]").value.trim();
    const file = box.querySelector("[data-folder-upload-pdf]").files?.[0];
    const category = categorySelect.value === "__new__" ? newCategory : categorySelect.value;
    error.textContent = "";
    if (!isAdmin()) {
      error.textContent = "Admin access required.";
      return;
    }
    if (!category || !file) {
      error.textContent = "Category and PDF file are required.";
      return;
    }
    const formData = new FormData();
    formData.append("category", category);
    formData.append("pdf", file);
    const submit = box.querySelector(".design-primary-button");
    submit.disabled = true;
    submit.textContent = "Extracting...";
    try {
      const response = await fetch("/api/design-folder", {
        method: "POST",
        headers: { Authorization: `Bearer ${token()}` },
        body: formData,
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to upload PDF.");
      designs = Array.isArray(payload.designs) ? payload.designs : designs;
      renderCategoryFilter();
      categoryFilter.value = category;
      applyFilters();
      closeModal();
    } catch (uploadError) {
      error.textContent = uploadError.message;
    } finally {
      submit.disabled = false;
      submit.textContent = "Upload PDF";
    }
  }

  async function loadDesigns() {
    try {
      const response = await fetch("/api/design-folder");
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load designs.");
      designs = Array.isArray(payload.designs) ? payload.designs : [];
      renderCategoryFilter();
      applyFilters();
    } catch (error) {
      grid.innerHTML = `<div class="lg:col-span-3 bg-white rounded-xl border border-outline-variant p-gutter text-center text-on-surface-variant">${error.message}</div>`;
    }
  }

  search?.addEventListener("input", applyFilters);
  categoryFilter?.addEventListener("change", applyFilters);
  grid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-open-folder-design]");
    if (button) openLightbox(button);
  });
  if (addButton) {
    addButton.style.display = isAdmin() ? "inline-grid" : "none";
    addButton.addEventListener("click", openModal);
  }
  loadDesigns();
})();
