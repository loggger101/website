/* tests/site.test.js — js/site.js run against a stand-in DOM. Covers each thing the
   script does for a page, including what no page load shows: the homepage coming
   back from the browser's back/forward cache, a Kaggle file that fails to load,
   the sky in browsers without scroll-driven animations, and the contact form,
   which must not be tried against the real endpoint.

   Run with: `node --test tests/*.test.js`
   No npm install needed — this uses Node's built-in test runner. */

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "..", "js", "site.js"), "utf8");

function iconLink(project) {
  const classes = new Set();
  return {
    dataset: { project },
    addEventListener() {},
    classList: {
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
      contains: (name) => classes.has(name),
    },
  };
}

function loadHomepage(links) {
  const stored = new Map();
  const onWindow = {};
  const onDocument = {};
  const window = {
    CSS: { supports: () => true },
    addEventListener: (type, fn) => (onWindow[type] = fn),
  };
  const document = {
    body: { dataset: {} },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: (selector) => (selector === ".project-icon-link" ? links : []),
    addEventListener: (type, fn) => (onDocument[type] = fn),
  };
  const localStorage = {
    getItem: (key) => (stored.has(key) ? stored.get(key) : null),
    setItem: (key, value) => stored.set(key, value),
  };
  vm.runInNewContext(SOURCE, { window, document, localStorage, console });
  onDocument.DOMContentLoaded();
  return { stored, pageshow: (persisted) => onWindow.pageshow({ persisted }) };
}

test("project icons: one visited since is updated when Back restores the homepage", () => {
  const drone = iconLink("drone");
  const star = iconLink("star");
  const page = loadHomepage([drone, star]);
  assert.ok(drone.classList.contains("is-unvisited"));

  // What drone-target.html does through data-mark-visited.
  page.stored.set("projectIconUsed:drone", "1");
  page.pageshow(true);

  assert.ok(drone.classList.contains("is-visited"));
  assert.ok(!drone.classList.contains("is-unvisited"));
  assert.ok(star.classList.contains("is-unvisited"));
});

// A row 200px wide holding one 80px link that starts `left` px from its edge.
function focusInRow(left, focusVisible) {
  const handlers = {};
  const scrolls = [];
  const row = {
    clientWidth: 200,
    scrollWidth: 600,
    scrollLeft: 100,
    scrollTo: (to) => scrolls.push(to.left),
    getBoundingClientRect: () => ({ left: 10 }),
    addEventListener: (type, fn) => (handlers[type] = fn),
  };
  const link = {
    matches: (selector) => selector === ":focus-visible" && focusVisible,
    getBoundingClientRect: () => ({ left: 10 + left, width: 80 }),
  };
  const onDocument = {};
  const document = {
    body: { dataset: {} },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: (selector) => (selector === ".site-nav__menu, .section-nav" ? [row] : []),
    addEventListener: (type, fn) => (onDocument[type] = fn),
  };
  const window = {
    CSS: { supports: () => true },
    addEventListener() {},
    matchMedia: () => ({ matches: true }),
  };
  vm.runInNewContext(SOURCE, { window, document, console });
  onDocument.DOMContentLoaded();
  assert.ok(handlers.focusin, "the row does not listen for focus");
  handlers.focusin({ target: link });
  return scrolls;
}

test("link rows: tabbing to a cut-off link scrolls it clear of the row's edge", () => {
  assert.deepEqual(focusInRow(190, true), [210]); // right edge: 100 + 190 + 80 - 200 + 40
  assert.deepEqual(focusInRow(90, true), [110]); // whole, but under the fade at the edge
  assert.deepEqual(focusInRow(-30, true), [30]); // left edge: 100 - 30 - 40
  assert.deepEqual(focusInRow(60, true), []); // already in view
});

// Scrolling the row on mouse-down would slide the link out from under the
// pointer before the click completed.
test("link rows: a pointer press does not scroll the row", () => {
  assert.deepEqual(focusInRow(190, false), []);
});

