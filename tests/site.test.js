/* tests/site.test.js — site.js run against a stand-in DOM. Covers three things no
   page load shows: the homepage coming back from the browser's back/forward
   cache, which runs no DOMContentLoaded handler; keyboard focus landing on a
   link that has scrolled out of its row; and the contact form, which must not be
   tried against the real endpoint.

   Run with: `node --test tests/*.test.js`
   No npm install needed — this uses Node's built-in test runner. */

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "..", "site.js"), "utf8");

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
  assert.deepEqual(focusInRow(-30, true), [30]); // left edge: 100 - 30 - 40
  assert.deepEqual(focusInRow(60, true), []); // already in view
});

// Scrolling the row on mouse-down would slide the link out from under the
// pointer before the click completed.
test("link rows: a pointer press does not scroll the row", () => {
  assert.deepEqual(focusInRow(190, false), []);
});

// The contact form, with fetch() and the clock under the test's control.
function loadForm({ trap = "" } = {}) {
  const requests = [];
  const status = { textContent: "" };
  const button = {
    disabled: false,
    attributes: {},
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
  };
  let submit;
  let resets = 0;
  const form = {
    querySelector: (selector) =>
      ({
        ".form-status": status,
        'button[type="submit"]': button,
        '[name="url"]': { value: trap },
      })[selector],
    addEventListener: (type, fn) => (submit = fn),
    reset: () => resets++,
  };
  let now = 0;
  const onDocument = {};
  const window = {
    CSS: { supports: () => true },
    addEventListener() {},
    clearTimeout() {},
    setTimeout: () => 1,
  };
  const document = {
    body: { dataset: {} },
    getElementById: (id) => (id === "contact-form" ? form : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (type, fn) => (onDocument[type] = fn),
  };
  const fetch = (url) =>
    new Promise((resolve, reject) =>
      requests.push({ url, reply: (ok) => resolve({ ok }), drop: reject }),
    );
  vm.runInNewContext(SOURCE, {
    window,
    document,
    console,
    fetch,
    atob,
    FormData: class {},
    Date: { now: () => now },
  });
  onDocument.DOMContentLoaded();
  return {
    requests,
    status,
    button,
    resets: () => resets,
    wait: (ms) => (now += ms),
    press: () => submit({ preventDefault() {} }),
    settle: () => new Promise((resolve) => setImmediate(resolve)),
  };
}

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

test("contact form: pressing Send again while sending does not send twice", () => {
  const page = loadForm();
  page.wait(5000);
  page.press();
  page.press();
  assert.equal(page.requests.length, 1);
  assert.equal(page.button.attributes["aria-disabled"], "true");
});

test("contact form: nothing is sent for a filled trap field or an instant submit", () => {
  const trapped = loadForm({ trap: "https://spam.example" });
  trapped.wait(5000);
  trapped.press();
  assert.equal(trapped.requests.length, 0);

  const instant = loadForm();
  instant.wait(500);
  instant.press();
  assert.equal(instant.requests.length, 0);
  instant.wait(5000);
  instant.press();
  assert.equal(instant.requests.length, 1);
});
