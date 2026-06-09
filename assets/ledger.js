(function () {
  const clientList = document.querySelector("[data-ledger-client-list]");
  const tableBody = document.querySelector("[data-ledger-table-body]");
  if (!clientList || !tableBody) return;

  const cacheKey = "stitch.orders.cache";
  const token = () => localStorage.getItem("stitch.token") || "";
  const search = document.querySelector("[data-ledger-search]");
  const exportPdf = document.querySelector("[data-ledger-export-pdf]");
  const exportExcel = document.querySelector("[data-ledger-export-excel]");
  let orders = [];
  let selectedCustomer = "";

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

  function initials(name) {
    return String(name || "C")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("");
  }

  function setText(selector, value) {
    const element = document.querySelector(selector);
    if (element) element.textContent = value;
  }

  function customerGroups() {
    const groups = new Map();
    orders.forEach((order) => {
      const name = order.customerName || "Unknown Customer";
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(order);
    });
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }

  function filteredCustomers() {
    const query = (search?.value || "").trim().toLowerCase();
    return customerGroups().filter(([name, items]) => {
      const phone = items.find((order) => order.phoneNumber)?.phoneNumber || "";
      return !query || `${name} ${phone}`.toLowerCase().includes(query);
    });
  }

  function renderClients() {
    const customers = filteredCustomers();
    if (!selectedCustomer && customers[0]) selectedCustomer = customers[0][0];
    if (!customers.length) {
      clientList.innerHTML = `<p class="px-4 py-6 text-center text-on-surface-variant font-label-md">No clients found.</p>`;
      return;
    }
    clientList.innerHTML = customers
      .map(([name, items]) => {
        const active = name === selectedCustomer;
        const phone = items.find((order) => order.phoneNumber)?.phoneNumber || "No phone";
        return `
          <button data-ledger-client="${name}" class="w-full flex items-center gap-4 p-4 rounded-xl transition-all ${active ? "bg-secondary-container text-on-secondary-container" : "hover:bg-surface-container-high text-on-surface"}">
            <div class="w-10 h-10 rounded-full ${active ? "bg-secondary text-white" : "bg-tertiary-fixed text-tertiary"} flex items-center justify-center font-bold">${initials(name)}</div>
            <div class="text-left">
              <p class="font-label-md text-label-md font-semibold">${name}</p>
              <p class="text-xs ${active ? "opacity-70" : "text-outline"}">${phone}</p>
            </div>
          </button>
        `;
      })
      .join("");
  }

  function paymentStatus(order) {
    return Number(order.balancePayment || 0) > 0 ? "Partially Paid" : "Paid";
  }

  function statusClass(order) {
    return Number(order.balancePayment || 0) > 0
      ? "bg-surface-container-high text-on-surface-variant"
      : "bg-secondary text-on-secondary";
  }

  function selectedOrders() {
    return orders
      .filter((order) => order.customerName === selectedCustomer)
      .sort((a, b) => dateOnly(b.orderDate || b.deliveryDate).localeCompare(dateOnly(a.orderDate || a.deliveryDate)));
  }

  function selectedTotals() {
    const items = selectedOrders();
    return {
      items,
      totalAmount: items.reduce((sum, order) => sum + orderAmount(order), 0),
      totalAdvance: items.reduce((sum, order) => sum + Number(order.advancePayment || 0), 0),
      totalBalance: items.reduce((sum, order) => sum + Number(order.balancePayment || 0), 0),
    };
  }

  function renderLedger() {
    const { items, totalAmount, totalAdvance, totalBalance } = selectedTotals();
    const firstDate = items.map((order) => dateOnly(order.orderDate)).filter(Boolean).sort()[0];

    setText("[data-ledger-customer-name]", selectedCustomer || "Select a client");
    setText("[data-ledger-customer-subtitle]", firstDate ? `Active Ledger since ${dateText(firstDate)}` : "Live ledger from saved orders");
    setText("[data-ledger-total-orders]", `${items.length} Item${items.length === 1 ? "" : "s"}`);
    setText("[data-ledger-total-amount]", money(totalAmount));
    setText("[data-ledger-total-advance]", money(totalAdvance));
    setText("[data-ledger-total-balance]", money(totalBalance));

    tableBody.innerHTML = items.length
      ? items
          .map(
            (order) => `
            <tr class="hover:bg-surface-container transition-colors">
              <td class="px-6 py-5 font-label-md text-label-md font-semibold text-primary">${order.designCode || "Normal Blouse"}</td>
              <td class="px-6 py-5 font-body-md text-body-md">
                <a class="text-primary hover:text-secondary font-semibold" href="../stitch_customer_details/code.html?order=${order.id}">${order.customerName}</a>
              </td>
              <td class="px-6 py-5 font-body-md text-body-md">${money(orderAmount(order))}</td>
              <td class="px-6 py-5 font-body-md text-body-md">${money(order.advancePayment)}</td>
              <td class="px-6 py-5 font-body-md text-body-md font-bold ${Number(order.balancePayment || 0) > 0 ? "text-error" : "text-secondary"}">${money(order.balancePayment)}</td>
              <td class="px-6 py-5 font-body-md text-body-md">${dateText(order.orderDate)}</td>
              <td class="px-6 py-5 text-center">
                <span class="px-3 py-1 ${statusClass(order)} font-label-sm text-label-sm rounded-full">${paymentStatus(order)}</span>
              </td>
            </tr>
          `,
          )
          .join("")
      : `<tr><td colspan="7" class="px-6 py-8 text-center text-on-surface-variant font-body-md">No ledger entries for this client.</td></tr>`;
  }

  function render() {
    renderClients();
    if (!selectedCustomer && orders[0]) selectedCustomer = orders[0].customerName;
    renderLedger();
  }

  function csvCell(value) {
    const text = String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
  }

  function safeFileName(value) {
    return String(value || "ledger")
      .trim()
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "ledger";
  }

  function downloadExcelCsv() {
    const { items, totalAmount, totalAdvance, totalBalance } = selectedTotals();
    if (!items.length) return;
    const rows = [
      ["Customer", selectedCustomer],
      ["Total Orders", items.length],
      ["Total Amount", totalAmount],
      ["Total Advance", totalAdvance],
      ["Total Balance", totalBalance],
      [],
      ["Design Code", "Customer", "Amount", "Advance", "Balance", "Date", "Payment Status", "Order Status"],
      ...items.map((order) => [
        order.designCode || "Normal Blouse",
        order.customerName,
        orderAmount(order),
        Number(order.advancePayment || 0),
        Number(order.balancePayment || 0),
        dateOnly(order.orderDate),
        paymentStatus(order),
        order.status,
      ]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeFileName(selectedCustomer)}-ledger.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function printableRows(items) {
    return items
      .map(
        (order) => `
        <tr>
          <td>${order.designCode || "Normal Blouse"}</td>
          <td>${order.customerName}</td>
          <td>${money(orderAmount(order))}</td>
          <td>${money(order.advancePayment)}</td>
          <td>${money(order.balancePayment)}</td>
          <td>${dateText(order.orderDate)}</td>
          <td>${paymentStatus(order)}</td>
        </tr>
      `,
      )
      .join("");
  }

  function exportLedgerPdf() {
    const { items, totalAmount, totalAdvance, totalBalance } = selectedTotals();
    if (!items.length) return;
    const printWindow = window.open("", "_blank", "width=1100,height=800");
    if (!printWindow) return;
    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${selectedCustomer} Ledger</title>
          <style>
            body { font-family: Arial, sans-serif; color: #1f271f; padding: 32px; }
            h1 { color: #103713; margin-bottom: 4px; }
            .meta { color: #5f665c; margin-bottom: 24px; }
            .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 28px; }
            .card { border: 1px solid #d8ddd2; border-radius: 10px; padding: 14px; }
            .label { color: #628B35; font-size: 11px; text-transform: uppercase; font-weight: 700; margin-bottom: 8px; }
            .value { font-size: 20px; font-weight: 800; color: #103713; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border-bottom: 1px solid #e1e5dc; padding: 10px; text-align: left; font-size: 13px; }
            th { color: #103713; text-transform: uppercase; font-size: 11px; }
            @media print { body { padding: 18px; } }
          </style>
        </head>
        <body>
          <h1>${selectedCustomer}</h1>
          <div class="meta">Stitch Atelier Ledger / ${new Date().toLocaleDateString()}</div>
          <div class="summary">
            <div class="card"><div class="label">Total Orders</div><div class="value">${items.length}</div></div>
            <div class="card"><div class="label">Total Amount</div><div class="value">${money(totalAmount)}</div></div>
            <div class="card"><div class="label">Total Advance</div><div class="value">${money(totalAdvance)}</div></div>
            <div class="card"><div class="label">Total Balance</div><div class="value">${money(totalBalance)}</div></div>
          </div>
          <table>
            <thead>
              <tr><th>Design Code</th><th>Name</th><th>Amount</th><th>Advance</th><th>Balance</th><th>Date</th><th>Status</th></tr>
            </thead>
            <tbody>${printableRows(items)}</tbody>
          </table>
          <script>
            window.addEventListener("load", () => {
              window.print();
            });
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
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
      if (!response.ok) throw new Error(payload.error || "Unable to load ledger.");
      orders = Array.isArray(payload.orders) ? payload.orders : [];
      saveCachedOrders();
      render();
    } catch (error) {
      if (!orders.length) {
        clientList.innerHTML = `<p class="px-4 py-6 text-center text-on-surface-variant font-label-md">${error.message}</p>`;
        tableBody.innerHTML = `<tr><td colspan="7" class="px-6 py-8 text-center text-on-surface-variant font-body-md">${error.message}</td></tr>`;
      }
    }
  }

  clientList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-ledger-client]");
    if (!button) return;
    selectedCustomer = button.dataset.ledgerClient;
    render();
  });
  search?.addEventListener("input", renderClients);
  exportPdf?.addEventListener("click", exportLedgerPdf);
  exportExcel?.addEventListener("click", downloadExcelCsv);
  loadOrders();
})();