// The contact form, with fetch() and the clock under the test's control.
function loadForm({ traps = [] } = {}) {
  const requests = [];
  const timers = new Map();
  let lastTimer = 0;
  const status = { textContent: "If this message stays, the script failed to load." };
  const button = {
    disabled: false,
    attributes: {},
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
  };
  const onForm = {};
  let resets = 0;
  const form = {
    querySelector: (selector) =>
      ({
        ".form-status": status,
        'button[type="submit"]': button,
      })[selector],
    querySelectorAll: (selector) => (selector === ".honeypot" ? traps : []),
    addEventListener: (type, fn) => (onForm[type] = fn),
    reset: () => resets++,
  };
  let now = 1e12; // not 0, or a time measured from the wrong start still looks right
  let correction = 0;
  const onDocument = {};
  const window = {
    CSS: { supports: () => true },
    addEventListener() {},
    clearTimeout: (id) => timers.delete(id),
    setTimeout: (fn, ms) => (timers.set(++lastTimer, { fn, ms }), lastTimer),
  };
  const document = {
    body: { dataset: {} },
    getElementById: (id) => (id === "contact-form" ? form : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (type, fn) => (onDocument[type] = fn),
  };
  const fetch = (url, { signal }) =>
    new Promise((resolve, reject) => {
      requests.push({ url, reply: (ok) => resolve({ ok }), drop: reject });
      signal?.addEventListener("abort", () => reject(signal.reason));
    });
  vm.runInNewContext(SOURCE, {
    window,
    document,
    console,
    fetch,
    AbortController,
    atob,
    FormData: class {},
    performance: { now: () => now },
    Date: { now: () => now + correction },
  });
  onDocument.DOMContentLoaded();
  return {
    requests,
    timers: () => [...timers.values()],
    status,
    button,
    resets: () => resets,
    wait: (ms) => (now += ms),
    correctClock: (ms) => (correction += ms),
    press() {
      let stayed = false;
      onForm.submit({ preventDefault: () => (stayed = true) });
      assert.ok(stayed, "the browser would leave the page for the form service's own");
    },
    type: () => onForm.input?.(),
    settle: () => new Promise((resolve) => setImmediate(resolve)),
  };
}

test("contact form: the warning about a missing script goes once it runs", () => {
  assert.equal(loadForm().status.textContent, "");
});

test("contact form: a sent message is confirmed and clears the form", async () => {
  const page = loadForm();
  page.wait(5000);
  page.press();
  assert.equal(page.status.textContent, "Sending…");
  assert.match(page.requests[0].url, /^https:\/\/formspree\.io\/f\/\w+$/);
  page.requests[0].reply(true);
  await page.settle();
  assert.match(page.status.textContent, /^Sent!/);
  assert.equal(page.resets(), 1);
});

test("contact form: a failed send keeps the message, says so, and can be sent again", async () => {
  for (const fail of [
    (request) => request.reply(false),
    (request) => request.drop(new Error("offline")),
  ]) {
    const page = loadForm();
    page.wait(5000);
    page.press();
    // Really disabling the button would throw keyboard focus off it.
    assert.equal(page.button.disabled, false);
    fail(page.requests[0]);
    await page.settle();
    assert.match(page.status.textContent, /^Send failed/);
    assert.equal(page.resets(), 0);
    page.press();
    assert.equal(page.requests.length, 2);
  }
});

// On a stalled connection a browser can wait for minutes. All that time the form
// said "Sending…" and Send did nothing, and a reload would have lost the message.
test("contact form: a send with no answer gives up and can be sent again", async () => {
  const page = loadForm();
  page.wait(5000);
  page.press();
  const [limit, ...others] = page.timers();
  assert.equal(others.length, 0);
  assert.equal(limit?.ms, 30000);
  limit.fn();
  await page.settle();
  assert.match(page.status.textContent, /^Send failed/);
  assert.equal(page.button.attributes["aria-disabled"], "false");
  assert.equal(page.resets(), 0);
  page.press();
  assert.equal(page.requests.length, 2);
});

// A slow send can take seconds, and a second thought typed meanwhile was erased
// along with the message that had gone.
test("contact form: words typed while a message is sending are kept", async () => {
  const page = loadForm();
  page.wait(5000);
  page.type();
  page.press();
  page.type();
  page.requests[0].reply(true);
  await page.settle();
  assert.equal(page.resets(), 0, "the new words were erased");
  assert.match(page.status.textContent, /^Sent, but without/);
  assert.deepEqual(page.timers(), [], "this has to stay up");

  // They go with the next message, which then clears the form as usual.
  page.press();
  page.requests[1].reply(true);
  await page.settle();
  assert.equal(page.resets(), 1);
});

test("contact form: pressing Send again while sending does not send twice", () => {
  const page = loadForm();
  page.wait(5000);
  page.press();
  page.press();
  assert.equal(page.requests.length, 1);
  assert.equal(page.button.attributes["aria-disabled"], "true");
});

// Chrome's autofill once put the sender's email in both trap fields. The form
// then said "Sent!", erased the message and sent nothing.
test("contact form: a filled trap field holds a message back without losing it", () => {
  for (const filled of [0, 1]) {
    const traps = [{ value: "" }, { value: "" }];
    traps[filled].value = "person@example.com";
    const page = loadForm({ traps });
    page.wait(5000);
    page.press();
    assert.equal(page.requests.length, 0);
    assert.match(page.status.textContent, /^Not sent yet/);
    assert.equal(page.resets(), 0, "the message was erased");
    page.press();
    assert.equal(page.requests.length, 1, "a second press should send it");
  }
});

test("contact form: nothing is sent for an instant submit", () => {
  const instant = loadForm();
  instant.wait(500);
  instant.press();
  assert.equal(instant.requests.length, 0);
  instant.wait(5000);
  instant.press();
  assert.equal(instant.requests.length, 1);
});

// A laptop can correct its clock while the page is open. Set back an hour, every
// press of Send looked too early for the next hour.
test("contact form: a clock set back does not hold a message up", () => {
  const page = loadForm();
  page.wait(5000);
  page.correctClock(-3600000);
  page.press();
  assert.equal(page.requests.length, 1);
});

// Waiting is measured from the page load, and the confirmation is the only
// message that takes itself away.
test("contact form: three seconds is long enough, and only success clears itself", async () => {
  const page = loadForm();
  page.wait(2999);
  page.press();
  assert.equal(page.requests.length, 0);
  assert.match(page.status.textContent, /^Please take a moment/);
  page.wait(1);
  page.press();
  assert.equal(page.requests.length, 1);

  page.requests[0].reply(false);
  await page.settle();
  assert.deepEqual(page.timers(), [], "a failure stays up");
  page.press();
  page.requests[1].reply(true);
  await page.settle();
  const [clear, ...others] = page.timers();
  assert.equal(others.length, 0);
  assert.equal(clear.ms, 6000);
  clear.fn();
  assert.equal(page.status.textContent, "");
});

test("contact form: the wiping of one Sent! never wipes the failure of the next message", async () => {
  const page = loadForm();
  page.wait(5000);
  page.press();
  page.requests[0].reply(true);
  await page.settle();
  page.press();
  page.requests[1].reply(false);
  await page.settle();
  assert.match(page.status.textContent, /^Send failed/);
  assert.deepEqual(page.timers(), []);
});

// ---------------------------------------------------------------
// The rest of site.js, on a page made of stand-in elements
// ---------------------------------------------------------------
function element(attributes = {}, properties = {}) {
  const attrs = new Map(Object.entries(attributes));
  const classes = new Set();
  const listeners = {};
  return {
    dataset: {},
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
      contains: (name) => classes.has(name),
    },
    getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
    hasAttribute: (name) => attrs.has(name),
    setAttribute: (name, value) => attrs.set(name, value),
    removeAttribute: (name) => attrs.delete(name),
    addEventListener: (type, fn) => (listeners[type] = fn),
    fire: (type) => listeners[type](),
    ...properties,
  };
}

