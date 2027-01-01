/* tests/site-integrity.test.js: the pages hang together.

   Codifies the checks every "full pass over the pages" audit used to run by
   hand, so they hold between audits too. README lists them under Tests.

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
  // The workflow corrects a date that is there, but passes over an entry with none.
  for (const [entry] of read("sitemap.xml").matchAll(/<url>[^]*?<\/url>/g))
    assert.match(entry, /<lastmod>\d{4}-\d\d-\d\d<\/lastmod>/, "no <lastmod> for the workflow");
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

// A card's link is its band, with an ::after stretched over the rest. Each of these
// on the band makes it the box the ::after is measured from, and the lower half of
// the card stops working. A filter on hover did it only under the pointer.
test("the whole of a homepage card opens its project", () => {
  const css = read("css/_homepage-cards.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selectors, body]) => ({
    selectors: selectors.split(",").map((s) => s.trim()),
    body,
  }));
  for (const band of [".project-card__media", ".mini-project-card__media"]) {
    const stretched = rules.find((rule) => rule.selectors.includes(`${band}::after`));
    assert.match(stretched?.body ?? "", /position: absolute;\s*inset: 0;/, band);
    for (const { selectors, body } of rules) {
      if (!selectors.some((s) => s.replace(/:(hover|focus-visible|focus)$/, "").endsWith(band)))
        continue;
      assert.doesNotMatch(
        body,
        /(^|[\s;])(position|transform|translate|scale|rotate|perspective|filter|backdrop-filter|contain|will-change):/,
        selectors.join(", "),
      );
    }
  }
});

// The project figures are refreshed by hand, and a headline number is easy to
// update without the table it sums, or the other way round.
test("figures a page repeats agree with each other and with the repo", () => {
  const figure = (page, label) => {
    const m = new RegExp(`metric__value">([^<]+)</span>\\s*<span class="metric__label">${label}`);
    const found = m.exec(html[page]);
    assert.ok(found, `${page} has no "${label}" figure`);
    return found[1];
  };
  const metric = (page, label) => Number(figure(page, label).replace(/[,%M]/g, ""));
  const column = (page, index) =>
    [...html[page].matchAll(/<tr>([\s\S]*?)<\/tr>/g)]
      .map((row) => [...row[1].matchAll(/<td>([\s\S]*?)<\/td>/g)].map((cell) => cell[1]))
      .filter((cells) => cells.length > index)
      .map((cells) => Number(cells[index].replace(/,/g, "")));
  const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);

  // "At a glance" and the results further down give some figures twice.
  for (const page of pages) {
    const given = {};
    const all = /metric__value">([^<]+)<\/span>\s*<span class="metric__label">([^<]+)/g;
    for (const [, value, label] of html[page].matchAll(all)) {
      given[label] ??= value;
      assert.equal(value, given[label], `${page} gives two figures for "${label}"`);
    }
  }

  const rows = column("spacecost.html", 1);
  const rowCount = (table) =>
    Number(new RegExp(`<td>${table}</td>\\s*<td>(\\d+)</td>`).exec(html["spacecost.html"])[1]);
  assert.equal(metric("spacecost.html", "Reference tables"), rows.length);
  assert.equal(metric("spacecost.html", "Rows, each cited"), sum(rows));
  assert.equal(metric("spacecost.html", "Launch vehicles priced"), rowCount("Launch vehicles"));
  assert.equal(metric("spacecost.html", "Destinations"), rowCount("Environments"));

  const tiers = column("general-research.html", 2);
  assert.equal(metric("general-research.html", "Sources registered"), sum(tiers));
  const library = html["general-research.html"].replace(/\s+/g, " ");
  assert.match(
    library,
    new RegExp(`${figure("general-research.html", "Research domains")} domains`),
  );
  const round = figure("general-research.html", "Research rounds");
  assert.ok(library.includes(`as of research round ${round}.`), "general-research.html: round");

  // The two classifiers: classes are table rows, and images are what the tables add up to.
  const tables = (page) =>
    [...html[page].matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map((m) => m[1].match(/<tr>/g).length);
  assert.equal(
    figure("drone-target.html", "Fine / coarse classes"),
    tables("drone-target.html").join(" / "),
  );
  const [letters] = tables("star-catalog.html");
  assert.equal(
    figure("star-catalog.html", "Letter / combined classes").split(" / ")[0],
    `${letters}`,
  );
  const images = metric("star-catalog.html", "Samples used");
  assert.equal(sum(column("star-catalog.html", 1).slice(0, letters)), images, "before balancing");
  assert.equal(sum(column("star-catalog.html", 2)), images, "after balancing");
  assert.equal(sum(column("star-catalog.html", 1).slice(letters)), images, "the three splits");
  const unseen = figure("star-catalog.html", "Letter top-1, unseen stars");
  assert.match(html["star-catalog.html"], new RegExp(`it\\s+gets\\s+${unseen}\\s+top-1`));

  const choices = (name) =>
    new RegExp(`<select[^>]*name="${name}"[\\s\\S]*?</select>`)
      .exec(html["ortega-exposure.html"])[0]
      .match(/<option/g).length;
  assert.equal(metric("ortega-exposure.html", "Johnson–Cousins filters"), choices("filter"));
  assert.equal(metric("ortega-exposure.html", "Lunar-age tables"), choices("lunarAge"));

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
  const cardOf = (accent) =>
    html["index.html"].split(`project-card--${accent}">`)[1].split("</li>")[0].replace(/\s+/g, " ");
  const card = cardOf("rose");
  const paper = (label) => figure("asteroid-belt.html", label);
  assert.ok(card.includes(`${paper("Classified asteroids")} classified asteroids`));
  assert.ok(
    card.includes(
      `from ${paper("S/C crossover, uncorrected")} to ${paper("S/C crossover, corrected")}`,
    ),
  );

  // One Mars map scored two ways. The lower score must not be the one left out.
  const mars = (label) => figure("mars-mosaic.html", label);
  const [polygons, points] = [mars("Accuracy on held-out polygons"), mars("Accuracy on random")];
  assert.match(html["mars-mosaic.html"], new RegExp(`the lead map\\)</td>[\\s\\S]*?>${polygons}<`));
  const limits = html["mars-mosaic.html"].split('id="limitations"')[1].replace(/\s+/g, " ");
  assert.ok(limits.includes(`the U-Net's map scores ${points}`), "mars-mosaic.html: limitations");
  assert.ok(
    cardOf("orange").includes(`${polygons} on held-out polygons but ${points} on random points`),
  );

  // The mining results: each bar is drawn by hand from the number beside it.
  const mining = html["economicspace.html"];
  const results = [
    ...mining.matchAll(/ratio-bar__fill" width="([\d.]+)%"[\s\S]*?<td>([\d.,]+)×<\/td>/g),
  ].map(([, width, ratio]) => ({ width, ratio: Number(ratio.replace(/,/g, "")), shown: ratio }));
  assert.equal(metric("economicspace.html", "Delivery destinations"), results.length);
  for (const { width, ratio, shown } of results) {
    const drawn = Math.abs(Number(width) - 25 * Math.log10(ratio));
    assert.ok(drawn < 0.1, `economicspace.html: the bar for ${shown}× is ${width}% wide`);
  }
  const best = results.reduce((a, b) => (b.ratio < a.ratio ? b : a));
  assert.equal(figure("economicspace.html", "Cost over revenue, best case"), `${best.shown}×`);
  const profitable = results.filter(({ ratio }) => ratio <= 1).length;
  assert.equal(metric("economicspace.html", "Missions that pay for themselves"), profitable);
  const earns = `costs ${best.shown} times what it earns`;
  assert.ok(mining.replace(/\s+/g, " ").includes(earns), "economicspace.html: summary");
  assert.ok(cardOf("emerald").includes(earns), "index.html: the mining card");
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
  // README, "Project order": these two stay on top, and a new project goes in below them.
  assert.deepEqual(
    grids[0].slice(0, 2).map(({ page }) => page),
    ["aspire-cures.html", "economicspace.html"],
    "the main grid should open with its two pinned projects",
  );
  for (const { page } of grids.flat()) {
    const back = /class="header-back"><a[^>]*href="([^"]+)"[^>]*>([^<]+)</.exec(html[page]);
    assert.deepEqual(back?.slice(1), ["index.html#projects", "← All projects"], `${page}: back`);
  }
  const css = fs.readFileSync(path.join(ROOT, "css", "_project-pages.css"), "utf8");
  const listed = [];

  // README, "Project icons": a drawing of its own, not a character from a font.
  const icons = [
    ...html["index.html"].matchAll(/data-project="([^"]+)"\s*>\s*([\s\S]*?)<\/span>/g),
  ];
  const drawings = new Map();
  for (const [, slug, icon] of icons) {
    assert.match(icon, /^<svg class="project-icon" viewBox="0 0 24 24"/, `the icon of ${slug}`);
    const drawing = icon.replace(/\s+/g, " ");
    assert.ok(!drawings.has(drawing), `${slug} has the icon of ${drawings.get(drawing)}`);
    drawings.set(drawing, slug);
  }

  for (const cards of grids) {
    cards.forEach(({ accent, page, slug }, i) => {
      listed.push(page);
      const body = /<body[^>]*>/.exec(html[page])[0];
      assert.ok(body.includes(`data-mark-visited="${slug}"`), `${page} is not marked "${slug}"`);
      assert.ok(
        body.includes(`class="project-page project-page--${accent}"`),
        `${page} does not use ${accent}`,
      );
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

// Not every browser lets the keyboard into a scroll box by itself. The game log
// was missed: 1,000px of lines after one round, and no way back up them.
test("every box that scrolls can be scrolled by keyboard", () => {
  const byLinks = [".site-nav__menu", ".section-nav"]; // focus moves along what they hold
  const byScript = [".results-tableWrap"]; // setUpScrollableRegions() in site.js
  const inMarkup = {
    ".bj-log": /<div\s+class="bj-log"[^>]*>/g,
    ".source-viewer__body pre": /<pre\b[^>]*>/g,
  };
  const scrolling = fs
    .readdirSync(path.join(ROOT, "css"))
    .flatMap((f) => [
      ...read(`css/${f}`)
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .matchAll(/([^{}]+)\{[^{}]*overflow(?:-[xy])?:\s*(?:auto|scroll)/g),
    ])
    .map(([, selector]) => selector.trim());
  assert.deepEqual(
    scrolling.sort(),
    [...byLinks, ...byScript, ...Object.keys(inMarkup)].sort(),
    "a new scroll box needs a way in for the keyboard: see README, Keyboard access",
  );
  for (const [selector, tag] of Object.entries(inMarkup)) {
    const boxes = pages.flatMap((page) => html[page].match(tag) ?? []);
    assert.ok(boxes.length > 0, `found no ${selector}`);
    for (const box of boxes) {
      assert.match(box, /\btabindex="0"/, box);
      assert.match(box, /\baria-label="[^"]+"/, box);
      assert.match(box, /\brole="(region|log)"/, box);
    }
  }
});

// Paper does not scroll. The source viewers printed 15 of blackjack.py's 275
// lines, because the print sheet left them as 480px scroll boxes. The game log
// kept its fixed height, so a long game printed over the sections under it.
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
      .flatMap((rule) => rule.selectors.map((selector) => ({ selector, body: rule.body }))),
  );
  assert.ok(scrolling.length > 0, "no scroll boxes found: has the CSS moved?");

  const print = rulesIn(read("css/_print.css"));
  const printed = (selector) =>
    print
      .filter((rule) => rule.selectors.includes(selector))
      .map((rule) => rule.body)
      .join(";");
  const cutOff = scrolling.flatMap(({ selector, body }) => {
    const box = selector === ".site-nav__menu" ? ".site-nav" : selector;
    const rules = printed(box);
    if (/display:\s*none/.test(rules)) return [];
    const missing = [];
    if (!/overflow:\s*visible/.test(rules)) missing.push("overflow: visible");
    if (/(?<![-\w])height:/.test(body) && !/(?<![-\w])height:\s*auto/.test(rules))
      missing.push("height: auto");
    if (/max-height:/.test(body) && !/max-height:\s*none/.test(rules))
      missing.push("max-height: none");
    return missing.map((rule) => `${selector} needs ${rule}`);
  });
  assert.deepEqual(cutOff, [], "scroll boxes css/_print.css neither opens nor hides");
});

// These the browser can hand to the graphics chip. Anything else is worked out
// again for every frame, for as long as the page is open: a glow that pulsed its
// box-shadow kept a phone's processor over half busy on a page left alone.
test("animations that never end only move, scale or fade", () => {
  const css = fs
    .readdirSync(path.join(ROOT, "css"))
    .map((f) => read(`css/${f}`))
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  let checked = 0;
  for (const [, name, body] of css.matchAll(/@keyframes (\w+) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)) {
    // One entry of an animation list; a timing function brings its own commas.
    const endless = new RegExp(`\\b${name}\\b(?:\\([^)]*\\)|[^,;(])*\\binfinite\\b`);
    if (!endless.test(css)) continue;
    for (const [, property] of body.matchAll(/([\w-]+):[^;{}]*;/g)) {
      assert.match(property, /^(transform|translate|rotate|scale|opacity)$/, `@keyframes ${name}`);
    }
    checked += 1;
  }
  assert.ok(checked >= 4, `only ${checked} endless animations found: has the CSS changed?`);
});

// Text in a CSS content property is part of the name of the thing it decorates:
// the first link on every page was called "✦ Logan M Edwards". Browsers that do
// not know the "/ alt text" form drop that line, so the plain one goes first.
test("a symbol drawn by the stylesheet is not read out", () => {
  let symbols = 0;
  for (const file of fs.readdirSync(path.join(ROOT, "css"))) {
    for (const [, body] of read(`css/${file}`).matchAll(/\{([^{}]*)\}/g)) {
      const symbol = /content: ("[^\w\s"]+");/.exec(body);
      if (!symbol) continue;
      symbols++;
      const silent = body.indexOf(`content: ${symbol[1]} / "";`);
      assert.ok(silent > symbol.index, `${file}: ${symbol[1]} needs an empty alt text after it`);
    }
  }
  assert.ok(symbols >= 3, `found only ${symbols} symbols`);
});

// Many iPhones in use know these only by the -webkit- name, and skip the rest
// without a word. None of the browsers the site is checked in would show it.
test("what Safari knows by a prefixed name is given that name too", () => {
  const prefixed = ["backdrop-filter", "background-clip", "mask-composite", "mask-image"];
  prefixed.push("text-size-adjust", "user-select");
  const seen = new Set();
  for (const file of fs.readdirSync(path.join(ROOT, "css"))) {
    const css = read(`css/${file}`).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, body] of css.matchAll(/\{([^{}]*)\}/g)) {
      for (const name of prefixed) {
        if (!new RegExp(`(^|[;\\s])${name}:`).test(body)) continue;
        seen.add(name);
        assert.ok(body.includes(`-webkit-${name}:`), `${file}: ${name} without -webkit-${name}`);
      }
    }
  }
  assert.deepEqual([...seen].sort(), prefixed, "a property is no longer set anywhere");
});

// Without the blur, whatever scrolls under a menu bar reads straight through
// the links in it.
test("a pinned bar turns solid where it cannot blur the page behind it", () => {
  const css = fs
    .readdirSync(path.join(ROOT, "css"))
    .map((f) => read(`css/${f}`))
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const bars = [...css.matchAll(/([^{}]+)\{([^{}]*position: sticky;[^{}]*)\}/g)];
  assert.equal(bars.length, 2, "the menu and the section row");
  for (const [, selector, body] of bars) {
    assert.match(body, /\bbackground: var\(--bar-bg\);/, selector.trim());
  }
  for (const when of [
    "@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))",
    "@media (prefers-reduced-transparency: reduce)",
  ]) {
    const rule = css.split(when)[1] ?? "";
    assert.match(rule, /^\s*\{\s*:root\s*\{\s*--bar-bg: rgb\(\d+, \d+, \d+\);/, when);
  }
});

// At 400% zoom a laptop window is about 256px tall, and the two bars together
// covered 43% of it: five lines of text were left to read.
test("the section row scrolls away in a short window", () => {
  const css = read("css/_project-pages.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const short = /@media \(max-height: 25em\) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/.exec(css)?.[1] ?? "";
  assert.match(short, /\.section-nav \{[^}]*position: static;/);
  // With one bar less in the way, a jump has to stop higher too.
  const offset = (selector, sheet) =>
    new RegExp(
      `\\n\\s*${selector.replace(/[.[\]]/g, "\\$&")} \\{\\s*scroll-margin-top: ([^;]+);`,
    ).exec(sheet)?.[1];
  assert.equal(offset(".project-page .tl-dr[id]", short), offset(".tl-dr[id]", css));
});

// With the text size turned up on a phone, a title sized in rem alone outgrew the
// screen and broke words: "Catalogu / ing". Past 10.75vw the longest one breaks.
test("a page title is held to the width of the window", () => {
  const title = /^\.site-title \{([^}]*)\}/m.exec(read("css/_layout.css"))[1];
  const cap = /font-size: clamp\(min\([\d.]+rem, ([\d.]+)vw\),/.exec(title)?.[1];
  assert.ok(Number(cap) <= 10.75, `its smallest size is capped at ${cap}vw`);
});

// High contrast throws away background colors. A solid button had nothing else, so
// Send was bare text, and the section being read looked like all the others.
test("buttons and the current section still show in high contrast", () => {
  const forced = fs
    .readdirSync(path.join(ROOT, "css"))
    .map((file) => read(`css/${file}`).replace(/\/\*[\s\S]*?\*\//g, ""))
    .flatMap((css) => [...css.matchAll(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g)])
    .map((block) => block[1])
    .join("\n");
  assert.match(forced, /^\s*\.btn \{\s*border: 1px solid;/m);
  assert.match(forced, /^\s*\.section-nav a\.is-current \{\s*background: Highlight;/m);
  assert.match(forced, /^\s*\.site-nav__menu a::after \{\s*background: Highlight;/m);
});

// When a chart does not load, the browser writes its alt text in the white box
// meant for the chart, in the page's near-white text color.
test("a white box on the page has dark text", () => {
  let checked = 0;
  for (const file of fs.readdirSync(path.join(ROOT, "css"))) {
    const rules = read(`css/${file}`).matchAll(/([^{}]+)\{([^{}]*background: #fff;[^{}]*)\}/g);
    for (const [, selector, body] of rules) {
      const color = /(?:^|\s)color: #([0-9a-f]{6});/.exec(body)?.[1];
      const where = `${file}, ${selector.trim().split("\n").pop()}`;
      assert.ok(color, `${where}: white background, no text color`);
      const brightest = Math.max(...color.match(/../g).map((hex) => parseInt(hex, 16)));
      assert.ok(brightest < 0x60, `${where}: #${color} is too light on white`);
      checked += 1;
    }
  }
  assert.ok(checked > 0, "found no white box: have the charts changed?");
});

// Chrome prints a video as an empty frame with a play timer, without its poster.
test("every video prints as a still picture", () => {
  const print = read("css/_print.css");
  assert.match(print, /\.project-video \{\s*display: none;/);
  assert.match(print, /\.project-video__still \{\s*display: block;/);
  let checked = 0;
  for (const page of pages) {
    const videos = html[page].split("<video").slice(1);
    for (const video of videos) {
      const poster = /poster="([^"]+)"/.exec(video)?.[1];
      const next = /<\/video>\s*<img([^>]*)>/.exec(video)?.[1] ?? "";
      assert.ok(next.includes('class="project-video__still"'), `${page}: a video has no still`);
      assert.ok(next.includes(`src="${poster}"`), `${page}: the still is not ${poster}`);
      checked += 1;
    }
  }
  assert.ok(checked > 0, "found no video: has the markup changed?");
});

// Screen readers can list a page's links on their own, away from the cards they
// sit in. There, three links called "Kaggle" are a guess.
test("links on a page that read the same go to the same place", () => {
  let checked = 0;
  for (const page of pages) {
    const places = new Map();
    for (const [, attributes, content] of html[page].matchAll(/<a\s([^>]*)>([\s\S]*?)<\/a\s*>/g)) {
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
