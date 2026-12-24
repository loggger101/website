/* site.js — shared behavior, one set-up function each
   - External links open in a new tab (except opt-outs / downloads)
   - Kaggle dataset stats from data/kaggle_stats.json
   - Contact form Formspree submission
   - Wide tables and rows of links under the keyboard
   - Project icon "visited" twinkle state via localStorage
   - The lit pill in a project page's section row
   - Sky parallax for browsers without scroll-driven animations
*/

(function () {
  function isExternal(href) {
    try {
      var u = new URL(href, window.location.href);
      return u.origin !== window.location.origin;
    } catch (e) {
      return false;
    }
  }

  function shouldSkipNewTab(a) {
    if (a.hasAttribute("download")) return true;

    var target = (a.getAttribute("target") || "").toLowerCase();
    if (target === "_self") return true;

    return false;
  }

  function ensureRel(a) {
    var rel = (a.getAttribute("rel") || "").split(/\s+/).filter(Boolean);

    if (!rel.includes("noopener")) rel.push("noopener");
    if (!rel.includes("noreferrer")) rel.push("noreferrer");

    a.setAttribute("rel", rel.join(" "));
  }

  function setUpExternalLinks() {
    document.querySelectorAll("a[href]").forEach(function (a) {
      var href = a.getAttribute("href");
      if (!href) return;

      // ignore anchors + special schemes
      if (href.startsWith("#")) return;
      if (href.startsWith("mailto:")) return;
      if (href.startsWith("tel:")) return;
      if (href.startsWith("javascript:")) return;

      if (!isExternal(href)) return;
      if (shouldSkipNewTab(a)) return;

      a.setAttribute("target", "_blank");
      ensureRel(a);
    });
  }

  function formatCompactNumber(n) {
    if (typeof n !== "number" || !isFinite(n)) return null;
    return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
  }

  function setUpKaggleStats() {
    var els = document.querySelectorAll(".kaggle-stats[data-kaggle-dataset]");
    if (!els.length) return;

    // Set here rather than in the HTML, where it would never go away with
    // scripting off.
    els.forEach(function (el) {
      el.textContent = "Loading stats…";
    });

    fetch("data/kaggle_stats.json?ts=" + Date.now(), { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("stats fetch failed");
        return r.json();
      })
      .then(function (payload) {
        var datasets = payload && payload.datasets ? payload.datasets : {};
        els.forEach(function (el) {
          var slug = el.getAttribute("data-kaggle-dataset") || "";
          var item = datasets[slug];
          if (!item) {
            el.textContent = "Stats unavailable";
            return;
          }

          var views = item.totalViews;
          var downloads = item.totalDownloads;

          var vTxt = formatCompactNumber(views);
          var dTxt = formatCompactNumber(downloads);

          if (!vTxt || !dTxt) {
            el.textContent = "Stats unavailable";
            return;
          }

          el.textContent = "👁 " + vTxt + " • ⬇ " + dTxt;

          // The visible string is glyph shorthand ("👁 911 • ⬇ 142"), which
          // reads as noise aloud — spell it out for assistive tech and as the
          // hover tooltip. role="img" is what makes the label stick: aria-label
          // is prohibited on a bare <span> (implicit role=generic) and browsers
          // drop it, so without a naming-capable role the glyphs are all a
          // screen reader would get.
          var spelled = "Kaggle: " + views + " views, " + downloads + " downloads";
          el.setAttribute("title", spelled);
          el.setAttribute("role", "img");
          el.setAttribute("aria-label", spelled);
        });
      })
      .catch(function () {
        els.forEach(function (el) {
          el.textContent = "Stats unavailable";
        });
      });
  }

  function setUpContactForm() {
    var form = document.getElementById("contact-form");
    if (!form) return;

    var status = form.querySelector(".form-status");
    var submitBtn = form.querySelector('button[type="submit"]');

    // Formspree endpoint kept out of the HTML (see contact form comment) so
    // scraper bots can't harvest it. Base64 of the form id → "mnjnwonl".
    var ENDPOINT = "https://formspree.io/f/" + atob("bW5qbndvbmw=");

    // Time-trap: bots submit near-instantly. Require a few seconds of dwell
    // between page load and send — trivial for a human filling four fields.
    // Not Date.now(): a clock set back mid-visit would refuse everyone.
    var loadedAt = performance.now();
    var MIN_FILL_MS = 3000;

    // On a stalled connection a browser can wait for minutes, and until it gives
    // up Send does nothing. Stop while the message is still there to send again.
    var MAX_SEND_MS = 30000;

    var clearTimer = 0;
    var sending = false;

    // Whether anything was typed since Send was pressed: clearing the form after
    // a slow send would erase words that never went.
    var edited = false;
    form.addEventListener("input", function () {
      edited = true;
    });

    // Every new message cancels the pending clear, so a timer left over from an
    // earlier send can't blank the "Sending…" of the next one.
    function setStatus(msg, clearAfterMs) {
      window.clearTimeout(clearTimer);
      if (status) status.textContent = msg || "";
      if (clearAfterMs) clearTimer = window.setTimeout(setStatus, clearAfterMs);
    }

    // Marked rather than really disabled: disabling the button that was just
    // pressed throws keyboard focus off it, so after a failed send pressing
    // Enter again did nothing.
    function setSending(on) {
      sending = on;
      if (submitBtn) submitBtn.setAttribute("aria-disabled", String(on));
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (sending) return;

      // The trap fields: nobody sees them, and bots that fill every field fill
      // these too. A bot posts once and is stopped here. Whoever filled them by
      // accident, through an autofill tool, keeps their message and sends it with
      // a second press, so never say "Sent!" here.
      var trapped = false;
      form.querySelectorAll(".honeypot").forEach(function (trap) {
        if (trap.value) trapped = true;
        trap.value = "";
      });
      if (trapped) {
        setStatus("Not sent yet. Please press Send again.");
        return;
      }

      // Time-trap: drop implausibly fast submissions.
      if (performance.now() - loadedAt < MIN_FILL_MS) {
        setStatus("Please take a moment, then send again.");
        return;
      }

      setSending(true);
      edited = false;
      setStatus("Sending…");

      var attempt = new AbortController();
      var limit = window.setTimeout(function () {
        attempt.abort();
      }, MAX_SEND_MS);

      fetch(ENDPOINT, {
        method: "POST",
        signal: attempt.signal,
        body: new FormData(form),
        headers: { Accept: "application/json" },
      })
        .then(function (r) {
          if (!r.ok) throw new Error("send failed");
          if (edited) {
            setStatus("Sent, but without what you typed after pressing Send. It is still here.");
            return;
          }
          setStatus("Sent! I’ll reply soon.", 6000);
          form.reset();
        })
        .catch(function () {
          // Stays up until the next attempt: a failure that erases itself reads
          // as success to anyone who looked away.
          setStatus(
            "Send failed. Please try again, or message me on LinkedIn (link in the footer).",
          );
        })
        .finally(function () {
          window.clearTimeout(limit);
          setSending(false);
        });
    });

    // The page starts with a warning here, for when this script never arrives.
    setStatus("");
  }

  // Keep a link readable inside a sideways-scrolling row without yanking the row
  // about: only scroll once the link has drifted into an end zone, and then only
  // far enough to seat it clear of one. (Re-centring every time, which is what
  // the section row used to do, slid it sideways continuously while the reader
  // was scrolling.)
  function revealInRow(row, link) {
    if (row.scrollWidth <= row.clientWidth) return;

    // Comfort margin at each end, matched to the width of the rows' fade ramps
    // so a link never rests half-dissolved.
    var EDGE = 40;
    var box = link.getBoundingClientRect();
    var left = box.left - row.getBoundingClientRect().left;
    var right = left + box.width;
    var target;

    if (left < EDGE) target = row.scrollLeft + left - EDGE;
    else if (right > row.clientWidth - EDGE)
      target = row.scrollLeft + right - row.clientWidth + EDGE;
    else return;

    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollTo({ left: Math.max(0, target), behavior: reduce ? "auto" : "smooth" });
  }

  // Tabbing to a link the row has cut off should bring it into view, but browsers
  // leave the row alone when a sliver of the link already shows, which on a phone
  // put the focus ring almost wholly off-screen. :focus-visible keeps this to the
  // keyboard: scrolling on a press would slide the link out from under the
  // pointer before the click landed.
  function setUpRowFocusReveal() {
    document.querySelectorAll(".site-nav__menu, .section-nav").forEach(function (row) {
      row.addEventListener("focusin", function (e) {
        if (e.target.matches(":focus-visible")) revealInRow(row, e.target);
      });
    });
  }

  // Project subpages carry a sticky .section-nav pill row. Highlight the pill
  // for whichever section is currently under the reading line, keep that pill
  // inside the (horizontally scrolling) bar, and flag whether the bar is
  // currently pinned so it can drop its frosted tray while it is not.
  //
  // Deliberately position-based rather than IntersectionObserver: sections here
  // vary wildly in height and several are shorter than the viewport, so "last
  // section whose top has passed the line" gives a stable answer where an
  // observer band would leave gaps.
  function setUpSectionNavSpy() {
    var nav = document.querySelector(".section-nav");
    if (!nav) return;

    var items = [];
    nav.querySelectorAll('a[href^="#"]').forEach(function (link) {
      var target = document.getElementById(link.getAttribute("href").slice(1));
      if (target) items.push({ link: link, target: target });
    });
    if (items.length < 2) return;

    var siteNav = document.querySelector(".site-nav");
    var current = null;
    var queued = false;

    // How far down the window a jump leaves a section, as css/_base.css and
    // css/_project-pages.css set it. Read each time: it grows with the text size.
    function landing() {
      var root = window.getComputedStyle(document.documentElement);
      var section = window.getComputedStyle(items[0].target);
      return (parseFloat(root.scrollPaddingTop) || 0) + (parseFloat(section.scrollMarginTop) || 0);
    }

    function refresh() {
      queued = false;

      var box = nav.getBoundingClientRect();

      // Drop the frosted tray while the bar is still travelling with the page;
      // it only earns its backdrop once it pins under the primary nav. 1px of
      // slack absorbs the sub-pixel rounding of the rem-based sticky offset.
      var pinLine = siteNav ? siteNav.getBoundingClientRect().bottom : 0;
      nav.classList.toggle("is-unpinned", box.top > pinLine + 1);

      // The reading line is where a jump lands, or a click on one pill would
      // light the pill before it. 2px of slack: browsers stop a jump on part of
      // a pixel.
      var line = landing() + 2;
      var active = items[0];
      items.forEach(function (item) {
        if (item.target.getBoundingClientRect().top <= line) active = item;
      });

      // Sections near the end can be too short to ever reach the line. At the
      // bottom of the page the one the address names wins if it is one of those,
      // otherwise the last. A page that fits its window has not been scrolled,
      // so there the first section stands.
      var scroller = document.scrollingElement || document.documentElement;
      if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) {
        if (scroller.scrollTop > 0) active = items[items.length - 1];
        items.forEach(function (item) {
          if (item.link.getAttribute("href") !== window.location.hash) return;
          if (item.target.getBoundingClientRect().top > line) active = item;
        });
      }

      if (active === current) return;
      if (current) {
        current.link.classList.remove("is-current");
        current.link.removeAttribute("aria-current");
      }
      active.link.classList.add("is-current");
      // "location" rather than "page": these anchors point within this page.
      active.link.setAttribute("aria-current", "location");
      current = active;
      revealInRow(nav, active.link);
    }

    function schedule() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(refresh);
    }

    window.addEventListener("scroll", schedule, { passive: true });
    // html carries overflow-x: hidden, which in some engines makes the root
    // element its own scroll box instead of propagating to the viewport — in
    // that case window never sees the event. A capture-phase listener on
    // document catches it from whichever element actually scrolled. Both paths
    // funnel through the same rAF gate, so double delivery costs nothing.
    document.addEventListener("scroll", schedule, { passive: true, capture: true });
    window.addEventListener("resize", schedule, { passive: true });
    // A jump between sections already on screen scrolls nothing.
    window.addEventListener("hashchange", schedule);
    refresh();

    // Only now let the tray cross-fade: settling the first state above would
    // otherwise animate on a page that loads at the top, which reads as the
    // bar flickering out from under you on arrival.
    window.requestAnimationFrame(function () {
      nav.classList.add("has-spy");
    });
  }

  // A horizontally scrolling box that only a pointer can reach strands keyboard
  // users with the off-screen columns (WCAG 2.1.1 Keyboard). Making it focusable
  // fixes that, but an unconditional tabindex would also plant a tab stop on
  // every table that fits — the common case here, since .results-table is
  // width:100% and only spills below ~320px. So the tab stop is granted only
  // while the box actually scrolls, and withdrawn when it stops.
  //
  // The name is authored in the HTML beside its table, but as data-region-label
  // rather than aria-label: on a bare <div> (implicit role=generic) aria-label
  // is dropped by browsers, exactly as noted for the Kaggle glyphs above. So
  // the label is only promoted to a real aria-label at the moment the box also
  // gets the role that can carry it, and all three attributes come and go
  // together. (The inlined .py source viewers overflow by thousands of pixels
  // at every width, so those carry a static tabindex in the markup instead and
  // keep working with JS off.)
  function setUpScrollableRegions() {
    var boxes = document.querySelectorAll(".results-tableWrap[data-region-label]");
    if (!boxes.length) return;

    var queued = false;

    function sync() {
      queued = false;
      boxes.forEach(function (box) {
        // 1px of slack absorbs sub-pixel layout rounding, which otherwise
        // flickers the tab stop on and off during a resize drag.
        if (box.scrollWidth - box.clientWidth > 1) {
          box.setAttribute("tabindex", "0");
          box.setAttribute("role", "region");
          box.setAttribute("aria-label", box.getAttribute("data-region-label"));
        } else {
          box.removeAttribute("tabindex");
          box.removeAttribute("role");
          box.removeAttribute("aria-label");
        }
      });
    }

    function schedule() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(sync);
    }

    window.addEventListener("resize", schedule, { passive: true });
    sync();
  }

  // On a project subpage, mark this project as visited so the matching icon on
  // the homepage stops twinkling on next visit. The subpage declares the slug
  // via <body data-mark-visited="...">; site.js handles the localStorage write
  // (replaces the per-subpage inline <script> blocks).
  function markSubpageVisited() {
    var key = document.body && document.body.dataset && document.body.dataset.markVisited;
    if (!key) return;
    try {
      localStorage.setItem("projectIconUsed:" + key, "1");
    } catch (e) {}
  }

  // Track which project icons the user has already opened so the twinkle
  // animation stops being noise. markSubpageVisited() (called below) writes
  // the same localStorage keys when a user lands on a subpage directly.
  function setUpProjectIconVisitedState() {
    function applyVisitedState(link) {
      var id = link.dataset.project;
      var key = "projectIconUsed:" + id;
      var used = false;
      try {
        used = localStorage.getItem(key) === "1";
      } catch (e) {}
      link.classList.toggle("is-unvisited", !used);
      link.classList.toggle("is-visited", used);
    }

    var links = document.querySelectorAll(".project-icon-link");
    links.forEach(function (link) {
      if (!link.dataset.project) return;
      applyVisitedState(link);
      link.addEventListener(
        "click",
        function () {
          var id = link.dataset.project;
          try {
            localStorage.setItem("projectIconUsed:" + id, "1");
          } catch (e) {}
          applyVisitedState(link);
        },
        { passive: true },
      );
    });

    // Back from a project page usually restores this one from the browser's
    // back/forward cache, exactly as it was left: DOMContentLoaded does not run
    // again, so without this the icon just visited would still be twinkling.
    window.addEventListener("pageshow", function (e) {
      if (!e.persisted) return;
      links.forEach(function (link) {
        if (link.dataset.project) applyVisitedState(link);
      });
    });
  }

  /* Scroll parallax for the background sky layers, for engines without CSS
     scroll-driven animations (Safari before 26, Firefox before 159).

     Where animation-timeline: scroll() exists we do nothing at all and let
     CSS run it off the compositor. Here we publish scroll progress as
     --sky-scroll on <html>, and css/_motion.css turns it into the same
     per-layer offsets under a matching `@supports not` rule — so the two
     mechanisms can never both be live. */
  function setUpSkyParallax() {
    var supportsNative =
      window.CSS &&
      typeof window.CSS.supports === "function" &&
      window.CSS.supports("animation-timeline", "scroll()");
    if (supportsNative) return;

    var root = document.documentElement;
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    var queued = false;
    var last = null;

    function apply() {
      queued = false;
      if (reduceMotion.matches) return;

      // clientHeight, not innerHeight: it is the scrollport the scrollable
      // range is actually measured against, so progress reaches exactly 1
      // at the bottom instead of stopping a scrollbar's width short.
      var max = root.scrollHeight - root.clientHeight;
      var progress = max > 0 ? window.scrollY / max : 0;
      progress = Math.min(1, Math.max(0, progress));

      // Writing an inherited custom property on the root invalidates style
      // for everything under it, so skip writes the layers cannot show. Three
      // decimals is about a tenth of a pixel on the fastest layer, which
      // travels 104px, and less on the two slower ones.
      var next = progress.toFixed(3);
      if (next === last) return;
      last = next;
      root.style.setProperty("--sky-scroll", next);
    }

    function schedule() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(apply);
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });

    // Turning reduced motion on mid-session should park the sky, not freeze
    // it wherever it happened to be.
    if (typeof reduceMotion.addEventListener === "function") {
      reduceMotion.addEventListener("change", function () {
        if (reduceMotion.matches) {
          last = null;
          root.style.removeProperty("--sky-scroll");
        } else {
          schedule();
        }
      });
    }

    apply();
  }

  document.addEventListener("DOMContentLoaded", function () {
    setUpExternalLinks();

    function safeCall(fn) {
      try {
        if (typeof fn === "function") fn();
      } catch (e) {
        console.error(e);
      }
    }
    safeCall(setUpKaggleStats);
    safeCall(setUpContactForm);
    safeCall(setUpScrollableRegions);
    safeCall(setUpProjectIconVisitedState);
    safeCall(markSubpageVisited);
    safeCall(setUpRowFocusReveal);
    safeCall(setUpSectionNavSpy);
    safeCall(setUpSkyParallax);
  });
})();