/* `all`, `one` and `ids` answer querySelectorAll, querySelector and
   getElementById. frame() runs what was asked for with requestAnimationFrame. */
function openPage({ all = {}, one = {}, ids = {}, body = {}, root = {}, win = {}, globals = {} }) {
  const onWindow = {};
  const onDocument = {};
  const frames = [];
  const stored = new Map();
  const window = {
    location: { href: "https://site.example/page.html", origin: "https://site.example" },
    CSS: { supports: () => true },
    addEventListener: (type, fn) => (onWindow[type] = fn),
    requestAnimationFrame: (fn) => frames.push(fn),
    matchMedia: () => ({ matches: false }),
    ...win,
  };
  const document = {
    body: { dataset: body },
    documentElement: root,
    scrollingElement: root,
    getElementById: (id) => ids[id] || null,
    querySelector: (selector) => one[selector] || null,
    querySelectorAll: (selector) => all[selector] || [],
    addEventListener: (type, fn) => (onDocument[type] = fn),
  };
  const localStorage = {
    getItem: (key) => (stored.has(key) ? stored.get(key) : null),
    setItem: (key, value) => stored.set(key, value),
  };
  vm.runInNewContext(SOURCE, { window, document, localStorage, console, URL, ...globals });
  onDocument.DOMContentLoaded();
  return {
    window,
    stored,
    fire: (type) => onWindow[type](),
    fireOnDocument: (type) => onDocument[type](),
    frame() {
      const due = frames.splice(0);
      due.forEach((fn) => fn());
      return due.length;
    },
  };
}

