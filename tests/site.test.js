/* tests/site.test.js — site.js run against a stand-in DOM. Covers two things no
   page load shows: the homepage coming back from the browser's back/forward
   cache, which runs no DOMContentLoaded handler, and keyboard focus landing on
   a link that has scrolled out of its row.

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
