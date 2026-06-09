(function () {
  const table = document.querySelector("[data-expense-table]");
  const form = document.querySelector("[data-expense-form]");
  if (!table || !form) return;

  const token = () => localStorage.getItem("stitch.token") || "";
  const cacheKey = "stitch.expenses.cache";
  const search = document.querySelector("[data-expense-search]");
  const categoryFilter = document.querySelector("[data-expense-category-filter]");
  const errorEl = document.querySelector("[data-expense-error]");
  let expenses = [];

  function money(value) {
    return Number(value || 0).toLocaleString(undefined, { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  }

  function dateOnly(value) {
    const match = String(value || "").match(/^\d{4}-\d{2}-\d{2}/);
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

  function sameMonth(value) {
    const [year, month] = dateOnly(value).split("-");
    const now = new Date();
    return Number(year) === now.getFullYear() && Number(month) - 1 === now.getMonth();
  }

  function filteredExpenses() {
    const q = (search?.value || "").trim().toLowerCase();
    const category = categoryFilter?.value || "";
    return expenses.filter((expense) => {
      const haystack = `${expense.expenseName} ${expense.blouseType || ""} ${expense.category}`.toLowerCase();
      return (!q || haystack.includes(q)) && (!category || expense.category === category);
    });
  }

  function categoryClass(category) {
    if (category === "Design") return "bg-secondary-container text-on-secondary-container";
    if (category === "Threads") return "bg-primary-container/10 text-primary";
    if (category === "Services charge") return "bg-surface-container-high text-on-surface-variant";
    return "bg-surface-container text-secondary";
  }

  function iconFor(category) {
    if (category === "Design") return "design_services";
    if (category === "Threads") return "gesture";
    if (category === "Paper") return "description";
    if (category === "Spare parts") return "construction";
    if (category === "Services charge") return "handyman";
    return "receipt_long";
  }

  function renderStats() {
    const costs = expenses.map((expense) => Number(expense.cost || 0));
    const total = costs.reduce((sum, value) => sum + value, 0);
    const monthItems = expenses.filter((expense) => sameMonth(expense.expenseDate));
    const monthTotal = monthItems.reduce((sum, expense) => sum + Number(expense.cost || 0), 0);
    const highest = costs.length ? Math.max(...costs) : 0;
    const lowest = costs.length ? Math.min(...costs) : 0;
    const average = costs.length ? total / costs.length : 0;
    const byCategory = new Map();
    expenses.forEach((expense) => byCategory.set(expense.category, (byCategory.get(expense.category) || 0) + Number(expense.cost || 0)));
    const topCategory = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "-";

    setText("[data-expense-total]", money(total));
    setText("[data-expense-record-count]", `${expenses.length} verified record${expenses.length === 1 ? "" : "s"}`);
    setText("[data-expense-month]", money(monthTotal));
    setText("[data-expense-month-count]", `${monthItems.length} transaction${monthItems.length === 1 ? "" : "s"} this month`);
    setText("[data-expense-highest]", money(highest));
    setText("[data-expense-lowest]", money(lowest));
    setText("[data-expense-average]", money(average));
    setText("[data-expense-top-category]", topCategory);
    renderTrend();
    renderCategories(byCategory, total);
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

  function renderTrend() {
    const months = lastSixMonths();
    const values = months.map((month) => ({
      ...month,
      value: expenses.filter((expense) => dateOnly(expense.expenseDate).startsWith(month.key)).reduce((sum, expense) => sum + Number(expense.cost || 0), 0),
    }));
    const max = Math.max(...values.map((item) => item.value), 1);
    const trend = document.querySelector("[data-expense-trend]");
    const labels = document.querySelector("[data-expense-trend-labels]");
    if (trend) {
      trend.innerHTML = values
        .map((item) => `<div title="${money(item.value)}" class="flex-1 bg-secondary rounded-t-lg relative group" style="height:${Math.max(8, Math.round((item.value / max) * 100))}%"></div>`)
        .join("");
    }
    if (labels) labels.innerHTML = values.map((item) => `<span>${item.label}</span>`).join("");
  }

  function renderCategories(byCategory, total) {
    const target = document.querySelector("[data-expense-categories]");
    if (!target) return;
    const rows = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
    target.innerHTML = rows.length
      ? rows.map(([category, amount]) => `<div class="flex items-center justify-between rounded-xl border border-outline-variant p-4"><span class="font-label-md text-primary">${category}</span><span class="font-label-md text-secondary">${Math.round((amount / Math.max(total, 1)) * 100)}% / ${money(amount)}</span></div>`).join("")
      : `<p class="text-on-surface-variant">No category data yet.</p>`;
  }

  function renderTable() {
    const visible = filteredExpenses();
    table.innerHTML = visible.length
      ? visible
          .map((expense) => `
            <tr class="hover:bg-surface-container-lowest transition-colors group">
              <td class="px-6 py-4">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded bg-secondary/10 flex items-center justify-center text-secondary"><span class="material-symbols-outlined">${iconFor(expense.category)}</span></div>
                  <div><p class="font-label-md font-semibold text-primary">${expense.expenseName}</p><p class="text-[12px] text-on-surface-variant">${expense.blouseType || "Work Blouse"}</p></div>
                </div>
              </td>
              <td class="px-6 py-4"><span class="px-3 py-1 rounded-full text-[12px] font-bold ${categoryClass(expense.category)}">${expense.category}</span></td>
              <td class="px-6 py-4 text-on-surface-variant font-label-md">${dateText(expense.expenseDate)}</td>
              <td class="px-6 py-4 font-headline-md text-primary">${money(expense.cost)}</td>
              <td class="px-6 py-4 text-right">
                <div class="flex justify-end gap-2">
                  <button data-edit-expense="${expense.id}" class="p-2 text-on-surface-variant hover:text-primary"><span class="material-symbols-outlined text-[20px]">edit</span></button>
                  <button data-delete-expense="${expense.id}" class="p-2 text-on-surface-variant hover:text-error"><span class="material-symbols-outlined text-[20px]">delete</span></button>
                </div>
              </td>
            </tr>
          `)
          .join("")
      : `<tr><td colspan="5" class="px-6 py-8 text-center text-on-surface-variant">No expenses found.</td></tr>`;
    setText("[data-expense-range]", `${visible.length} entr${visible.length === 1 ? "y" : "ies"}`);
  }

  function render() {
    renderStats();
    renderTable();
  }

  function saveCache() {
    localStorage.setItem(cacheKey, JSON.stringify(expenses));
  }

  function loadCache() {
    try {
      expenses = JSON.parse(localStorage.getItem(cacheKey) || "[]");
      if (!Array.isArray(expenses)) expenses = [];
      if (expenses.length) render();
    } catch {
      expenses = [];
    }
  }

  async function loadExpenses() {
    loadCache();
    try {
      const response = await fetch("/api/expenses", { headers: { Authorization: `Bearer ${token()}` } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load expenses.");
      expenses = payload.expenses || [];
      saveCache();
      render();
    } catch (error) {
      if (!expenses.length) table.innerHTML = `<tr><td colspan="5" class="px-6 py-8 text-center text-on-surface-variant">${error.message}</td></tr>`;
    }
  }

  function resetForm() {
    form.reset();
    form.elements.id.value = "";
    document.querySelector("[data-expense-form-title]").textContent = "Add New Expense";
    if (errorEl) errorEl.textContent = "";
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (errorEl) errorEl.textContent = "";
    const id = form.elements.id.value;
    const payload = {
      expenseName: form.elements.expenseName.value,
      blouseType: form.elements.blouseType.value,
      cost: form.elements.cost.value,
      expenseDate: form.elements.expenseDate.value,
      category: form.elements.category.value,
    };
    try {
      const response = await fetch(id ? `/api/expenses/${id}` : "/api/expenses", {
        method: id ? "PUT" : "POST",
        headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save expense.");
      expenses = id ? expenses.map((expense) => (String(expense.id) === String(id) ? result.expense : expense)) : [result.expense, ...expenses];
      saveCache();
      resetForm();
      render();
    } catch (error) {
      if (errorEl) errorEl.textContent = error.message;
    }
  });

  table.addEventListener("click", async (event) => {
    const edit = event.target.closest("[data-edit-expense]");
    const remove = event.target.closest("[data-delete-expense]");
    if (edit) {
      const expense = expenses.find((item) => String(item.id) === String(edit.dataset.editExpense));
      if (!expense) return;
      form.elements.id.value = expense.id;
      form.elements.expenseName.value = expense.expenseName;
      form.elements.blouseType.value = expense.blouseType || "Work Blouse";
      form.elements.cost.value = expense.cost;
      form.elements.expenseDate.value = dateOnly(expense.expenseDate);
      form.elements.category.value = expense.category;
      document.querySelector("[data-expense-form-title]").textContent = "Edit Expense";
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (remove) {
      const id = remove.dataset.deleteExpense;
      try {
        const response = await fetch(`/api/expenses/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token()}` } });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Unable to delete expense.");
        expenses = expenses.filter((expense) => String(expense.id) !== String(id));
        saveCache();
        render();
      } catch (error) {
        if (errorEl) errorEl.textContent = error.message;
      }
    }
  });

  function exportCsv() {
    const rows = [["Expense Name", "Blouse Type", "Category", "Date", "Cost"], ...filteredExpenses().map((expense) => [expense.expenseName, expense.blouseType || "Work Blouse", expense.category, dateOnly(expense.expenseDate), expense.cost])];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "stitch-expenses.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  document.querySelector("[data-expense-clear]")?.addEventListener("click", resetForm);
  document.querySelector("[data-expense-export]")?.addEventListener("click", exportCsv);
  search?.addEventListener("input", renderTable);
  categoryFilter?.addEventListener("change", renderTable);
  loadExpenses();
})();