test("links: other sites open in a new tab that cannot reach back, and nothing else does", () => {
  const link = (attributes) => element(attributes);
  const external = link({ href: "https://elsewhere.example/a" });
  const labelled = link({ href: "https://elsewhere.example/b", rel: "me noopener" });
  const untouched = [
    link({ href: "resume.html" }),
    link({ href: "https://site.example/cv.html" }),
    link({ href: "#contact" }),
    link({ href: "mailto:someone@example.org" }),
    link({ href: "tel:+15550100" }),
    link({ href: "https://elsewhere.example/c", download: "" }),
    link({ href: "https://elsewhere.example/d", target: "_self" }),
  ];
  openPage({ all: { "a[href]": [external, labelled, ...untouched] } });

  assert.equal(external.getAttribute("target"), "_blank");
  assert.equal(external.getAttribute("rel"), "noopener noreferrer");
  assert.equal(labelled.getAttribute("target"), "_blank");
  assert.equal(labelled.getAttribute("rel"), "me noopener noreferrer");
  for (const a of untouched) {
    assert.notEqual(a.getAttribute("target"), "_blank", a.getAttribute("href"));
    assert.equal(a.getAttribute("rel"), null, a.getAttribute("href"));
  }
});

async function showStats(reply) {
  const known = element({ "data-kaggle-dataset": "someone/images" });
  const unknown = element({ "data-kaggle-dataset": "someone/gone" });
  const page = openPage({
    all: { ".kaggle-stats[data-kaggle-dataset]": [known, unknown] },
    globals: { fetch: reply },
  });
  assert.equal(known.textContent, "Loading stats…");
  await new Promise((resolve) => setImmediate(resolve));
  return { known, unknown, page };
}

test("Kaggle stats: counts are shortened on screen and spelled out for screen readers", async () => {
  const datasets = { "someone/images": { totalViews: 1345, totalDownloads: 982 } };
  const { known, unknown } = await showStats(async (url) => {
    assert.match(url, /^data\/kaggle_stats\.json\?ts=\d+$/);
    return { ok: true, json: async () => ({ datasets }) };
  });
  assert.equal(known.textContent, "👁 1.3K • ⬇ 982");
  assert.equal(known.getAttribute("role"), "img");
  assert.equal(known.getAttribute("aria-label"), "Kaggle: 1345 views, 982 downloads");
  assert.equal(unknown.textContent, "Stats unavailable");
});

