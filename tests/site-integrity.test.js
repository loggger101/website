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
   - no stylesheet removes a focus outline outright;
   - links on a page that read the same go to the same place;
   - every box that scrolls on screen is opened up, or left out, in print;
   - figures a page states more than once, or counts from this repo, agree.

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

// The project figures are refreshed by hand, and a headline number is easy to
// update without the table it sums, or the other way round.
test("figures a page repeats agree with each other and with the repo", () => {
  const metric = (page, label) => {
    const m = new RegExp(`metric__value">([^<]+)</span>\\s*<span class="metric__label">${label}`);
    const found = m.exec(html[page]);
    assert.ok(found, `${page} has no "${label}" figure`);
    return Number(found[1].replace(/[,%M]/g, ""));
  };
  const column = (page, index) =>
    [...html[page].matchAll(/<tr>([\s\S]*?)<\/tr>/g)]
      .map((row) => [...row[1].matchAll(/<td>([\s\S]*?)<\/td>/g)].map((cell) => cell[1]))
      .filter((cells) => cells.length)
      .map((cells) => Number(cells[index].replace(/,/g, "")));
  const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);

  const rows = column("spacecost.html", 1);
  assert.equal(metric("spacecost.html", "Reference tables"), rows.length);
  assert.equal(metric("spacecost.html", "Rows, each cited"), sum(rows));

  const tiers = column("general-research.html", 2);
  assert.equal(metric("general-research.html", "Sources registered"), sum(tiers));

  const release = /\(([\d,]+) bodies, ([\d,]+) with a measured diameter/.exec(
    html["asteroid-catalog.html"],
  );
  assert.ok(release, "asteroid-catalog.html does not state its release's counts");
  const [bodies, measured] = release.slice(1).map((n) => Number(n.replace(/,/g, "")));
  const share = ((100 * measured) / bodies).toFixed(1);
  assert.equal(
    metric("asteroid-catalog.html", "Asteroids, one row each"),
    +(bodies / 1e6).toFixed(2),
  );
  assert.equal(metric("asteroid-catalog.html", "With a measured diameter"), Number(share));

  const words = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
  ];
  const workflows = fs.readdirSync(path.join(ROOT, ".github", "workflows")).length;
  const modules = fs.readdirSync(path.join(ROOT, "css")).length;
  assert.equal(metric("portfolio-website.html", "GitHub Actions"), workflows);
  assert.match(html["portfolio-website.html"], new RegExp(`split into ${words[modules]} modules`));

  // The paper page: its label table, its headline figures and the homepage card.
  const labels = [
    ...html["asteroid-belt.html"].matchAll(/<td>([\d,]+)<\/td>\s*<td>(Yes|No)<\/td>/g),
  ];
  assert.equal(labels.length, 3, "asteroid-belt.html should list three sources of labels");
  const counts = labels.map((row) => Number(row[1].replace(/,/g, "")));
  assert.equal(metric("asteroid-belt.html", "Classified asteroids"), counts[0]);
  const assumed = Math.round((100 * counts[2]) / sum(counts));
  assert.match(html["asteroid-belt.html"], new RegExp(`They are ${assumed}% of the main belt`));
  const figure = (label) =>
    new RegExp(`metric__value">([^<]+)</span>\\s*<span class="metric__label">${label}`).exec(
      html["asteroid-belt.html"],
    )[1];
  const card = html["index.html"]
    .split('project-card--rose">')[1]
    .split("</li>")[0]
    .replace(/\s+/g, " ");
  assert.ok(card.includes(`${figure("Classified asteroids")} classified asteroids`));
  assert.ok(
    card.includes(
      `from ${figure("S/C crossover, uncorrected")} to ${figure("S/C crossover, corrected")}`,
    ),
  );
});

