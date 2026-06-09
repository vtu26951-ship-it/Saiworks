(function () {
  const logsBody = document.querySelector("[data-history-logs]");
  if (!logsBody) return;

  const cacheKey = "stitch.orders.cache";
  const expensesCacheKey = "stitch.expenses.cache";
  const token = () => localStorage.getItem("stitch.token") || "";
  let orders = [];
  let expenses = [];

  function money(value) {
    return Number(value || 0).toLocaleString(undefined, { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  }

  function orderAmount(order) {
    return Number(order.rate || 0) + Number(order.stitchingCost || 0);
  }

  function dateOnly(value) {
    if (!value) return "";
    const match = String(value).match(/^\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : "";
  }

  function dateText(value) {
    const [year, month, day] = dateOnly(value).split("-");
    if (!year || !month || !day) return "-";
    return new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function setText(selector, value) {
    const element = document.querySelector(selector);
    if (element) element.textContent = value;
  }

  function isFinished(order) {
    return ["Completed", "Delivered"].includes(order.status);
  }

  function typeLabel(order) {
    return order.blouseType === "Normal" ? "Normal Blouse" : "Work Blouse";
  }

  function expenseType(expense) {
    return expense.blouseType === "Normal Blouse" || expense.blouseType === "Normal" ? "Normal" : "Work";
  }

  function monthKey(date) {
    const value = dateOnly(date);
    return value ? value.slice(0, 7) : "";
  }

  function lastSixMonths() {
    const now = new Date();
    return Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      return {
        key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
        label: date.toLocaleDateString(undefined, { month: "short" }),
      };
    });
  }

  function renderBarChart(selector, values) {
    const chart = document.querySelector(selector);
    if (!chart) return;
    const max = Math.max(...values.map((item) => item.value), 1);
    chart.innerHTML = values
      .map((item) => {
        const height = Math.max(8, Math.round((item.value / max) * 100));
        const color = item.value === max && item.value > 0 ? "bg-[#103713]" : "bg-[#628B35]";
        return `
          <div class="w-full h-full flex flex-col items-center justify-end gap-2">
            <span class="font-label-sm text-on-surface-variant">${item.value ? money(item.value) : "-"}</span>
            <div title="${money(item.value)}" class="${color} w-full rounded-t-lg transition-all duration-700" style="height: ${height}%; min-height: 10px;"></div>
            <span class="mt-2 font-label-sm text-on-surface-variant">${item.label}</span>
          </div>
        `;
      })
      .join("");
  }

  function statusClass(status) {
    if (["Completed", "Delivered"].includes(status)) return "bg-secondary-container text-on-secondary-container";
    if (status === "In Progress") return "bg-surface-container-high text-on-surface-variant";
    return "bg-surface-container text-secondary";
  }

  function renderLogs() {
    const visible = orders
      .slice()
      .sort((a, b) => dateOnly(b.deliveryDate || b.orderDate).localeCompare(dateOnly(a.deliveryDate || a.orderDate)))
      .slice(0, 12);
    logsBody.innerHTML = visible.length
      ? visible
          .map(
            (order) => `
            <tr class="hover:bg-surface-container-lowest transition-colors">
              <td class="px-gutter py-4 font-body-md">${dateText(order.deliveryDate || order.orderDate)}</td>
              <td class="px-gutter py-4 font-body-md">${typeLabel(order)}</td>
              <td class="px-gutter py-4 font-body-md">
                <a class="text-primary font-semibold hover:text-secondary transition-colors" href="../stitch_customer_details/code.html?order=${order.id}">${order.customerName}</a>
              </td>
              <td class="px-gutter py-4 font-body-md">${money(orderAmount(order))}</td>
              <td class="px-gutter py-4">
                <span class="px-3 py-1 ${statusClass(order.status)} rounded-full text-xs font-semibold">${order.status}</span>
              </td>
            </tr>
          `,
          )
          .join("")
      : `<tr><td colspan="5" class="px-gutter py-8 text-center font-body-md text-on-surface-variant">No order history yet.</td></tr>`;
  }

  function render() {
    const finished = orders.filter(isFinished);
    const workOrders = orders.filter((order) => (order.blouseType || "Work") === "Work");
    const normalOrders = orders.filter((order) => order.blouseType === "Normal");
    const workFinished = finished.filter((order) => (order.blouseType || "Work") === "Work");
    const normalFinished = finished.filter((order) => order.blouseType === "Normal");
    const workRevenue = workFinished.reduce((sum, order) => sum + orderAmount(order), 0);
    const normalRevenue = normalFinished.reduce((sum, order) => sum + orderAmount(order), 0);
    const workBalance = workFinished.reduce((sum, order) => sum + Number(order.balancePayment || 0), 0);
    const normalBalance = normalFinished.reduce((sum, order) => sum + Number(order.balancePayment || 0), 0);
    const workExpenses = expenses.filter((expense) => expenseType(expense) === "Work").reduce((sum, expense) => sum + Number(expense.cost || 0), 0);
    const normalExpenses = expenses.filter((expense) => expenseType(expense) === "Normal").reduce((sum, expense) => sum + Number(expense.cost || 0), 0);
    const workProfit = workRevenue - workExpenses;
    const normalProfit = normalRevenue - normalExpenses;
    const months = lastSixMonths();

    setText("[data-history-work-finished]", workFinished.length.toLocaleString());
    setText("[data-history-work-revenue]", money(workRevenue));
    setText("[data-history-work-balance]", money(workBalance));
    setText("[data-history-work-expenses]", money(workExpenses));
    setText("[data-history-work-profit]", money(workProfit));
    setText("[data-history-normal-finished]", normalFinished.length.toLocaleString());
    setText("[data-history-normal-revenue]", money(normalRevenue));
    setText("[data-history-normal-balance]", money(normalBalance));
    setText("[data-history-normal-expenses]", money(normalExpenses));
    setText("[data-history-normal-profit]", money(normalProfit));

    renderBarChart(
      "[data-history-work-chart]",
      months.map((month) => ({
        ...month,
        value: workOrders.filter((order) => monthKey(order.orderDate || order.deliveryDate) === month.key).reduce((sum, order) => sum + orderAmount(order), 0),
      })),
    );
    renderBarChart(
      "[data-history-normal-chart]",
      months.map((month) => ({
        ...month,
        value: normalOrders.filter((order) => monthKey(order.orderDate || order.deliveryDate) === month.key).reduce((sum, order) => sum + orderAmount(order), 0),
      })),
    );
    renderLogs();
  }

  function loadCachedOrders() {
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "[]");
      orders = Array.isArray(cached) ? cached : [];
      const cachedExpenses = JSON.parse(localStorage.getItem(expensesCacheKey) || "[]");
      expenses = Array.isArray(cachedExpenses) ? cachedExpenses : [];
      if (orders.length || expenses.length) render();
    } catch {
      orders = [];
      expenses = [];
    }
  }

  function saveCachedOrders() {
    localStorage.setItem(cacheKey, JSON.stringify(orders));
  }

  function saveCachedExpenses() {
    localStorage.setItem(expensesCacheKey, JSON.stringify(expenses));
  }

  async function loadOrders() {
    loadCachedOrders();
    try {
      const response = await fetch("/api/orders", { headers: { Authorization: `Bearer ${token()}` } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load history.");
      orders = Array.isArray(payload.orders) ? payload.orders : [];
      saveCachedOrders();
      render();
    } catch (error) {
      if (!orders.length) logsBody.innerHTML = `<tr><td colspan="5" class="px-gutter py-8 text-center font-body-md text-on-surface-variant">${error.message}</td></tr>`;
    }
  }

  async function loadExpenses() {
    try {
      const response = await fetch("/api/expenses", { headers: { Authorization: `Bearer ${token()}` } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load expenses.");
      expenses = Array.isArray(payload.expenses) ? payload.expenses : [];
      saveCachedExpenses();
      render();
    } catch {
      render();
    }
  }

  loadCachedOrders();
  Promise.all([loadOrders(), loadExpenses()]);
})();