// Half an answer used to be read out as "1345 views, 0 downloads".
test("Kaggle stats: a missing count is never made up", async () => {
  const half = { totalViews: 1345, totalDownloads: null };
  for (const item of [{ totalViews: 1345 }, { totalDownloads: 982 }, half, {}]) {
    const datasets = { "someone/images": item };
    const { known } = await showStats(async () => ({ ok: true, json: async () => ({ datasets }) }));
    assert.equal(known.textContent, "Stats unavailable");
    assert.equal(known.getAttribute("aria-label"), null);
  }
});

test("Kaggle stats: a file that is missing or unreadable says so instead of loading forever", async () => {
  for (const reply of [
    async () => ({ ok: false, json: async () => ({}) }),
    async () => ({ ok: true, json: async () => JSON.parse("<!doctype html>") }),
    async () => ({ ok: true, json: async () => null }),
    async () => {
      throw new Error("offline");
    },
  ]) {
    const { known } = await showStats(reply);
    assert.equal(known.textContent, "Stats unavailable");
  }
});

/* A project page 2000px tall in an 800px window. The section row starts 200px
   down and sticks under the 60px site header; the sections start at 300, 900
   and 1500, so the last can never scroll up as far as the row. A jump to a
   section stops with it 68 + 52 = 120px down the window. */
function openProjectPage(clientHeight = 800, rowWidth = 400, row = ".section-nav") {
  const root = { scrollTop: 0, clientHeight, scrollHeight: 2000 };
  const slides = [];
  const rect = (top, height = 0) => ({ left: 0, width: 80, top, bottom: top + height });
  const links = ["one", "two", "three"].map((id, i) =>
    element({ href: `#${id}` }, { getBoundingClientRect: () => ({ ...rect(0), left: i * 200 }) }),
  );
  const section = (top) => ({ getBoundingClientRect: () => rect(top - root.scrollTop) });
  const nav = element(
    {},
    {
      clientWidth: 400,
      scrollWidth: rowWidth,
      scrollLeft: 0,
      scrollTo: (to) => slides.push(to.left),
      querySelectorAll: () => links,
      getBoundingClientRect: () => rect(Math.max(60, 200 - root.scrollTop), 40),
    },
  );
  const page = openPage({
    root,
    one: { [row]: nav, ".site-nav": { getBoundingClientRect: () => rect(0, 60) } },
    ids: { one: section(300), two: section(900), three: section(1500) },
    win: {
      getComputedStyle: (el) =>
        el === root ? { scrollPaddingTop: "68px" } : { scrollMarginTop: "52px" },
    },
  });
  return {
    nav,
    page,
    slides,
    scrollTo(y, tell = () => page.fire("scroll")) {
      root.scrollTop = y;
      tell();
      page.frame();
    },
    current() {
      const marked = links.filter((a) => a.getAttribute("aria-current") === "location");
      const styled = links.filter((a) => a.classList.contains("is-current"));
      assert.equal(marked.length, 1);
      assert.equal(styled[0], marked[0]);
      assert.equal(styled.length, 1);
      return marked[0].getAttribute("href");
    },
  };
}

test("section row: the section being read is marked, and the last one at the page's end", () => {
  const { scrollTo, current } = openProjectPage();
  assert.equal(current(), "#one");
  // The reading line is 2px under where a jump leaves a section: 120 + 2.
  for (const [y, section] of [
    [777, "#one"],
    [778, "#two"],
    [1197, "#two"],
    [1198, "#three"],
    [1200, "#three"],
    [0, "#one"],
  ]) {
    scrollTo(y);
    assert.equal(current(), section, `scrolled to ${y}`);
  }
});

// The homepage has no section row: its sections are what the site menu lists.
test("homepage menu: the section being read is marked there", () => {
  const { scrollTo, current } = openProjectPage(800, 400, ".site-nav__menu");
  assert.equal(current(), "#one");
  scrollTo(900);
  assert.equal(current(), "#two");
  scrollTo(1200);
  assert.equal(current(), "#three");
});