// Adding a project touches its page, its homepage card and its neighbours, and a
// half-done one looks fine until somebody follows the links in order.
test("homepage cards agree with their pages, and next links follow the grids", () => {
  const CARD =
    /project-card--(?!enhanced)([a-z]+)">\s*<a[^>]*?href="([^"]+)"[\s\S]*?data-project="([^"]+)"/g;
  const grids = html["index.html"]
    .split('<ul class="mini-projects-grid"')
    .map((half) =>
      [...half.matchAll(CARD)].map(([, accent, page, slug]) => ({ accent, page, slug })),
    );
  assert.equal(grids.length, 2, "index.html should have a main grid and a mini grid");
  const css = fs.readFileSync(path.join(ROOT, "css", "_project-pages.css"), "utf8");
  const listed = [];

  for (const cards of grids) {
    cards.forEach(({ accent, page, slug }, i) => {
      listed.push(page);
      const body = /<body[^>]*>/.exec(html[page])[0];
      assert.ok(body.includes(`data-mark-visited="${slug}"`), `${page} is not marked "${slug}"`);
      assert.ok(body.includes(`project-page--${accent}"`), `${page} does not use ${accent}`);
      assert.ok(css.includes(`.project-page--${accent} {`), `no page accent for ${accent}`);
      const next = /next-project__card" href="([^"]+)"/.exec(html[page])[1];
      assert.equal(
        next,
        cards[(i + 1) % cards.length].page,
        `${page} links to the wrong next page`,
      );
    });
  }

  const pages = Object.keys(html).filter((page) => html[page].includes("data-mark-visited="));
  assert.deepEqual(listed.sort(), pages.sort(), "every project page needs one homepage card");
});

// Search results cut a title near 60 characters and a description near 160, so
// whatever comes after that, often the finding itself, is never read.
test("search results can show every title and description whole", () => {
  const seen = new Map();
  for (const page of pages) {
    const title = /<title>([^<]*)<\/title>/.exec(html[page])[1].trim();
    const description = /<meta\s+name="description"\s+content="([^"]*)"/.exec(html[page])[1];
    const lengths = [title, description].map((text) => text.replace(/&\w+;/g, "&").length);
    assert.ok(lengths[0] > 0 && lengths[0] <= 60, `${page}: title is ${lengths[0]} characters`);
    assert.ok(lengths[1] > 0 && lengths[1] <= 160, `${page}: description is ${lengths[1]}`);
    for (const text of [title, description]) {
      assert.ok(!seen.has(text), `${page} and ${seen.get(text)} share "${text}"`);
      seen.set(text, page);
    }
  }
});

// Paper does not scroll. The source viewers printed 15 of blackjack.py's 275
// lines, because the print sheet left them as 480px scroll boxes.
test("no scroll box cuts its content off in print", () => {
  const rulesIn = (css) =>
    [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      selectors: m[1].split(",").map((selector) => selector.trim()),
      body: m[2],
    }));
  const sheets = fs.readdirSync(path.join(ROOT, "css")).filter((f) => f !== "_print.css");

  const scrolling = sheets.flatMap((sheet) =>
    rulesIn(read(`css/${sheet}`))
      .filter((rule) => /overflow(-[xy])?:\s*(auto|scroll)/.test(rule.body))
      .flatMap((rule) => rule.selectors),
  );
  assert.ok(scrolling.length > 0, "no scroll boxes found: has the CSS moved?");

  const handled = new Set(
    rulesIn(read("css/_print.css"))
      .filter((rule) => /overflow:\s*visible|display:\s*none/.test(rule.body))
      .flatMap((rule) => rule.selectors),
  );
  const cutOff = scrolling.filter(
    (selector) =>
      !handled.has(selector) && !(selector === ".site-nav__menu" && handled.has(".site-nav")),
  );
  assert.deepEqual(cutOff, [], "scroll boxes css/_print.css neither opens nor hides");
});

// Screen readers can list a page's links on their own, away from the cards they
// sit in. There, three links called "Kaggle" are a guess.
test("links on a page that read the same go to the same place", () => {
  let checked = 0;
  for (const page of pages) {
    const places = new Map();
    for (const [, attributes, content] of html[page].matchAll(/<a\s([^>]*)>([\s\S]*?)<\/a\s*>/g)) {
      // The hover panels repeat their card's links, hidden from screen readers.
      if (/tabindex="-1"/.test(attributes)) continue;
      const text = content
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const label = /aria-label="([^"]*)"/.exec(attributes)?.[1];
      // Voice control finds a link by the words shown on it.
      if (label && !content.includes("<")) {
        assert.ok(label.startsWith(text), `${page}: "${label}" should start "${text}"`);
      }
      const name = label || text;
      if (!places.has(name)) places.set(name, new Set());
      places.get(name).add(/href="([^"]*)"/.exec(attributes)[1]);
      checked += 1;
    }
    for (const [name, hrefs] of places) {
      assert.equal(hrefs.size, 1, `${page}: "${name}" leads to ${[...hrefs].join(" and ")}`);
    }
  }
  assert.ok(checked > 100, `only ${checked} links found: has the markup changed?`);
});
