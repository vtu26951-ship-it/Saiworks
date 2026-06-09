(function () {
  const params = new URLSearchParams(location.search);
  const orderId = params.get("order");
  if (!orderId) return;

  const token = localStorage.getItem("stitch.token") || "";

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
    if (!value) return "-";
    const [year, month, day] = dateOnly(value).split("-");
    if (!year || !month || !day) return "-";
    return new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  }

  function setTextByLabel(label, value) {
    const labels = Array.from(document.querySelectorAll("p, span")).filter((node) => node.textContent.trim() === label);
    const labelNode = labels[0];
    const valueNode = labelNode?.parentElement?.querySelector("p.font-body-md, span.font-body-md, span.font-headline-md");
    if (valueNode) valueNode.textContent = value;
  }

  async function load() {
    try {
      const response = await fetch(`/api/orders/${orderId}`, { headers: { Authorization: `Bearer ${token}` } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load order.");
      const order = payload.order;
      const blouseType = order.blouseType === "Normal" ? "Normal Blouse" : "Work Blouse";
      const designCode = order.designCode || "No design code";

      document.querySelector("main h1").textContent = order.customerName;
      const blouseSummary = document.querySelector("[data-blouse-summary]");
      if (blouseSummary) blouseSummary.textContent = order.blouseType === "Normal" ? blouseType : `${blouseType} / ${designCode}`;
      setTextByLabel("Mobile Number", order.phoneNumber || "Not captured");
      setTextByLabel("Blouse Type", blouseType);
      setTextByLabel("Order Date", dateText(order.orderDate));
      setTextByLabel("Delivery Due", dateText(order.deliveryDate));
      setTextByLabel("Base Rate", money(order.rate));
      setTextByLabel("Stitching Cost", money(order.stitchingCost));
      setTextByLabel("Total Amount", money(orderAmount(order)));
      setTextByLabel("Advance Paid", `-${money(order.advancePayment)}`);
      setTextByLabel("Balance Amount", money(order.balancePayment));

      const note = Array.from(document.querySelectorAll("h4")).find((node) => node.textContent.trim() === "Tailor Notes");
      const noteText = note?.closest("div")?.parentElement?.querySelector("p.font-body-md");
      if (noteText) {
        noteText.textContent =
          order.blouseType === "Normal"
            ? "Normal blouse order. No Design Info image is required."
            : `Design image loaded from Design Info using code ${designCode}.`;
      }

      const designTitle = document.querySelector("main h2.font-headline-md");
      if (designTitle) designTitle.textContent = order.blouseType === "Normal" ? "Normal Blouse" : designCode;

      const status = Array.from(document.querySelectorAll("p")).find((node) => node.textContent.trim() === "Status");
      const statusBadge = status?.parentElement?.querySelector("span");
      if (statusBadge) statusBadge.textContent = order.status;

      const preview = document.querySelector(".aspect-\\[16\\/10\\] img, main img[data-alt]");
      if (preview) {
        const frame = preview.closest(".aspect-\\[16\\/10\\]");
        if (order.blouseType === "Normal") {
          preview.remove();
          if (frame) {
            frame.innerHTML = `
              <div class="w-full h-full flex flex-col items-center justify-center gap-3 text-center p-8 text-on-surface-variant">
                <span class="material-symbols-outlined text-[48px] text-primary/70">checkroom</span>
                <p class="font-headline-md text-headline-md text-primary">Normal Blouse</p>
                <p class="font-label-md text-label-md">No design image required for this order.</p>
              </div>
            `;
          }
        } else {
          preview.src = order.designImage;
          preview.alt = `${designCode} design blouse`;
        }
      }
    } catch (error) {
      const main = document.querySelector("main");
      if (main) {
        main.insertAdjacentHTML(
          "afterbegin",
          `<div class="mb-6 rounded-lg border border-error-container bg-error-container px-4 py-3 text-on-error-container font-label-md">${error.message}</div>`,
        );
      }
    }
  }

  load();
})();
