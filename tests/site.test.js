/* tests/site.test.js — site.js run against a stand-in DOM. Covers the homepage
   coming back from the browser's back/forward cache, which no page load, and
   so no DOMContentLoaded handler, ever sees.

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