test("section row: a jump to a section marks that one, not the one before it", () => {
  const { scrollTo, current } = openProjectPage();
  scrollTo(900 - 120);
  assert.equal(current(), "#two");
  scrollTo(900 - 120.5); // browsers stop on part of a pixel
  assert.equal(current(), "#two");
});

// In a tall window the last sections are all on screen at once, and a jump to
// one of them cannot bring it up to the row.
test("section row: at the page's end the section jumped to is marked", () => {
  const { page, scrollTo, current } = openProjectPage(1500);
  scrollTo(500);
  assert.equal(current(), "#three", "scrolled there by hand");
  const jumpTo = (hash) => {
    page.window.location.hash = hash;
    page.fire("hashchange");
    page.frame();
  };
  jumpTo("#two");
  assert.equal(current(), "#two");
  jumpTo("#three");
  assert.equal(current(), "#three");
});

test("section row: a page that fits its window starts on the first section", () => {
  assert.equal(openProjectPage(2000).current(), "#one");
});

// On a phone the row is wider than the screen, so the lit pill can be out of sight.
test("section row: the marked link is slid into view once, not on every scroll", () => {
  const { scrollTo, slides } = openProjectPage(800, 600);
  slides.length = 0; // the first link, on load
  scrollTo(800);
  assert.deepEqual(slides, [], "the second link is in view already");
  scrollTo(1198);
  assert.deepEqual(slides, [120]); // its right edge, 480, less 400, plus 40 to spare
  scrollTo(1200);
  assert.deepEqual(slides, [120]);

  assert.deepEqual(openProjectPage(800, 400).slides, [], "a row that fits stays put");
});

test("section row: it follows a page scrolled inside <html>, and a turned phone", () => {
  const { page, scrollTo, current } = openProjectPage();
  scrollTo(800, () => page.fireOnDocument("scroll"));
  assert.equal(current(), "#two");
  scrollTo(1198, () => page.fire("resize"));
  assert.equal(current(), "#three");
});

test("section row: its backing shows only once it is stuck under the header", () => {
  const { nav, page, scrollTo } = openProjectPage();
  assert.ok(nav.classList.contains("is-unpinned"));
  assert.ok(!nav.classList.contains("has-spy"), "no fade while the page is still settling");
  page.frame();
  assert.ok(nav.classList.contains("has-spy"));
  scrollTo(138);
  assert.ok(nav.classList.contains("is-unpinned"));
  scrollTo(139); // within a pixel of the header: rounding, not a gap
  assert.ok(!nav.classList.contains("is-unpinned"));
});

test("scrolling: many scroll events before a frame do the work once", () => {
  const { page } = openProjectPage();
  page.frame();
  page.fire("scroll");
  page.fire("scroll");
  page.fire("scroll");
  assert.equal(page.frame(), 1);
  page.fire("scroll");
  assert.equal(page.frame(), 1, "and the next scroll is not ignored");
});

test("wide tables: a table that scrolls sideways can be reached by keyboard, others cannot", () => {
  const table = (scrollWidth) =>
    element({ "data-region-label": "Accuracy by class" }, { clientWidth: 300, scrollWidth });
  const wide = table(302);
  const fits = table(301); // a pixel over is rounding
  const page = openPage({ all: { ".results-tableWrap[data-region-label]": [wide, fits] } });
  assert.equal(wide.getAttribute("tabindex"), "0");
  assert.equal(wide.getAttribute("role"), "region");
  assert.equal(wide.getAttribute("aria-label"), "Accuracy by class");
  for (const name of ["tabindex", "role", "aria-label"])
    assert.equal(fits.getAttribute(name), null);

  wide.clientWidth = 600;
  fits.clientWidth = 200;
  page.fire("resize");
  page.fire("resize");
  assert.equal(page.frame(), 1);
  for (const name of ["tabindex", "role", "aria-label"])
    assert.equal(wide.getAttribute(name), null);
  assert.equal(fits.getAttribute("tabindex"), "0");

  fits.clientWidth = 300;
  page.fire("resize");
  assert.equal(page.frame(), 1, "and the next resize is not ignored");
  assert.equal(fits.getAttribute("tabindex"), null);
});

