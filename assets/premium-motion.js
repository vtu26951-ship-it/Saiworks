(function () {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const isDashboard = location.pathname.includes("stitch_order_dashboard");
  let refreshQueued = false;

  function qs(selector, scope = document) {
    return Array.from(scope.querySelectorAll(selector));
  }

  function setDelay(elements, step = 70) {
    elements.forEach((element, index) => {
      element.style.setProperty("--motion-delay", `${Math.min(index * step, 700)}ms`);
    });
  }

  function enhanceShell() {
    const topbar = document.querySelector("header, nav.fixed.top-0");
    if (topbar) {
      topbar.classList.add("premium-topbar");
    }

    const brand = document.querySelector("header h1, header span.font-headline-md, nav.fixed span.font-headline-md, .brand");
    if (brand) {
      brand.classList.add("premium-logo-reveal");
    }

    const sidebar = document.querySelector("aside");
    if (sidebar) {
      sidebar.classList.add("premium-sidebar");
      const nav = sidebar.querySelector("nav");
      if (nav) {
        nav.classList.add("premium-nav");
        const indicator = document.createElement("span");
        indicator.className = "premium-nav-indicator";
        nav.prepend(indicator);
        const links = qs("a", nav);
        setDelay(links, 55);
        links.forEach((link) => link.classList.add("premium-reveal"));

        const moveIndicator = (target) => {
          const navBox = nav.getBoundingClientRect();
          const box = target.getBoundingClientRect();
          indicator.style.height = `${Math.max(34, box.height - 8)}px`;
          indicator.style.setProperty("--indicator-y", `${box.top - navBox.top + 4}px`);
          indicator.style.opacity = "1";
        };

        const active =
          links.find((link) => link.className.includes("bg-secondary-container")) ||
          links.find((link) => link.href && location.href.includes(link.getAttribute("href") || ""));
        if (active) {
          requestAnimationFrame(() => moveIndicator(active));
        }
        links.forEach((link) => {
          link.addEventListener("mouseenter", () => moveIndicator(link));
          link.addEventListener("focus", () => moveIndicator(link));
          link.addEventListener("mouseleave", () => {
            if (active) moveIndicator(active);
          });
        });
      }
    }
  }

  function enhanceReveals() {
    const revealSelectors = [
      "main > header",
      "main section",
      ".grid > div",
      ".screen-card",
      ".level-1-card",
      ".ambient-shadow",
      ".card-shadow",
      "table",
      ".bg-white",
      ".rounded-xl",
      ".rounded-\\[16px\\]",
    ];
    const reveals = qs(revealSelectors.join(",")).filter((element) => {
      return !element.closest("aside") && !element.classList.contains("premium-reveal");
    });
    setDelay(reveals, 45);
    reveals.forEach((element) => element.classList.add("premium-reveal"));

    qs("tbody tr, .custom-scrollbar button").forEach((element, index) => {
      element.classList.add("premium-row");
      element.style.setProperty("--motion-delay", `${Math.min(index * 45, 500)}ms`);
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -5% 0px" },
    );

    qs(".premium-reveal, .premium-row").forEach((element) => observer.observe(element));
  }

  function enhanceCards() {
    const cards = qs(
      ".screen-card, .card-shadow, .level-1-card, .ambient-shadow, .rounded-xl.border, .bg-surface-container-lowest, .bg-white.rounded-\\[16px\\]",
    );
    cards.forEach((card) => {
      if (card.closest("aside") || card.dataset.motionCard === "true") return;
      card.dataset.motionCard = "true";
      card.classList.add("premium-card");
      card.addEventListener("pointermove", (event) => {
        if (prefersReducedMotion) return;
        const box = card.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width - 0.5;
        const y = (event.clientY - box.top) / box.height - 0.5;
        card.style.setProperty("--tilt-x", `${(-y * 5.5).toFixed(2)}deg`);
        card.style.setProperty("--tilt-y", `${(x * 6.5).toFixed(2)}deg`);
      });
      card.addEventListener("pointerleave", () => {
        card.style.setProperty("--tilt-x", "0deg");
        card.style.setProperty("--tilt-y", "0deg");
      });
    });
  }

  function enhanceButtons() {
    const targets = qs("button, a[href]").filter((element) => !element.closest("aside nav"));
    targets.forEach((element) => {
      element.classList.add("premium-liquid");
      element.addEventListener("click", (event) => {
        const box = element.getBoundingClientRect();
        const ripple = document.createElement("span");
        ripple.className = "premium-ripple";
        ripple.style.left = `${event.clientX - box.left}px`;
        ripple.style.top = `${event.clientY - box.top}px`;
        element.appendChild(ripple);
        setTimeout(() => ripple.remove(), 720);
      });

      element.addEventListener("pointermove", (event) => {
        if (prefersReducedMotion || window.innerWidth < 768) return;
        const box = element.getBoundingClientRect();
        const distanceX = event.clientX - (box.left + box.width / 2);
        const distanceY = event.clientY - (box.top + box.height / 2);
        element.style.transform = `translate3d(${distanceX * 0.08}px, ${distanceY * 0.08}px, 0)`;
      });
      element.addEventListener("pointerleave", () => {
        element.style.transform = "";
      });
    });
  }

  function animateCounters() {
    const numberPattern = /^([+$-]?)(\d+(?:,\d{3})*|\d+)(%?)$/;
    const candidates = qs("p, strong, span").filter((element) => {
      const text = element.textContent.trim();
      return numberPattern.test(text) && !element.closest("script, style") && !element.matches("[data-live-count], [data-stat-today-deliveries], [data-stat-total-orders], [data-stat-active-blouses], [data-stat-monthly-growth]");
    });

    const animate = (element) => {
      const text = element.textContent.trim();
      const match = text.match(numberPattern);
      if (!match || element.dataset.counted === "true") return;
      element.dataset.counted = "true";
      element.classList.add("premium-counter");
      const prefix = match[1] || "";
      const suffix = match[3] || "";
      const end = Number(match[2].replace(/,/g, ""));
      const start = performance.now();
      const duration = 1100 + Math.min(end * 6, 700);

      function tick(now) {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(end * eased);
        element.textContent = `${prefix}${current.toLocaleString()}${suffix}`;
        if (progress < 1) requestAnimationFrame(tick);
      }

      requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            animate(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 },
    );

    candidates.forEach((element) => observer.observe(element));
  }

  function enhanceProgressAndImages() {
    qs("img").forEach((img) => {
      const wrapper = img.parentElement;
      if (wrapper && !wrapper.classList.contains("premium-image-zoom")) {
        wrapper.classList.add("premium-image-zoom");
      }
    });

    qs('[class*="bg-secondary"], [class*="bg-primary-container"]').forEach((element) => {
      const box = element.getBoundingClientRect();
      const looksLikeProgress = box.height <= 6 && box.width > 80;
      if (looksLikeProgress) {
        element.classList.add("premium-progress-animate");
      }
    });

    qs("span, p").forEach((element) => {
      if (/overdue|today|complete|growth/i.test(element.textContent || "")) {
        element.classList.add("premium-pulse");
      }
    });
  }

  function addParticles() {
    if (prefersReducedMotion) return;
    const count = window.innerWidth < 720 ? 7 : 14;
    for (let index = 0; index < count; index += 1) {
      const particle = document.createElement("span");
      particle.className = "stitch-particle";
      particle.style.setProperty("--size", `${Math.round(24 + Math.random() * 70)}px`);
      particle.style.setProperty("--x", `${Math.round(Math.random() * 100)}vw`);
      particle.style.setProperty("--y", `${Math.round(Math.random() * 100)}vh`);
      particle.style.setProperty("--drift-x", `${Math.round((Math.random() - 0.5) * 90)}px`);
      particle.style.setProperty("--drift-y", `${Math.round((Math.random() - 0.5) * 90)}px`);
      particle.style.setProperty("--duration", `${12 + Math.random() * 10}s`);
      particle.style.setProperty("--delay", `${Math.random() * -12}s`);
      document.body.appendChild(particle);
    }
  }

  function addParallax() {
    if (prefersReducedMotion) return;
    let latestY = window.scrollY;
    let ticking = false;
    const parallaxItems = qs(".premium-card, main > header").slice(0, 18);

    function update() {
      latestY = window.scrollY;
      root.style.setProperty("--scroll-y", latestY);
      parallaxItems.forEach((element, index) => {
        const depth = (index % 4) * 0.008;
        element.style.setProperty("--parallax-y", `${latestY * depth}px`);
      });
      ticking = false;
    }

    window.addEventListener(
      "scroll",
      () => {
        if (!ticking) {
          requestAnimationFrame(update);
          ticking = true;
        }
      },
      { passive: true },
    );
  }

  function celebration() {
    const check = document.createElement("div");
    check.className = "premium-checkmark";
    check.innerHTML =
      '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M13 25.5 21 33l15-18" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    document.body.appendChild(check);
    setTimeout(() => check.remove(), 1400);

    const colors = ["#103713", "#628b35", "#bfee8b", "#e2dbd0", "#fffdf5"];
    for (let index = 0; index < 34; index += 1) {
      const piece = document.createElement("span");
      piece.className = "stitch-confetti";
      piece.style.setProperty("--piece-color", colors[index % colors.length]);
      piece.style.setProperty("--tx", `${Math.round((Math.random() - 0.5) * 420)}px`);
      piece.style.setProperty("--ty", `${Math.round(-80 - Math.random() * 260)}px`);
      piece.style.setProperty("--rot", `${Math.round((Math.random() - 0.5) * 720)}deg`);
      document.body.appendChild(piece);
      setTimeout(() => piece.remove(), 1300);
    }
  }

  function wireCelebration() {
    qs("button, a").forEach((element) => {
      if (/complete|deliver|done|finish/i.test(element.textContent || "")) {
        element.addEventListener("click", (event) => {
          celebration();
        });
      }
    });

    if (isDashboard) {
      window.setTimeout(celebration, 1200);
    }
  }

  function init() {
    enhanceShell();
    enhanceReveals();
    enhanceCards();
    enhanceButtons();
    animateCounters();
    enhanceProgressAndImages();
    addParticles();
    addParallax();
    wireCelebration();
    watchDynamicContent();
    document.body.classList.add("premium-motion-ready");
  }

  function refreshDynamicEnhancements() {
    if (refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(() => {
      refreshQueued = false;
      enhanceCards();
      enhanceProgressAndImages();
    });
  }

  function watchDynamicContent() {
    const main = document.querySelector("main");
    if (!main) return;
    const observer = new MutationObserver((mutations) => {
      if (mutations.some((mutation) => mutation.addedNodes.length)) {
        refreshDynamicEnhancements();
      }
    });
    observer.observe(main, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
