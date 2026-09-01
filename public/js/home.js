(function () {
  const {
    createEmptyState,
    destroyRequestCarousels,
    escapeHtml,
    initAutocomplete,
    initRequestCarousels,
    renderMarketCard,
    renderOfferCarousel,
    renderRequestCarousel,
    requestJson,
    syncNavigation,
  } = window.appShared;
  const fallbackPopularSearches = [
    "Klasický pánský střih",
    "Střih + mytí vlasů ( pokud je u klienta možnost)",
    "Střih + styling",
    "Úprava vousů",
    "Holení břitvou",
    "Kompletní balíček (vlasy + vousy)",
    "Kontury / line-up (rychlá úprava detailů)",
    "Dětský střih",
    "Domácí VIP servis (delší čas + full péče)",
    "Barvení vlasů / vousů",
    "Odstranění chloupků voskem (nos, uši)",
    "Masáž hlavy",
    "Styling na event (svatba, focení, večer)",
    "Expresní střih (rychlovka do X minut)",
  ];
  const registerPopupStorageKey = "marketplace.registerPopupDismissed";
  let currentUser = null;
  let observeHomeMotionElements = null;

  function revealHomeTopbar() {
    document.body.classList.add("home-topbar-ready");
    document.body.classList.remove("intro-topbar-hidden");
    window.dispatchEvent(new Event("topbar-visibility-sync"));
  }

  function initHomeMotion() {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (prefersReduced) {
      return () => {};
    }

    document.body.classList.add("home-motion-ready");

    const observedElements = new Set();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) {
            return;
          }

          entry.target.classList.add("is-motion-visible");
          observer.unobserve(entry.target);
        });
      },
      {
        rootMargin: "0px 0px -8% 0px",
        threshold: 0.14,
      },
    );

    function observe(root = document) {
      root
        .querySelectorAll(
          ".home-hero-card, .search-panel, .hero-metrics > div, .hero-visual, .hero-visual-glass, .role-card, .home-results, .market-item, .request-carousel",
        )
        .forEach((element, index) => {
          if (observedElements.has(element)) {
            return;
          }

          observedElements.add(element);
          element.classList.add("home-motion-item");
          element.style.setProperty(
            "--motion-order",
            String(Math.min(index, 8)),
          );
          observer.observe(element);
        });
    }

    const canTrackPointer = window.matchMedia(
      "(hover: hover) and (pointer: fine)",
    ).matches;
    if (canTrackPointer) {
      window.addEventListener(
        "pointermove",
        (event) => {
          const x = event.clientX / window.innerWidth - 0.5;
          const y = event.clientY / window.innerHeight - 0.5;

          document.body.style.setProperty(
            "--home-card-x",
            `${(x * 10).toFixed(2)}px`,
          );
          document.body.style.setProperty(
            "--home-card-y",
            `${(y * 8).toFixed(2)}px`,
          );
          document.body.style.setProperty(
            "--home-image-x",
            `${(x * -14).toFixed(2)}px`,
          );
          document.body.style.setProperty(
            "--home-image-y",
            `${(y * -10).toFixed(2)}px`,
          );
          document.body.style.setProperty(
            "--home-tilt-x",
            `${(y * -3).toFixed(2)}deg`,
          );
          document.body.style.setProperty(
            "--home-tilt-y",
            `${(x * 3).toFixed(2)}deg`,
          );
        },
        { passive: true },
      );
    }

    let scrollTicking = false;
    function updateScrollMotion() {
      if (scrollTicking) {
        return;
      }

      scrollTicking = true;
      window.requestAnimationFrame(() => {
        const distance = Math.min(window.scrollY, 760);
        document.body.style.setProperty(
          "--home-scroll-lift",
          `${(distance * -0.05).toFixed(2)}px`,
        );
        document.body.style.setProperty(
          "--home-scroll-drift",
          `${(distance * 0.035).toFixed(2)}px`,
        );
        scrollTicking = false;
      });
    }

    window.addEventListener("scroll", updateScrollMotion, { passive: true });
    updateScrollMotion();
    observe(document);

    return observe;
  }

  /* ── Scissors cut intro — COMMENTED OUT (kept for reference) ───────
  function initScissorsIntro(onDone) {
    var el = document.getElementById('scissors-cut');
    if (!el) { if (onDone) onDone(); return; }
    function finish() { el.style.display = 'none'; if (onDone) onDone(); }
    setTimeout(function () { el.classList.add('sc-go'); }, 180);
    setTimeout(function () { el.classList.add('sc-cut'); }, 1480);
    setTimeout(finish, 2480);
  }
  ─────────────────────────────────────────────────────────────────── */

  /* ── Diagonal scissors cut intro ──────────────────────────────── */
  function initScissorsCutIntro(onDone) {
    var el = document.getElementById("sc-cut-intro");
    if (!el) {
      revealHomeTopbar();
      if (onDone) onDone();
      return;
    }

    el.style.display = "block";
    document.body.classList.add("intro-topbar-hidden");
    document.body.classList.add("in-sc-intro");

    var done = false;
    function finish() {
      if (done) return;
      done = true;
      document.body.classList.remove("in-sc-intro");
      el.style.display = "none";
      if (onDone) onDone();
    }

    var guard = setTimeout(finish, 10000);

    /* scissors finish crossing at ~1400ms → trigger cut */
    setTimeout(function () {
      el.classList.add("sc-cut");
      /* panels animate 0.82s → slides start immediately after */
      setTimeout(function () {
        clearTimeout(guard);
        finish();
      }, 900);
    }, 1400);

    /* skip button */
    var skipBtn = document.getElementById("vi-skip");
    if (skipBtn) {
      skipBtn.addEventListener("click", function () {
        clearTimeout(guard);
        finish();
      });
    }
  }

  /* ── Scroll stage: oryzo-style auto-playing intro ──────────────── */
  function initScrollStage() {
    var scene = document.getElementById("stage-scene");
    if (!scene) {
      revealHomeTopbar();
      return;
    }

    var slides = Array.from(scene.querySelectorAll(".stage-slide"));
    var fill = document.getElementById("stage-progress-fill");
    var DURATION = 8000; /* ms — stage plays after scissors finish    */
    var startTs = null;
    var dismissed = false;

    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      sessionStorage.setItem("stageShown", "1");
      scene.style.transition = "opacity 0.65s ease";
      scene.style.opacity = "0";
      document.body.classList.remove("in-stage");
      setTimeout(function () {
        scene.style.display = "none";
        revealHomeTopbar();
      }, 680);
    }

    var skipBtn = document.getElementById("stage-skip-btn");
    if (skipBtn) skipBtn.addEventListener("click", dismiss);

    /* Also dismiss on any click outside an interactive element */
    scene.addEventListener("click", function (e) {
      if (!e.target.closest("a, button")) dismiss();
    });

    function slideOp(from, to, p) {
      if (p <= from || p >= to) return 0;
      var range = to - from;
      var fz = range * 0.28;
      var np = (p - from) / range;
      var fin = fz / range;
      var fout = 1 - fin;
      if (np < fin) return np / fin;
      if (np > fout) return (1 - np) / (1 - fout);
      return 1;
    }

    document.body.classList.add("in-stage");

    requestAnimationFrame(function tick(ts) {
      if (dismissed) return;
      if (!startTs) startTs = ts;
      var progress = Math.min((ts - startTs) / DURATION, 1);

      if (fill) fill.style.width = (progress * 100).toFixed(1) + "%";

      slides.forEach(function (sl) {
        var op = slideOp(
          parseFloat(sl.dataset.from),
          parseFloat(sl.dataset.to),
          progress,
        );
        var ty = (1 - Math.min(op * 1.8, 1)) * 32;
        sl.style.opacity = op.toFixed(3);
        sl.style.transform = "translateY(" + ty.toFixed(1) + "px)";
        sl.style.pointerEvents = op > 0.1 ? "" : "none";
      });

      if (progress >= 1) {
        dismiss();
        return;
      }
      requestAnimationFrame(tick);
    });
  }

  function initRegisterPopup() {
    const popup = document.getElementById("register-popup");
    const trigger = document.getElementById("register-help-trigger");
    const closeButton = document.getElementById("register-popup-close");
    const confirmButton = document.getElementById("register-popup-confirm");

    if (!popup) {
      return;
    }

    function openPopup() {
      popup.classList.remove("hidden");
      popup.setAttribute("aria-hidden", "false");
      document.body.classList.add("has-register-popup");
    }

    function closePopup(rememberChoice = false) {
      popup.classList.add("hidden");
      popup.setAttribute("aria-hidden", "true");
      document.body.classList.remove("has-register-popup");

      if (rememberChoice) {
        window.localStorage.setItem(registerPopupStorageKey, "1");
      }
    }

    if (trigger) {
      trigger.addEventListener("click", () => openPopup());
    }

    [closeButton, confirmButton].forEach((button) => {
      if (button) {
        button.addEventListener("click", () => closePopup(true));
      }
    });

    popup.addEventListener("click", (event) => {
      if (event.target.hasAttribute("data-register-popup-close")) {
        closePopup(true);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !popup.classList.contains("hidden")) {
        closePopup(true);
      }
    });

    if (window.localStorage.getItem(registerPopupStorageKey) !== "1") {
      const scheduleAutoOpen = () => {
        window.setTimeout(() => {
          if (
            !document.querySelector(".intro-loader") &&
            !document.body.classList.contains("has-intro-loader")
          ) {
            openPopup();
          }
        }, 240);
      };

      if (
        document.querySelector(".intro-loader") ||
        document.body.classList.contains("has-intro-loader")
      ) {
        const observer = new MutationObserver(() => {
          if (
            !document.querySelector(".intro-loader") &&
            !document.body.classList.contains("has-intro-loader")
          ) {
            observer.disconnect();
            scheduleAutoOpen();
          }
        });

        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["class"],
        });
      } else {
        scheduleAutoOpen();
      }
    }
  }

  async function initHome() {
    const form = document.getElementById("home-search-form");
    const queryInput = document.getElementById("home-search-query");
    const resultsContainer = document.getElementById("home-results-list");
    const summary = document.getElementById("home-search-summary");
    const resultsSection = document.querySelector(".home-results");
    const popularSearches = document.getElementById("popular-searches");
    const submitButton = form?.querySelector("button[type='submit']");
    const guestHomeActions = document.getElementById("guest-home-actions");

    if (!form || !queryInput || !resultsContainer || !summary) {
      return;
    }

    if (guestHomeActions) {
      guestHomeActions.classList.toggle("hidden", Boolean(currentUser));
    }

    initAutocomplete(queryInput, fallbackPopularSearches, "home-query-list");

    async function loadPopularSearches() {
      try {
        const data = await requestJson("/api/popular-searches");
        const dbSearches = (data.searches || []).map((s) => s.query_text || s);
        if (dbSearches.length) {
          renderPopularSearches(dbSearches);
          const combined = [
            ...new Set([...dbSearches, ...fallbackPopularSearches]),
          ];
          initAutocomplete(queryInput, combined, "home-query-list");
        }
      } catch (_) {
        // keep fallback
      }
    }

    loadPopularSearches();

    let searchTimer = null;
    let searchSequence = 0;

    function renderPopularSearches(items) {
      if (!popularSearches) {
        return;
      }

      const labels = items.length
        ? items.slice(0, 5)
        : fallbackPopularSearches.slice(0, 5);
      popularSearches.innerHTML = `
        <span class="quick-tags-title">Populární:</span>
        ${labels
          .map(
            (label) =>
              `<button type="button" class="tag-button" data-tag="${escapeHtml(label)}">${escapeHtml(label)}</button>`,
          )
          .join("")}
      `;
    }

    function renderResults(items, query) {
      if (resultsSection) {
        resultsSection.classList.remove("hidden");
      }

      if (!items.length) {
        summary.textContent = query
          ? `Pro hledaný výraz "${query}" jsme nic nenašli.`
          : "Zatím tu nejsou žádné veřejné položky.";
        destroyRequestCarousels(resultsContainer);
        resultsContainer.innerHTML = createEmptyState(
          "Zkus jiný výraz nebo otevři pokročilé vyhledávání.",
        );
        return;
      }

      summary.textContent = query
        ? `Nalezeno ${items.length} výsledků pro "${query}".`
        : `Právě zobrazujeme ${items.length} veřejných položek.`;

      const requestActionState =
        !currentUser || !currentUser.emailVerified
          ? "guest"
          : currentUser.role === "nabizejici"
            ? "provider"
            : null;
      const requests = items.filter((item) => item.type === "request");
      const offers = items.filter((item) => item.type === "offer");
      const requestMarkup = requests.length
        ? renderRequestCarousel(requests, {
            design: "advanced-search",
            requestActionState,
          })
        : "";
      const offerOptions = {
        design: "advanced-search",
        showBookingForm: true,
        bookingState:
          !currentUser || !currentUser.emailVerified
            ? "guest"
            : currentUser.role === "poptavajici"
              ? "active"
              : "provider",
      };
      const offerMarkup = offers.length
        ? renderOfferCarousel(offers, offerOptions)
        : "";

      destroyRequestCarousels(resultsContainer);
      resultsContainer.innerHTML = [requestMarkup, offerMarkup]
        .filter(Boolean)
        .join("");
      initRequestCarousels(resultsContainer);
      observeHomeMotionElements?.(resultsContainer);
    }

    async function runSearch(options = {}) {
      const query = queryInput.value.trim();
      const params = new URLSearchParams();
      const previousButtonText = submitButton?.textContent || "";
      const searchId = ++searchSequence;
      const isPassive = options.passive === true;

      if (query) {
        params.set("query", query);
      }

      if (!isPassive && query.length >= 2) {
        loadPopularSearches();
      }

      if (submitButton && !isPassive) {
        submitButton.disabled = true;
        submitButton.textContent = "Hledám...";
      }

      try {
        const data = await requestJson(
          `/api/public-market?${params.toString()}`,
        );
        if (searchId !== searchSequence) {
          return;
        }

        if (data.degraded && !query) {
          summary.textContent = "";
          destroyRequestCarousels(resultsContainer);
          resultsContainer.innerHTML = "";
          if (resultsSection) {
            resultsSection.classList.add("hidden");
          }
          return;
        }

        const requests = data.requests.map((item) => ({
          ...item,
          type: "request",
        }));
        const offers = data.offers.map((item) => ({ ...item, type: "offer" }));
        const items = [...requests, ...offers]
          .sort(
            (a, b) =>
              Number(b.recommendation_score || 0) -
                Number(a.recommendation_score || 0) ||
              new Date(b.created_at).getTime() -
                new Date(a.created_at).getTime(),
          )
          .slice(0, 12);

        renderResults(items, query);
      } catch (error) {
        if (searchId !== searchSequence) {
          return;
        }

        summary.textContent = "Výsledky se nepodařilo načíst.";
        resultsContainer.innerHTML = createEmptyState(error.message);
        observeHomeMotionElements?.(resultsContainer);
      } finally {
        if (submitButton && !isPassive && searchId === searchSequence) {
          submitButton.disabled = false;
          submitButton.textContent = previousButtonText;
        }
      }
    }

    function scheduleSearch() {
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(() => {
        runSearch({ passive: true });
      }, 300);
    }

    queryInput.addEventListener("input", scheduleSearch);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      window.clearTimeout(searchTimer);
      await runSearch();
    });

    if (popularSearches) {
      popularSearches.addEventListener("click", async (event) => {
        const button = event.target.closest(".tag-button");
        if (!button) {
          return;
        }

        queryInput.value = button.dataset.tag || "";
        window.clearTimeout(searchTimer);
        await runSearch();
      });
    }

    await runSearch();
  }

  async function init() {
    document.body.classList.remove("home-topbar-ready");
    await syncNavigation();
    initScissorsCutIntro(function () {
      initScrollStage();
    });
    initRegisterPopup();
    try {
      const data = await requestJson("/api/me");
      currentUser = data.user;
    } catch (error) {
      currentUser = null;
    }
    await initHome();
  }

  init();
})();