test("project icons: a project's page marks that project visited, and no other page marks one", () => {
  const { stored } = openPage({ body: { markVisited: "star" } });
  assert.deepEqual([...stored], [["projectIconUsed:star", "1"]]);
  assert.equal(openPage({}).stored.size, 0);
});

// Older Safari and Firefox have no scroll-driven animations, so site.js moves the sky there.
function openSky({ native = false, reduced = false, scrollHeight = 3000 } = {}) {
  const sky = [];
  const motion = {
    matches: reduced,
    addEventListener: (type, fn) => (motion.change = fn),
  };
  const page = openPage({
    root: {
      clientHeight: 1000,
      scrollHeight,
      style: {
        setProperty: (name, value) => sky.push(`${name}: ${value}`),
        removeProperty: (name) => sky.push(`${name} removed`),
      },
    },
    win: { scrollY: 0, CSS: { supports: () => native }, matchMedia: () => motion },
  });
  return {
    sky,
    page,
    scrollTo(y) {
      page.window.scrollY = y;
      page.fire("scroll");
      page.frame();
      return sky.at(-1);
    },
    setReduced(on) {
      motion.matches = on;
      motion.change();
      page.frame();
    },
  };
}

// Browsers that block site data throw as soon as localStorage is touched.
test("project icons: with storage blocked they stay new, and nothing breaks", () => {
  const blocked = () => {
    throw new Error("storage is blocked");
  };
  const errors = [];
  const icon = element({}, { dataset: { project: "drone" } });
  openPage({
    all: { ".project-icon-link": [icon] },
    body: { markVisited: "drone" },
    globals: {
      localStorage: { getItem: blocked, setItem: blocked },
      console: { error: (e) => errors.push(e.message) },
    },
  });
  assert.ok(icon.classList.contains("is-unvisited"));
  assert.deepEqual(errors, []);
});

// site.js is on every page, and most pages have only some of what it looks for.
test("a page with nothing for site.js to do loads without an error", () => {
  const errors = [];
  openPage({ globals: { console: { error: (e) => errors.push(e.message) } } });
  assert.deepEqual(errors, []);
});

test("sky: without scroll-driven animations, the script reports how far down the page is", () => {
  const { sky, scrollTo } = openSky();
  assert.equal(sky.join(), "--sky-scroll: 0.000");
  assert.equal(scrollTo(500), "--sky-scroll: 0.250");
  assert.equal(scrollTo(2000), "--sky-scroll: 1.000");
  assert.equal(scrollTo(2300), "--sky-scroll: 1.000", "rubber-band scrolling past the end");
  assert.equal(scrollTo(-80), "--sky-scroll: 0.000", "and past the top");

  const writes = sky.length;
  scrollTo(0.5);
  assert.equal(sky.length, writes, "a move too small to see is not written");

  assert.equal(openSky({ scrollHeight: 1000 }).sky.join(), "--sky-scroll: 0.000");
});

test("sky: many scroll events before a frame do the work once", () => {
  const { page } = openSky();
  page.frame();
  page.fire("scroll");
  page.fire("scroll");
  assert.equal(page.frame(), 1);
  page.fire("scroll");
  assert.equal(page.frame(), 1, "and the next scroll is not ignored");
});

test("sky: it holds still for reduced motion, and where the browser moves it itself", () => {
  const native = openSky({ native: true });
  assert.equal(native.sky.length, 0);

  const still = openSky({ reduced: true });
  still.scrollTo(500);
  assert.equal(still.sky.length, 0);

  const { sky, scrollTo, setReduced } = openSky();
  scrollTo(500);
  setReduced(true);
  assert.equal(sky.at(-1), "--sky-scroll removed");
  setReduced(false);
  assert.equal(sky.at(-1), "--sky-scroll: 0.250");
});
