(function () {
  let user = null;
  try {
    user = JSON.parse(localStorage.getItem("stitch.user") || "null");
  } catch {
    user = null;
  }
  const isAdmin = user?.role === "admin";
  const protectedPages = [
    "stitch_order_dashboard",
    "stitch_working_count",
    "stitch_business_ledger",
    "stitch_expenses",
    "stitch_history_analytics",
    "stitch_customer_details",
  ];

  function prefix() {
    return location.pathname.includes("/stitch_") ? "../" : "";
  }

  function go(path) {
    window.location.href = `${prefix()}${path}`;
  }

  function isProtectedPage() {
    return protectedPages.some((page) => location.pathname.includes(page));
  }

  function hideAdminOnlyNavigation() {
    if (isAdmin) return;
    const adminLabels = ["dashboard", "current working count", "ledger", "expenses", "total history"];
    document.querySelectorAll("[data-admin-only]").forEach((element) => {
      const href = element.getAttribute("href") || "";
      if (href.includes("stitch_design_catalog")) return;
      element.style.display = "none";
    });
    document.querySelectorAll("a, button").forEach((element) => {
      const text = (element.textContent || "").trim().replace(/\s+/g, " ").toLowerCase();
      const href = element.getAttribute("href") || "";
      const isAdminLabel = adminLabels.includes(text);
      const isAdminHref = protectedPages.some((page) => href.includes(page));
      if (isAdminLabel || isAdminHref) {
        element.style.display = "none";
      }
    });
    document.querySelectorAll("aside a, nav.md\\:hidden a").forEach((element) => {
      const text = (element.textContent || "").trim().replace(/\s+/g, " ").toLowerCase();
      if (text !== "design info" && text !== "real design info") {
        element.style.display = "none";
      }
    });
  }

  function guardProtectedPages() {
    if (location.pathname.includes("stitch_design/")) {
      window.location.replace(`${prefix()}stitch_design_catalog/code.html`);
      return;
    }
    if (!isAdmin && isProtectedPage()) {
      window.location.replace(`${prefix()}stitch_design_catalog/code.html`);
    }
  }

  function removeDesignPageLinks() {
    document.querySelectorAll('a[href$="stitch_design/code.html"], a[href="../stitch_design/code.html"], a[href="stitch_design/code.html"]').forEach((element) => {
      element.remove();
    });
  }

  function hidePageHeaderAuthLinks() {
    document.querySelectorAll("header a, header button, nav.fixed.top-0 a, nav.fixed.top-0 button, .topbar a, .topbar button").forEach((element) => {
      if (element.closest("[data-fixed-auth-bar]")) return;
      const text = (element.textContent || "").trim().toLowerCase();
      if (["login", "sign up", "logout"].includes(text)) {
        element.style.display = "none";
      }
    });
    document.querySelectorAll(".stitch-auth-links").forEach((element) => element.remove());
  }

  function ensureFixedAuthBar() {
    if (document.querySelector("[data-fixed-auth-bar]")) return;
    if (location.pathname.endsWith("/login.html") || location.pathname.endsWith("/signup.html")) return;

    const bar = document.createElement("div");
    bar.dataset.fixedAuthBar = "true";
    bar.className = "stitch-fixed-auth-bar";
    bar.style.position = "fixed";
    bar.style.top = "18px";
    bar.style.right = "24px";
    bar.style.zIndex = "10001";
    bar.style.display = "flex";
    bar.style.alignItems = "center";
    bar.style.gap = "10px";

    if (user) {
      const account = document.createElement("span");
      account.textContent = `${user.name || "Account"} (${user.role})`;
      account.style.padding = "9px 12px";
      account.style.border = "1px solid #c2c9bd";
      account.style.borderRadius = "999px";
      account.style.background = "rgba(255, 255, 255, 0.9)";
      account.style.color = "#103713";
      account.style.fontSize = "13px";
      account.style.fontWeight = "800";

      const logout = document.createElement("button");
      logout.type = "button";
      logout.textContent = "Logout";
      logout.style.border = "0";
      logout.style.borderRadius = "999px";
      logout.style.background = "#628B35";
      logout.style.color = "#fffdf5";
      logout.style.fontSize = "13px";
      logout.style.fontWeight = "800";
      logout.style.padding = "10px 14px";
      logout.addEventListener("click", () => {
        localStorage.removeItem("stitch.token");
        localStorage.removeItem("stitch.user");
        window.location.reload();
      });

      bar.append(account, logout);
    } else {
      const login = document.createElement("a");
      login.href = `${prefix()}login.html`;
      login.textContent = "Login";
      login.style.padding = "10px 14px";
      login.style.border = "1px solid #c2c9bd";
      login.style.borderRadius = "999px";
      login.style.background = "rgba(255, 255, 255, 0.92)";
      login.style.color = "#103713";
      login.style.fontSize = "13px";
      login.style.fontWeight = "800";
      login.style.textDecoration = "none";

      const signup = document.createElement("a");
      signup.href = `${prefix()}signup.html`;
      signup.textContent = "Sign Up";
      signup.style.padding = "10px 15px";
      signup.style.borderRadius = "999px";
      signup.style.background = "#628B35";
      signup.style.color = "#fffdf5";
      signup.style.fontSize = "13px";
      signup.style.fontWeight = "800";
      signup.style.textDecoration = "none";

      bar.append(login, signup);
    }

    document.body.appendChild(bar);
  }

  function ensureMobileNavigation() {
    const sidebar = document.querySelector("aside");
    if (!sidebar || document.querySelector("[data-mobile-nav-toggle]")) return;

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.dataset.mobileNavToggle = "true";
    toggle.className = "stitch-mobile-nav-toggle";
    toggle.setAttribute("aria-label", "Open navigation");
    toggle.setAttribute("aria-expanded", "false");
    toggle.innerHTML = `<span class="material-symbols-outlined">menu</span>`;

    const backdrop = document.createElement("button");
    backdrop.type = "button";
    backdrop.dataset.mobileNavBackdrop = "true";
    backdrop.className = "stitch-mobile-nav-backdrop";
    backdrop.setAttribute("aria-label", "Close navigation");

    function setOpen(open) {
      document.body.classList.toggle("mobile-nav-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
      toggle.innerHTML = `<span class="material-symbols-outlined">${open ? "close" : "menu"}</span>`;
    }

    toggle.addEventListener("click", () => setOpen(!document.body.classList.contains("mobile-nav-open")));
    backdrop.addEventListener("click", () => setOpen(false));
    sidebar.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setOpen(false)));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") setOpen(false);
    });

    document.body.append(toggle, backdrop);
  }

  hidePageHeaderAuthLinks();
  ensureFixedAuthBar();
  ensureMobileNavigation();
  removeDesignPageLinks();
  hideAdminOnlyNavigation();
  guardProtectedPages();

  document.querySelectorAll("button, a").forEach((element) => {
    const text = (element.textContent || "").trim().toLowerCase();
    if (text === "login") {
      element.addEventListener("click", (event) => {
        event.preventDefault();
        go("login.html");
      });
    }
    if (text === "sign up") {
      element.addEventListener("click", (event) => {
        event.preventDefault();
        go("signup.html");
      });
    }
  });

  if (!user) return;

  document.querySelectorAll("button, a").forEach((element) => {
    const text = (element.textContent || "").trim().toLowerCase();
    if (text === "login") {
      element.textContent = user.name || "Account";
      element.title = `${user.email} (${user.role})`;
    }
    if (text === "sign up") {
      element.textContent = "Logout";
      element.addEventListener("click", (event) => {
        event.preventDefault();
        localStorage.removeItem("stitch.token");
        localStorage.removeItem("stitch.user");
        window.location.reload();
      });
    }
  });
})();
