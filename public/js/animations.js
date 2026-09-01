/**
 * Oryzo-inspired scroll & ambient animations – sitewide
 * Efekty: film grain, word reveal, 3D card tilt, magnetic buttons,
 *         counter-up, parallax layers, scroll-velocity skew, blobs.
 */
(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  /* ── 1. Film grain ──────────────────────────────────────────────── */
  function initGrain() {
    var SIZE = 256;
    var canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    var ctx = canvas.getContext("2d");
    var img = ctx.createImageData(SIZE, SIZE);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = (Math.random() * 255) | 0;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 22;
    }
    ctx.putImageData(img, 0, 0);
    var grain = document.createElement("div");
    grain.setAttribute("aria-hidden", "true");
    grain.style.cssText =
      "position:fixed;inset:0;z-index:9998;pointer-events:none;" +
      "background:url(" +
      canvas.toDataURL() +
      ");opacity:0.36;will-change:background-position;";
    document.body.appendChild(grain);
    var f = 0;
    (function tick() {
      if (++f % 2 === 0)
        grain.style.backgroundPosition =
          ((Math.random() * SIZE) | 0) +
          "px " +
          ((Math.random() * SIZE) | 0) +
          "px";
      requestAnimationFrame(tick);
    })();
  }

  /* ── 1b. Lenis smooth scroll ──────────────────────────────────────
   *  Loads from CDN, falls back silently to native scroll if offline.
   * ──────────────────────────────────────────────────────────────── */
  function initLenis() {
    var s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/lenis@1.1.14/dist/lenis.min.js";
    s.onload = function () {
      if (!window.Lenis) return;
      var lenis = new window.Lenis({
        duration: 1.25,
        easing: function (t) {
          return 1 - Math.pow(1 - t, 3);
        },
        smoothWheel: true,
        syncTouch: false,
        wheelMultiplier: 0.9,
      });
      window.__lenis = lenis;
      (function raf(t) {
        lenis.raf(t);
        requestAnimationFrame(raf);
      })(0);
    };
    document.head.appendChild(s);
  }

  /* ── 2. Char (h1) / Word (h2) text reveal ───────────────────────── */
  function initWordReveal() {
    var els = document.querySelectorAll("h1, h2");
    els.forEach(function (el) {
      if (el.closest(".intro-loader") || el.dataset.splitDone) return;
      el.dataset.splitDone = "1";
      var isH1 = el.tagName === "H1";
      var parts = el.innerHTML.split(/(<[^>]+>|\s+)/g);
      var out = "";
      parts.forEach(function (part) {
        if (!part) return;
        if (/^</.test(part) || /^\s+$/.test(part)) {
          out += part;
          return;
        }
        if (isH1) {
          /* Character-by-character for h1 – maximum drama */
          out += '<span class="w-wrap">';
          for (var c = 0; c < part.length; c++) {
            out += '<span class="w-in">' + part[c] + "</span>";
          }
          out += "</span>";
        } else {
          out +=
            '<span class="w-wrap"><span class="w-in">' +
            part +
            "</span></span>";
        }
      });
      el.innerHTML = out;
      el.classList.add("words-split");
    });

    if (!("IntersectionObserver" in window)) {
      document.querySelectorAll(".w-in").forEach(function (el) {
        el.classList.add("w-vis");
      });
      return;
    }
    var pageLoadTs = Date.now();
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          var onLoad = Date.now() - pageLoadTs < 900;
          var base = onLoad ? 700 : 0;
          var isH1el = e.target.tagName === "H1";
          e.target.querySelectorAll(".w-in").forEach(function (w, i) {
            /* h1 chars: 20ms each   h2 words: 55ms each */
            w.style.transitionDelay = base + i * (isH1el ? 20 : 55) + "ms";
            w.classList.add("w-vis");
          });
          io.unobserve(e.target);
        });
      },
      { threshold: 0.1 },
    );
    document.querySelectorAll(".words-split").forEach(function (el) {
      io.observe(el);
    });
  }

  /* ── 3. Scroll reveal – CONTINUOUS RAF (oryzo-style) ───────────── */
  function initReveal() {
    var SEL = [
      ".hero-card",
      ".dashboard-card",
      ".auth-card",
      ".role-card",
      ".info-card",
      ".market-item",
      ".market-card",
      ".search-panel",
      ".section-head",
      ".stats-kpi-item",
      ".leaderboard-row",
      ".request-profile-card",
      ".booking-card",
      ".admin-review-card",
      ".verification-status-card",
    ].join(",");

    var items = [];
    var vh = window.innerHeight;

    function addItem(el) {
      if (el.closest(".intro-loader") || el.dataset.revealInit) return;
      el.dataset.revealInit = "1";
      /* Disable CSS transition – JS drives this frame-by-frame */
      el.style.transition = "none";
      el.style.opacity = "0";
      el.style.transform = "translateY(64px) scale(0.92)";
      el.style.willChange = "opacity, transform";
      /* Stagger order = position within parent (capped at 5) */
      var ord = Math.min(
        Array.prototype.indexOf.call(el.parentNode.children, el),
        5,
      );
      items.push({
        el: el,
        order: ord,
        done: false,
        docTop: el.getBoundingClientRect().top + window.scrollY,
        elH: Math.max(el.offsetHeight, 80),
      });
    }

    document.querySelectorAll(SEL).forEach(addItem);

    /* Watch for dynamic content (e.g. search results) */
    new MutationObserver(function () {
      document.querySelectorAll(SEL).forEach(addItem);
    }).observe(document.body, { childList: true, subtree: true });

    /* Re-measure on resize */
    window.addEventListener(
      "resize",
      function () {
        vh = window.innerHeight;
        items.forEach(function (item) {
          if (item.done) return;
          item.docTop = item.el.getBoundingClientRect().top + window.scrollY;
          item.elH = Math.max(item.el.offsetHeight, 80);
        });
      },
      { passive: true },
    );

    /* ── Main RAF loop ── */
    function tick() {
      var sy = window.scrollY;
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (item.done) continue;
        var relTop = item.docTop - sy;
        if (relTop > vh + 80) continue; /* far below – skip */
        /* Each sibling enters 44px of scroll later than previous */
        var stagger = item.order * 44;
        var p = clamp(
          (vh - relTop - stagger) / (vh * 0.52 + item.elH * 0.22),
          0,
          1,
        );
        var ease = 1 - Math.pow(1 - p, 4); /* easeOutQuart */
        if (p >= 1) {
          /* Hand back to CSS – clear inline overrides */
          item.done = true;
          item.el.style.transition = "";
          item.el.style.opacity = "";
          item.el.style.transform = "";
          item.el.style.willChange = "";
          item.el.classList.add("is-revealed");
        } else {
          item.el.style.opacity = ease.toFixed(3);
          item.el.style.transform =
            "translateY(" +
            ((1 - ease) * 64).toFixed(1) +
            "px)" +
            " scale(" +
            (0.92 + ease * 0.08).toFixed(3) +
            ")";
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /* ── 4. Scroll velocity → CSS vars + body skew ──────────────────── */
  function initScrollDynamics() {
    var scrollY = 0,
      lastY = 0,
      velRaw = 0,
      velSmooth = 0,
      raf = false;
    window.addEventListener(
      "scroll",
      function () {
        scrollY = window.scrollY;
        if (!raf) {
          raf = true;
          requestAnimationFrame(function () {
            velRaw = scrollY - lastY;
            lastY = scrollY;
            velSmooth = lerp(velSmooth, velRaw, 0.22);
            var skew = clamp(velSmooth * 0.016, -1.2, 1.2).toFixed(3);
            document.documentElement.style.setProperty(
              "--scroll-y",
              scrollY + "px",
            );
            document.documentElement.style.setProperty(
              "--scroll-vel",
              velSmooth.toFixed(2),
            );
            document.documentElement.style.setProperty(
              "--scroll-skew",
              skew + "deg",
            );
            raf = false;
          });
        }
      },
      { passive: true },
    );
    setInterval(function () {
      velSmooth = lerp(velSmooth, 0, 0.12);
      var skew = clamp(velSmooth * 0.016, -1.2, 1.2).toFixed(3);
      document.documentElement.style.setProperty("--scroll-skew", skew + "deg");
    }, 36);
  }

  /* ── 5. 3D card tilt + cursor spotlight ─────────────────────────── */
  function initCardTilt() {
    var CARD_SEL =
      ".hero-card,.market-item,.role-card,.info-card,.dashboard-card,.auth-card,.register-popup-card";

    function shouldKeepStill(card) {
      var page = document.body.dataset.page;
      return (
        (page === "home" && !!card.closest(".home-results")) ||
        page === "search" ||
        page === "admin" ||
        page === "profile" ||
        page === "provider-detail" ||
        page === "offer-detail"
      );
    }

    function attach(card) {
      if (card.dataset.tiltInit) return;
      card.dataset.tiltInit = "1";
      var keepStill = shouldKeepStill(card);
      var tx = 0,
        ty = 0,
        active = false;

      function tick() {
        if (!active) return;
        if (!keepStill) {
          card.style.setProperty("--tilt-x", tx.toFixed(2) + "deg");
          card.style.setProperty("--tilt-y", ty.toFixed(2) + "deg");
        }
        requestAnimationFrame(tick);
      }

      card.addEventListener(
        "mousemove",
        function (e) {
          var rect = card.getBoundingClientRect();
          if (keepStill) {
            card.style.setProperty("--tilt-x", "0deg");
            card.style.setProperty("--tilt-y", "0deg");
            card.classList.remove("has-spotlight");
            return;
          }

          var dx = (e.clientX - rect.left - rect.width / 2) / (rect.width / 2);
          var dy = (e.clientY - rect.top - rect.height / 2) / (rect.height / 2);
          tx = lerp(tx, -dy * 5, 0.14);
          ty = lerp(ty, dx * 5, 0.14);
          var sx = (((e.clientX - rect.left) / rect.width) * 100).toFixed(1);
          var sy = (((e.clientY - rect.top) / rect.height) * 100).toFixed(1);
          card.style.setProperty("--spot-x", sx + "%");
          card.style.setProperty("--spot-y", sy + "%");
          if (!active) {
            active = true;
            card.classList.add("has-spotlight");
            requestAnimationFrame(tick);
          }
        },
        { passive: true },
      );

      card.addEventListener("mouseleave", function () {
        active = false;
        card.classList.remove("has-spotlight");
        if (keepStill) {
          card.style.setProperty("--tilt-x", "0deg");
          card.style.setProperty("--tilt-y", "0deg");
          return;
        }
        var steps = 0;
        (function decay() {
          tx = lerp(tx, 0, 0.14);
          ty = lerp(ty, 0, 0.14);
          card.style.setProperty("--tilt-x", tx.toFixed(2) + "deg");
          card.style.setProperty("--tilt-y", ty.toFixed(2) + "deg");
          if (++steps < 32 && (Math.abs(tx) > 0.04 || Math.abs(ty) > 0.04))
            requestAnimationFrame(decay);
          else {
            card.style.setProperty("--tilt-x", "0deg");
            card.style.setProperty("--tilt-y", "0deg");
          }
        })();
      });
    }

    document.querySelectorAll(CARD_SEL).forEach(attach);
    new MutationObserver(function () {
      document.querySelectorAll(CARD_SEL).forEach(attach);
    }).observe(document.body, { childList: true, subtree: true });
  }

  /* ── 6. Magnetic buttons ─────────────────────────────────────────── */
  function initMagnetic() {
    document
      .querySelectorAll(".button:not(.ghost):not(.secondary)")
      .forEach(function (btn) {
        btn.addEventListener(
          "mousemove",
          function (e) {
            var rect = btn.getBoundingClientRect();
            var dx = (e.clientX - (rect.left + rect.width / 2)) * 0.3;
            var dy = (e.clientY - (rect.top + rect.height / 2)) * 0.3;
            btn.style.transform =
              "translate(" +
              dx.toFixed(1) +
              "px," +
              dy.toFixed(1) +
              "px) translateY(-1px)";
          },
          { passive: true },
        );
        btn.addEventListener("mouseleave", function () {
          btn.style.transform = "";
        });
      });
  }

  /* ── 6b. Custom cursor dot (desktop only) ───────────────────────── */
  function initCursorDot() {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches)
      return;
    var dot = document.createElement("div");
    dot.className = "cursor-dot";
    dot.setAttribute("aria-hidden", "true");
    document.body.appendChild(dot);
    var cx = -200,
      cy = -200,
      tx = -200,
      ty = -200;
    document.addEventListener("mousemove", function (e) {
      tx = e.clientX;
      ty = e.clientY;
    });
    document.addEventListener("mouseleave", function () {
      dot.classList.add("is-offscreen");
    });
    document.addEventListener("mouseenter", function () {
      dot.classList.remove("is-offscreen");
    });
    document.addEventListener("mouseover", function (e) {
      var hit = e.target.closest(
        'a, button, .button, [role="button"], .market-item.is-clickable, .role-card, input, textarea, select, label[for]',
      );
      dot.classList.toggle("is-hover", !!hit);
    });
    (function tick() {
      cx = lerp(cx, tx, 0.14);
      cy = lerp(cy, ty, 0.14);
      dot.style.transform =
        "translate(" +
        cx.toFixed(1) +
        "px," +
        cy.toFixed(1) +
        "px) translate(-50%,-50%)";
      requestAnimationFrame(tick);
    })();
  }

  /* ── 7. Counter-up for numbers ──────────────────────────────────── */
  function initCounters() {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          var el = e.target;
          var raw = el.textContent.trim();
          var num = parseFloat(raw.replace(/[^0-9.]/g, ""));
          if (isNaN(num) || num < 2) return;
          var suffix = raw.replace(/[0-9.]/g, "");
          var start = null,
            dur = 1100;
          requestAnimationFrame(function step(ts) {
            if (!start) start = ts;
            var p = Math.min((ts - start) / dur, 1);
            var ease = 1 - Math.pow(1 - p, 4);
            el.textContent =
              (num % 1 !== 0
                ? (num * ease).toFixed(1)
                : Math.round(num * ease)) + suffix;
            if (p < 1) requestAnimationFrame(step);
          });
          io.unobserve(el);
        });
      },
      { threshold: 0.85 },
    );
    document
      .querySelectorAll(".hero-metrics strong, .stats-kpi-value, [data-count]")
      .forEach(function (el) {
        io.observe(el);
      });
  }

  /* ── 8. Parallax (all pages, stronger rates) ────────────────────── */
  function initParallax() {
    var eyebrow = document.querySelector(".hero-card .eyebrow");
    var lead = document.querySelector(".hero-card .lead");
    var heroVis = document.querySelector(".hero-visual, .hero-card-visual");
    if (!eyebrow && !lead && !heroVis) return;
    window.addEventListener(
      "scroll",
      function () {
        var sy = window.scrollY;
        if (eyebrow)
          eyebrow.style.transform =
            "translateY(" + (sy * -0.16).toFixed(2) + "px)";
        if (lead)
          lead.style.transform = "translateY(" + (sy * -0.1).toFixed(2) + "px)";
        if (heroVis)
          heroVis.style.transform =
            "translateY(" + (sy * 0.07).toFixed(2) + "px)";
      },
      { passive: true },
    );
  }

  /* ── 9. Hide topbar on scroll down, show on small scroll up ──────── */
  function initTopbarSkew() {
    var topbar = document.querySelector(".topbar");
    if (!topbar) return;

    var lastY = window.scrollY;
    var directionAnchorY = lastY;
    var lastDirection = 0;
    var ticking = false;
    var minHideY = 96;
    var hideDistance = 18;
    var showDistance = 2;

    function setHidden(hidden) {
      topbar.classList.toggle("is-hidden", hidden);
    }

    function syncTopbarHeight() {
      var computedTop =
        parseFloat(window.getComputedStyle(topbar).top || "0") || 0;
      document.documentElement.style.setProperty(
        "--topbar-height",
        topbar.offsetHeight + computedTop + 8 + "px",
      );
    }

    function syncTopbarVisibility() {
      var currentY = Math.max(window.scrollY, 0);
      var direction = currentY > lastY ? 1 : currentY < lastY ? -1 : 0;

      if (direction && direction !== lastDirection) {
        directionAnchorY = lastY;
        lastDirection = direction;
      }

      if (
        document.body.classList.contains("intro-topbar-hidden") ||
        document.body.classList.contains("in-sc-intro") ||
        document.body.classList.contains("in-stage")
      ) {
        setHidden(true);
        directionAnchorY = currentY;
      } else if (topbar.classList.contains("is-open") || currentY <= minHideY) {
        setHidden(false);
        directionAnchorY = currentY;
      } else if (
        direction === 1 &&
        currentY - directionAnchorY > hideDistance
      ) {
        setHidden(true);
      } else if (
        direction === -1 &&
        (topbar.classList.contains("is-hidden") ||
          directionAnchorY - currentY > showDistance)
      ) {
        setHidden(false);
      }

      lastY = currentY;
      ticking = false;
    }

    function scheduleVisibilitySync() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(syncTopbarVisibility);
    }

    window.addEventListener("scroll", scheduleVisibilitySync, {
      passive: true,
    });
    window.addEventListener("topbar-visibility-sync", scheduleVisibilitySync);
    window.addEventListener(
      "resize",
      function () {
        syncTopbarHeight();
        scheduleVisibilitySync();
      },
      { passive: true },
    );
    syncTopbarHeight();
    syncTopbarVisibility();
  }

  /* ── 10. Ambient blobs (non-home) ────────────────────────────────── */
  function initBlobs() {
    if (document.body.dataset.page === "home") return;
    ["blob-1", "blob-2"].forEach(function (cls) {
      var el = document.createElement("div");
      el.className = "ambient-blob " + cls;
      el.setAttribute("aria-hidden", "true");
      document.body.appendChild(el);
    });
  }

  /* ── 11. Page fade-in ────────────────────────────────────────────── */
  function initPageFade() {
    document.body.classList.add("page-fade-in");
  }

  /* ── 12. Grid stagger ────────────────────────────────────────────── */
  function initGridStagger() {
    var GRIDS =
      ".role-grid,.dashboard-grid,.stats-kpi-grid,.register-popup-grid,.market-list,.filter-grid";
    document.querySelectorAll(GRIDS).forEach(function (grid) {
      grid.querySelectorAll(".reveal").forEach(function (child, i) {
        child.style.setProperty("--reveal-order", (i % 6).toString());
      });
    });
  }

  /* ── Boot ────────────────────────────────────────────────────────── */
  if (reduced) return;

  initPageFade();

  document.addEventListener("DOMContentLoaded", function () {
    initGrain();
    initLenis();
    initBlobs();
    initWordReveal();
    initReveal();
    initGridStagger();
    initCardTilt();
    initMagnetic();
    // initCursorDot();
    initScrollDynamics();
    initParallax();
    initTopbarSkew();
    initCounters();
  });
})();
