/* tests/site-integrity.test.js: the pages hang together.

   Codifies the checks every "full pass over the pages" audit used to run by
   hand, so they hold between audits too:

   - every local href / src / poster / srcset, and every og:image or
     twitter:image, points at a file that exists in the repo;
   - every #fragment, same-page or cross-page, names an id on the target page;
   - no page repeats an id (a duplicate makes anchors land on the first copy);
   - sitemap.xml lists exactly the pages that exist (all but 404.html), and
     each page's <link rel="canonical"> is the URL the sitemap gives it;
   - every page carries the same security policy and pinned analytics tag;
   - every workflow that pushes commits has the Tests workflow run after it;
   - no stylesheet removes a focus outline outright.

   Adding a project page touches the homepage grid, the "Next project" chain
   and the sitemap; this is what notices when one of those is missed.

   Run with: `node --test tests/*.test.js` */

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

/* CNAME is what GitHub Pages serves the site under, so it is the one place
   the origin is spelled out. Absolute URLs on it are checked like local ones. */
const SITE = `https://${read("CNAME").trim()}/`;

const pages = fs
  .readdirSync(ROOT)
  .filter((f) => f.endsWith(".html"))
  .sort();
const html = Object.fromEntries(pages.map((p) => [p, read(p)]));

const idsOf = (source) => [...source.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const ids = Object.fromEntries(pages.map((p) => [p, new Set(idsOf(html[p]))]));

/* Every URL a page asks the browser to follow or fetch. */
function referencesIn(source) {
  const refs = [];
  for (const m of source.matchAll(/\s(href|src|poster)="([^"]*)"/g)) refs.push(m[2]);
  for (const m of source.matchAll(/\ssrcset="([^"]*)"/g)) {
    for (const candidate of m[1].split(",")) refs.push(candidate.trim().split(/\s+/)[0]);
  }
  for (const m of source.matchAll(
    /<meta\s[^>]*(?:property|name)="(?:og:image|twitter:image)"[^>]*\scontent="([^"]+)"/g,
  )) {
    refs.push(m[1]);
  }
  return refs.filter(Boolean);
}

/* Map a reference to { file, fragment } inside the repo, or null when it
   leaves the site (another origin, mailto:, tel:, data:, ...). Every page
   sits at the repo root, so relative and root-absolute paths resolve alike. */
function resolve(ref, fromPage) {
  let url = ref;
  if (url.startsWith(SITE)) url = "/" + url.slice(SITE.length);
  else if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(url)) return null;

  const hash = url.indexOf("#");
  const fragment = hash === -1 ? "" : decodeURIComponent(url.slice(hash + 1));
  let file = (hash === -1 ? url : url.slice(0, hash)).split("?")[0];

  if (file === "") return { file: fromPage, fragment };
  file = decodeURIComponent(file.replace(/^\//, ""));
  if (file === "" || file.endsWith("/")) file += "index.html";
  return { file, fragment };
}

for (const page of pages) {
  test(`integrity: ${page} has no duplicate ids`, () => {
    const all = idsOf(html[page]);
    const dupes = [...new Set(all.filter((id, i) => all.indexOf(id) !== i))];
    assert.deepEqual(dupes, [], `${page} repeats ids: ${dupes.join(", ")}`);
  });

  test(`integrity: ${page} links only to files and anchors that exist`, () => {
    const broken = [];
    for (const ref of referencesIn(html[page])) {
      const target = resolve(ref, page);
      if (!target) continue;
      if (!fs.existsSync(path.join(ROOT, target.file))) {
        broken.push(`${ref} (no file ${target.file})`);
      } else if (target.fragment && target.file.endsWith(".html")) {
        if (!ids[target.file]?.has(target.fragment)) {
          broken.push(`${ref} (no id="${target.fragment}" in ${target.file})`);
        }
      }
    }
    assert.deepEqual(broken, [], `${page} has broken references:\n  ${broken.join("\n  ")}`);
  });
}

test("integrity: sitemap.xml lists every page, and only those", () => {
  const locs = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  const files = locs.map((loc) => {
    assert.ok(loc.startsWith(SITE), `sitemap <loc> ${loc} is not under ${SITE}`);
    return loc.slice(SITE.length) || "index.html";
  });
  assert.deepEqual(
    [...files].sort(),
    pages.filter((p) => p !== "404.html"),
  );
});

test("integrity: each page's canonical URL is its sitemap URL", () => {
  const locs = new Set(
    [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()),
  );
  for (const page of pages.filter((p) => p !== "404.html")) {
    const canonical = html[page].match(/<link\s[^>]*rel="canonical"[^>]*\shref="([^"]+)"/);
    assert.ok(canonical, `${page} has no <link rel="canonical">`);
    const expected = page === "index.html" ? SITE : SITE + page;
    assert.equal(canonical[1], expected, `${page} canonical`);
    assert.ok(locs.has(expected), `${expected} is missing from sitemap.xml`);
  }
});

/* The policy and the analytics tag are copied into every page, so one page
   edited alone would drift. The version in the URL matters too: count.js itself
   is updated in place, and a changed file fails its integrity check, which
   stops the counting without any visible error. */
test("integrity: every page has the same CSP and version-pinned analytics tag", () => {
  const seen = new Map();
  for (const page of pages) {
    const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html[page]);
    const tag = /<script[^>]*data-goatcounter[^>]*>/.exec(html[page]);
    assert.ok(csp && tag, `${page} is missing its CSP or analytics tag`);
    assert.match(tag[0], /src="https:\/\/gc\.zgo\.at\/count\.v\d+\.js"/, page);
    assert.match(tag[0], /integrity="sha384-/, page);
    const key = csp[1] + tag[0].replace(/\s+/g, " ");
    seen.set(key, [...(seen.get(key) || []), page]);
  }
  assert.equal(seen.size, 1, `pages disagree: ${JSON.stringify([...seen.values()])}`);
});

// A commit pushed with the Actions token starts no push-triggered workflow, so
// a bot missing from the Tests workflow's workflow_run list commits untested.
test("every workflow that pushes commits is followed by the Tests workflow", () => {
  const dir = path.join(ROOT, ".github", "workflows");
  const read = (file) => fs.readFileSync(path.join(dir, file), "utf8");
  const followed = /workflow_run:\s+workflows:\s+((?:- .+\s+)+)/.exec(read("test.yml"));
  assert.ok(followed, "test.yml has no workflow_run trigger");
  const names = [...followed[1].matchAll(/- "(.+)"/g)].map((m) => m[1]);

  const bots = fs
    .readdirSync(dir)
    .filter((file) => /^\s+git push\b/m.test(read(file)))
    .map((file) => /^name: (.+?)\s*$/m.exec(read(file))[1]);
  assert.ok(bots.length > 0, "found no workflow that pushes");
  assert.deepEqual(names.sort(), bots.sort());
});

// High-contrast modes drop box-shadows and flatten border colours, so a focus
// style built from those alone vanishes there. A transparent outline costs
// nothing normally and is painted in the system colour in those modes.
test("no stylesheet removes a focus outline outright", () => {
  for (const file of fs.readdirSync(path.join(ROOT, "css"))) {
    const css = read(`css/${file}`).replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(css, /outline(-style)?:\s*(none|0)\s*[;}]/, `css/${file}`);
  }
});
