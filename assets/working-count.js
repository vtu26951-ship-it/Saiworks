(function () {
  const workBody = document.querySelector("[data-work-orders-body]");
  const normalBody = document.querySelector("[data-normal-orders-body]");
  if (!workBody || !normalBody) return;

  const token = () => localStorage.getItem("stitch.token") || "";
  const cacheKey = "stitch.orders.cache";
  const search = document.querySelector("[data-working-search]");
  let orders = [];

  function dateOnly(value) {
    if (!value) return "";
    const match = String(value).match(/^\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : "";
  }

  function dateText(value) {
    const [year, month, day] = dateOnly(value).split("-");
    if (!year || !month || !day) return "-";
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function isActive(order) {
    return !["Completed", "Delivered"].includes(order.status);
  }

  function isOverdue(order) {
    const value = dateOnly(order.deliveryDate);
    if (!value || !isActive(order)) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [year, month, day] = value.split("-");
    return new Date(Number(year), Number(month) - 1, Number(day)) < today;
  }

  function setText(selector, value) {
    const element = document.querySelector(selector);
    if (element) element.textContent = value;
  }

  function statusClass(status) {
    if (status === "Pending") return "bg-secondary-container text-on-secondary-container";
    if (status === "In Progress") return "bg-surface-container-high text-secondary";
    return "bg-secondary text-white";
  }

  function row(order, type) {
    const overdue = isOverdue(order);
    const designCode = type === "Work" ? order.designCode || "-" : "Normal Blouse";
    return `
      <tr class="transition-colors hover:bg-surface-container-low">
        <td class="px-6 py-4 font-body-md text-body-md">
          <a class="text-primary font-semibold hover:text-secondary transition-colors" href="../stitch_customer_details/code.html?order=${order.id}">${order.customerName}</a>
        </td>
        <td class="px-6 py-4 font-body-md text-body-md text-on-surface-variant">${designCode}</td>
        <td class="px-6 py-4 font-body-md text-body-md">${dateText(order.orderDate)}</td>
        <td class="px-6 py-4 font-body-md text-body-md ${overdue ? "text-error" : ""}">
          <span class="inline-flex items-center gap-2">
            ${dateText(order.deliveryDate)}
            ${overdue ? '<span class="material-symbols-outlined text-[18px]">history</span>' : ""}
          </span>
        </td>
        <td class="px-6 py-4">
          <span class="${statusClass(order.status)} px-3 py-1 rounded-full text-label-sm font-label-sm">${order.status}</span>
        </td>
      </tr>
    `;
  }

  function emptyRow(message) {
    return `<tr><td colspan="5" class="px-6 py-8 text-center font-body-md text-body-md text-on-surface-variant">${message}</td></tr>`;
  }

  function matching(order, query) {
    if (!query) return true;
    return `${order.customerName} ${order.phoneNumber || ""} ${order.designCode || ""} ${order.status}`.toLowerCase().includes(query);
  }

  function render() {
    const query = (search?.value || "").trim().toLowerCase();
    const workOrders = orders.filter((order) => (order.blouseType || "Work") === "Work");
    const normalOrders = orders.filter((order) => order.blouseType === "Normal");
    const activeWork = workOrders.filter(isActive);
    const activeNormal = normalOrders.filter(isActive);
    const workInProgress = workOrders.filter((order) => order.status === "In Progress").length;
    const normalInProgress = normalOrders.filter((order) => order.status === "In Progress").length;
    const visibleWork = activeWork.filter((order) => matching(order, query));
    const visibleNormal = activeNormal.filter((order) => matching(order, query));
    setText("[data-work-total-orders]", workOrders.length.toLocaleString());
    setText("[data-work-in-progress]", workInProgress.toLocaleString());
    setText("[data-normal-total-orders]", normalOrders.length.toLocaleString());
    setText("[data-normal-in-progress]", normalInProgress.toLocaleString());

    workBody.innerHTML = visibleWork.length ? visibleWork.map((order) => row(order, "Work")).join("") : emptyRow("No active work blouse orders.");
    normalBody.innerHTML = visibleNormal.length ? visibleNormal.map((order) => row(order, "Normal")).join("") : emptyRow("No active normal blouse orders.");
  }

  function loadCachedOrders() {
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "[]");
      orders = Array.isArray(cached) ? cached : [];
      if (orders.length) render();
    } catch {
      orders = [];
    }
  }

  function saveCachedOrders() {
    localStorage.setItem(cacheKey, JSON.stringify(orders));
  }

  async function loadOrders() {
    loadCachedOrders();
    try {
      const response = await fetch("/api/orders", { headers: { Authorization: `Bearer ${token()}` } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load working count.");
      orders = Array.isArray(payload.orders) ? payload.orders : [];
      saveCachedOrders();
      render();
    } catch (error) {
      if (!orders.length) {
        workBody.innerHTML = emptyRow(error.message);
        normalBody.innerHTML = emptyRow(error.message);
      }
    }
  }

  search?.addEventListener("input", render);
  loadOrders();
})();
