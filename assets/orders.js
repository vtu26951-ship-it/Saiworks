(function () {
  const grid = document.querySelector("[data-orders-grid]");
  if (!grid) return;

  const empty = document.querySelector("[data-orders-empty]");
  const count = document.querySelector("[data-order-count]");
  const search = document.querySelector("[data-order-search]");
  const statusFilter = document.querySelector("[data-order-status-filter]");
  const sortControl = document.querySelector("[data-order-sort]");
  const statTodayDeliveries = document.querySelector("[data-stat-today-deliveries]");
  const statTotalOrders = document.querySelector("[data-stat-total-orders]");
  const statActiveBlouses = document.querySelector("[data-stat-active-blouses]");
  const statMonthlyGrowth = document.querySelector("[data-stat-monthly-growth]");
  const statMonthlyGrowthDetail = document.querySelector("[data-stat-monthly-growth-detail]");
  const token = () => localStorage.getItem("stitch.token") || "";
  const cacheKey = "stitch.orders.cache";
  let orders = [];
  let catalogDesigns = Array.isArray(window.STITCH_DESIGNS) ? window.STITCH_DESIGNS : [];
  let editingOrderId = null;

  function money(value) {
    return Number(value || 0).toLocaleString(undefined, { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  }

  function dateText(value) {
    if (!value) return "-";
    const [year, month, day] = dateOnly(value).split("-");
    if (!year || !month || !day) return "-";
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function dateOnly(value) {
    if (!value) return "";
    const text = String(value);
    const match = text.match(/^\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : "";
  }

  function sameMonth(value, offset = 0) {
    if (!value) return false;
    const [year, month] = dateOnly(value).split("-");
    if (!year || !month) return false;
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return Number(year) === target.getFullYear() && Number(month) - 1 === target.getMonth();
  }

  function monthLabel(offset = 0) {
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return target.toLocaleDateString(undefined, { month: "short" });
  }

  function filteredOrders() {
    const q = (search?.value || "").trim().toLowerCase();
    const status = statusFilter?.value || "all";
    const visible = orders.filter((order) => {
      const haystack = `${order.customerName} ${order.phoneNumber} ${order.blouseType || "Work"} ${order.designName} ${order.designCode}`.toLowerCase();
      const matchesSearch = !q || haystack.includes(q);
      const matchesStatus = status === "all" || order.status === status;
      return matchesSearch && matchesStatus;
    });
    const sortValue = sortControl?.value || "delivery-asc";
    visible.sort((a, b) => {
      if (sortValue === "delivery-desc") return dateOnly(b.deliveryDate).localeCompare(dateOnly(a.deliveryDate));
      if (sortValue === "taken-desc") return dateOnly(b.orderDate).localeCompare(dateOnly(a.orderDate));
      if (sortValue === "taken-asc") return dateOnly(a.orderDate).localeCompare(dateOnly(b.orderDate));
      if (sortValue === "balance-desc") return Number(b.balancePayment || 0) - Number(a.balancePayment || 0);
      return dateOnly(a.deliveryDate).localeCompare(dateOnly(b.deliveryDate));
    });
    return visible;
  }

  function normalizeImagePath(file) {
    if (!file) return "";
    if (file.startsWith("/") || file.startsWith("data:")) return file;
    return `/${file}`;
  }

  function findDesign(code) {
    const target = String(code || "").trim().toUpperCase();
    return catalogDesigns.find((design) => String(design.code || "").toUpperCase() === target);
  }

  function calculateBalance(form) {
    const rate = Number(form.elements.rate?.value || 0);
    const stitchingCost = isWorkBlouse(form) ? Number(form.elements.stitchingCost?.value || 0) : 0;
    const advance = Number(form.elements.advancePayment?.value || 0);
    return Math.max(0, rate + stitchingCost - advance);
  }

  function orderAmount(order) {
    return Number(order.rate || 0) + Number(order.stitchingCost || 0);
  }

  function render() {
    const visible = filteredOrders();
    count.textContent = `${visible.length} order${visible.length === 1 ? "" : "s"} shown`;
    empty.classList.toggle("hidden", visible.length > 0);
    grid.innerHTML = visible
      .map((order) => {
        const blouseType = order.blouseType || "Work";
        const isWork = blouseType !== "Normal";
        const designLabel = isWork ? order.designCode : "Normal Blouse";
        const imageMarkup = isWork
          ? `<img alt="${order.designCode} blouse design" class="w-14 h-14 rounded-lg object-cover bg-surface-container" src="${order.designImage}">`
          : `<div class="w-14 h-14 rounded-lg bg-surface-container flex items-center justify-center text-primary">
              <span class="material-symbols-outlined">checkroom</span>
            </div>`;
        return `
        <article class="bg-surface-container-lowest rounded-xl p-6 border border-outline-variant card-shadow group">
          <div class="flex justify-between items-start gap-4 mb-4">
            <div class="flex gap-4">
              ${imageMarkup}
              <div>
                <a class="font-headline-md text-[19px] text-on-surface mb-1 group-hover:text-secondary transition-colors" href="../stitch_customer_details/code.html?order=${order.id}">${order.customerName}</a>
                <p class="font-label-sm text-on-surface-variant">${designLabel}</p>
                <p class="font-label-sm text-on-surface-variant">${isWork ? "Work Blouse" : "Normal Blouse"}</p>
                <p class="font-label-sm text-on-surface-variant">${order.phoneNumber || "No phone"}</p>
              </div>
            </div>
            <span class="bg-secondary-container text-on-secondary-container px-3 py-1 rounded-full text-[12px] font-bold">${order.status}</span>
          </div>
          <div class="space-y-3 pt-4 border-t border-outline-variant/60">
            <div class="flex justify-between items-center">
              <span class="text-on-surface-variant font-label-md">Amount</span>
              <span class="font-body-md font-semibold text-on-surface">${money(orderAmount(order))}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-on-surface-variant font-label-md">Stitching Cost</span>
              <span class="font-body-md font-semibold text-on-surface">${money(order.stitchingCost)}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-on-surface-variant font-label-md">Advance</span>
              <span class="font-body-md font-semibold text-secondary">${money(order.advancePayment)}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-on-surface-variant font-label-md">Balance</span>
              <span class="font-body-md font-semibold text-on-surface">${money(order.balancePayment)}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-on-surface-variant font-label-md">Delivery</span>
              <span class="font-body-md font-semibold text-on-surface">${dateText(order.deliveryDate)}</span>
            </div>
          </div>
          <button data-edit-order="${order.id}" class="w-full mt-6 py-2 border border-outline-variant rounded-lg text-on-surface font-label-md hover:bg-secondary hover:text-white transition-all duration-300">
            Edit Order
          </button>
        </article>
      `;
      })
      .join("");
    renderStats();
  }

  function loadCachedOrders() {
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "[]");
      orders = Array.isArray(cached) ? cached : [];
    } catch {
      orders = [];
    }
  }

  function saveCachedOrders() {
    localStorage.setItem(cacheKey, JSON.stringify(orders));
  }

  function renderStats() {
    const totalDeliveries = orders.filter((order) => ["Delivered", "Completed"].includes(order.status)).length;
    const activeBlouses = orders.filter((order) => !["Completed", "Delivered"].includes(order.status)).length;
    const thisMonthOrders = orders.filter((order) => sameMonth(order.orderDate, 0)).length;
    const lastMonthOrders = orders.filter((order) => sameMonth(order.orderDate, -1)).length;
    const growth = lastMonthOrders === 0 ? (thisMonthOrders > 0 ? 100 : 0) : Math.round(((thisMonthOrders - lastMonthOrders) / lastMonthOrders) * 100);
    if (statTodayDeliveries) statTodayDeliveries.textContent = totalDeliveries.toLocaleString();
    if (statTotalOrders) statTotalOrders.textContent = orders.length.toLocaleString();
    if (statActiveBlouses) statActiveBlouses.textContent = activeBlouses.toLocaleString();
    if (statMonthlyGrowth) statMonthlyGrowth.textContent = `${growth >= 0 ? "+" : ""}${growth}%`;
    if (statMonthlyGrowthDetail) statMonthlyGrowthDetail.textContent = `${monthLabel(0)}: ${thisMonthOrders} vs ${monthLabel(-1)}: ${lastMonthOrders}`;
  }

  async function loadOrders() {
    loadCachedOrders();
    render();
    try {
      const response = await fetch("/api/orders", { headers: { Authorization: `Bearer ${token()}` } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load orders.");
      orders = payload.orders || [];
      saveCachedOrders();
      render();
    } catch (error) {
      count.textContent = orders.length ? `${orders.length} cached order${orders.length === 1 ? "" : "s"} shown` : error.message;
      render();
    }
  }

  async function loadServerDesigns() {
    try {
      const response = await fetch("/api/designs");
      const payload = await response.json();
      if (response.ok && Array.isArray(payload.designs)) {
        catalogDesigns = [...payload.designs, ...catalogDesigns];
      }
    } catch {
      // Static catalog data still works if server designs are unavailable.
    }
  }

  function ensureModal() {
    let modal = document.querySelector("[data-order-modal]");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.className = "order-modal";
    modal.dataset.orderModal = "true";
    modal.innerHTML = `
      <div class="order-modal-panel">
        <div class="p-gutter border-b border-outline-variant flex items-center justify-between">
          <div>
            <p class="font-label-sm text-label-sm text-on-surface-variant uppercase">New Customer Order</p>
            <h2 class="font-headline-md text-headline-md text-primary">Create Blouse Order</h2>
          </div>
          <button type="button" data-close-order-modal class="w-10 h-10 rounded-full border border-outline-variant bg-white text-primary">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>
        <form data-order-form class="grid grid-cols-1 lg:grid-cols-12 gap-gutter p-gutter">
          <div class="lg:col-span-5 bg-white rounded-[16px] p-stack-md border border-surface-container-high space-y-4">
            <h3 class="font-headline-md text-headline-md text-primary">Customer & Payment</h3>
            <label class="order-field">Customer Name<input name="customerName" required placeholder="Customer name"></label>
            <label class="order-field">Phone Number<input name="phoneNumber" required placeholder="+91 98765 43210"></label>
            <label class="order-field">Blouse Type<select name="blouseType"><option value="Work">Work Blouse</option><option value="Normal">Normal Blouse</option></select></label>
            <label class="order-field" data-work-only>Design Code<input name="designCode" placeholder="BH156"></label>
            <div class="grid grid-cols-2 gap-4">
              <label class="order-field">Rate<input name="rate" required type="number" min="0" step="1"></label>
              <label class="order-field">Advance Payment<input name="advancePayment" required type="number" min="0" step="1"></label>
            </div>
            <label class="order-field" data-work-only>Stitching Cost (Other)<input name="stitchingCost" type="number" min="0" step="1" value="0"></label>
            <label class="order-field">Balance Payment<input name="balancePayment" readonly type="number"></label>
          </div>
          <div class="lg:col-span-7 bg-white rounded-[16px] p-stack-md border border-surface-container-high space-y-4">
            <h3 class="font-headline-md text-headline-md text-primary">Design Preview & Dates</h3>
            <div class="grid grid-cols-2 gap-4">
              <label class="order-field">Date Blouse Taken<input name="orderDate" required type="date"></label>
              <label class="order-field">Delivery Date<input name="deliveryDate" required type="date"></label>
            </div>
            <label class="order-field">Status<select name="status"><option>Pending</option><option>In Progress</option><option>Completed</option><option>Delivered</option></select></label>
            <input name="designImagePath" type="hidden">
            <p data-design-match data-work-only class="font-label-md text-label-md text-on-surface-variant">Enter a design code to load its image from Design Info.</p>
            <img data-order-preview data-work-only class="order-preview" alt="Design blouse preview">
            <div data-normal-preview class="hidden rounded-[16px] border border-dashed border-outline-variant bg-surface-container-low p-8 text-center text-on-surface-variant font-label-md">
              Normal blouse order. Design code and design image are not required.
            </div>
            <p data-order-error class="order-error"></p>
            <div class="flex justify-end gap-3">
              <button type="button" data-close-order-modal class="px-5 py-3 rounded-lg border border-outline-variant text-primary font-label-md">Cancel</button>
              <button type="submit" class="px-5 py-3 rounded-lg bg-secondary text-on-secondary font-label-md">Save Order</button>
            </div>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener("click", (event) => {
      if (event.target === modal || event.target.closest("[data-close-order-modal]")) closeModal();
    });
    const form = modal.querySelector("[data-order-form]");
    const rate = form.elements.rate;
    const stitching = form.elements.stitchingCost;
    const advance = form.elements.advancePayment;
    const balance = form.elements.balancePayment;
    const updateBalance = () => {
      balance.value = calculateBalance(form);
    };
    rate.addEventListener("input", updateBalance);
    stitching.addEventListener("input", updateBalance);
    advance.addEventListener("input", updateBalance);
    form.elements.blouseType.addEventListener("change", () => updateBlouseTypeUI(form));
    form.elements.designCode.addEventListener("input", () => updateDesignPreview(form));
    form.addEventListener("submit", submitOrder);
    return modal;
  }

  function isWorkBlouse(form) {
    return form.elements.blouseType.value !== "Normal";
  }

  function updateBlouseTypeUI(form) {
    const isWork = isWorkBlouse(form);
    form.querySelectorAll("[data-work-only]").forEach((node) => {
      node.classList.toggle("hidden", !isWork);
    });
    form.querySelector("[data-normal-preview]")?.classList.toggle("hidden", isWork);
    form.elements.designCode.required = isWork;
    if (isWork) {
      updateDesignPreview(form);
      form.elements.balancePayment.value = calculateBalance(form);
      return;
    }
    form.elements.designCode.value = "";
    form.elements.designImagePath.value = "";
    form.elements.stitchingCost.value = 0;
    form.elements.balancePayment.value = calculateBalance(form);
    const preview = form.querySelector("[data-order-preview]");
    preview.removeAttribute("src");
    preview.classList.remove("has-image");
    form.querySelector("[data-design-match]").textContent = "Enter a design code to load its image from Design Info.";
  }

  function updateDesignPreview(form) {
    if (!isWorkBlouse(form)) return;
    const design = findDesign(form.elements.designCode.value);
    const preview = form.querySelector("[data-order-preview]");
    const match = form.querySelector("[data-design-match]");
    if (!design) {
      form.elements.designImagePath.value = "";
      preview.removeAttribute("src");
      preview.classList.remove("has-image");
      match.textContent = "No matching design found in Design Info.";
      return;
    }
    const path = normalizeImagePath(design.file);
    form.elements.designImagePath.value = path;
    preview.src = path;
    preview.classList.add("has-image");
    match.textContent = `Matched ${design.code} from Design Info${design.stitches ? ` / ${Number(design.stitches).toLocaleString()} stitches` : ""}.`;
  }

  function openModal(order = null) {
    const modal = ensureModal();
    const form = modal.querySelector("[data-order-form]");
    const title = modal.querySelector("h2");
    form.reset();
    form.querySelector("[data-order-error]").textContent = "";
    form.querySelector("[data-order-preview]").classList.remove("has-image");
    editingOrderId = order?.id || null;
    title.textContent = editingOrderId ? "Edit Blouse Order" : "Create Blouse Order";
    form.elements.blouseType.value = order?.blouseType === "Normal" ? "Normal" : "Work";
    if (order) {
      form.elements.customerName.value = order.customerName || "";
      form.elements.phoneNumber.value = order.phoneNumber || "";
      form.elements.designCode.value = order.designCode || "";
      form.elements.rate.value = order.rate || 0;
      form.elements.stitchingCost.value = order.stitchingCost || 0;
      form.elements.advancePayment.value = order.advancePayment || 0;
      form.elements.balancePayment.value = order.balancePayment || 0;
      form.elements.orderDate.value = dateOnly(order.orderDate);
      form.elements.deliveryDate.value = dateOnly(order.deliveryDate);
      form.elements.status.value = order.status || "Pending";
      form.elements.designImagePath.value = order.designImage || "";
      const preview = form.querySelector("[data-order-preview]");
      if (form.elements.blouseType.value === "Work") {
        preview.src = order.designImage;
        preview.classList.add("has-image");
        form.querySelector("[data-design-match]").textContent = `Matched ${order.designCode} from Design Info.`;
      }
    }
    updateBlouseTypeUI(form);
    modal.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    const modal = document.querySelector("[data-order-modal]");
    if (!modal) return;
    modal.classList.remove("is-open");
    document.body.style.overflow = "";
    editingOrderId = null;
  }

  async function submitOrder(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const error = form.querySelector("[data-order-error]");
    error.textContent = "";
    if (isWorkBlouse(form)) updateDesignPreview(form);
    if (isWorkBlouse(form) && !form.elements.designImagePath.value) {
      error.textContent = "Enter a design code that exists in Design Info.";
      return;
    }
    const orderPayload = {
      customerName: form.elements.customerName.value,
      phoneNumber: form.elements.phoneNumber.value,
      blouseType: form.elements.blouseType.value,
      designCode: form.elements.designCode.value,
      rate: form.elements.rate.value,
      stitchingCost: isWorkBlouse(form) ? form.elements.stitchingCost.value : 0,
      advancePayment: form.elements.advancePayment.value,
      balancePayment: calculateBalance(form),
      orderDate: form.elements.orderDate.value,
      deliveryDate: form.elements.deliveryDate.value,
      status: form.elements.status.value,
      designImagePath: form.elements.designImagePath.value,
    };
    try {
      const response = await fetch(editingOrderId ? `/api/orders/${editingOrderId}` : "/api/orders", {
        method: editingOrderId ? "PUT" : "POST",
        headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
        body: JSON.stringify(orderPayload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save order.");
      if (editingOrderId) {
        orders = orders.map((order) => (order.id === result.order.id ? result.order : order));
      } else {
        orders.unshift(result.order);
      }
      saveCachedOrders();
      form.reset();
      form.querySelector("[data-order-preview]").classList.remove("has-image");
      updateBlouseTypeUI(form);
      closeModal();
      render();
    } catch (submitError) {
      error.textContent = submitError.message;
    }
  }

  document.querySelectorAll("[data-open-order-modal], .fixed.bottom-8").forEach((button) => {
    button.addEventListener("click", () => openModal());
  });
  grid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-edit-order]");
    if (!button) return;
    const order = orders.find((item) => String(item.id) === String(button.dataset.editOrder));
    if (order) openModal(order);
  });
  search?.addEventListener("input", render);
  statusFilter?.addEventListener("change", render);
  sortControl?.addEventListener("change", render);
  loadServerDesigns().then(loadOrders);
})();
