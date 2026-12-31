/* tests/page-markup.test.js: each page is complete, and describes itself.

   A new page starts as a copy of an old one. What gets forgotten is what a
   browser never shows: the share card and search data still naming the old
   project, a skip link lost in an edit, a tag left open. Every page here looked
   fine with any of those planted in it, and so did the rest of the suite.

   Run with: `node --test tests/*.test.js` */

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

const SITE = `https://${read("CNAME").trim()}/`;
const SHARE = "assets/share";
const pages = fs
  .readdirSync(ROOT)
  .filter((file) => file.endsWith(".html"))
  .sort();
const html = Object.fromEntries(pages.map((page) => [page, read(page)]));
const indexable = pages.filter((page) => page !== "404.html");
const projects = pages.filter((page) => html[page].includes("data-mark-visited="));

const clean = (text) =>
  text
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/* Every opening tag of one kind, as { attribute: value }. */
const tags = (source, name) =>
  [...source.matchAll(new RegExp(`<${name}\\b((?:"[^"]*"|[^">])*)>`, "g"))].map((tag) =>
    Object.fromEntries(
      [...tag[1].matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map((m) => [m[1], m[2] ?? ""]),
    ),
  );
const metaOf = (page) =>
  Object.fromEntries(tags(html[page], "meta").map((m) => [m.property || m.name, m.content]));
const headingOf = (page) => clean(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html[page])[1]);
const canonicalOf = (page) => (page === "index.html" ? SITE : SITE + page);

/* The links between two markers, as [words, address]. The menus are the same on
   every page, but 404.html writes addresses from the root, because it is served
   at whatever address was wrong, and the homepage leaves its own name out. */
const linksIn = (source) =>
  [...source.matchAll(/<a\s[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a\s*>/g)].map((m) => [
    clean(m[2]),
    m[1].replace(/^(\/|index\.html)(?=#|$)/, "") || "#top",
  ]);

test("every page has the same menu and footer menu as the homepage", () => {
  const menus = (page) => {
    const bar = /<nav class="site-nav"[\s\S]*?<\/nav>/.exec(html[page]);
    const footer = /<nav[^>]*class="footer-nav"[\s\S]*?<\/nav>/.exec(html[page]);
    assert.ok(bar && footer, `${page} has no menu or no footer menu`);
    return [linksIn(bar[0]), linksIn(footer[0])];
  };
  const home = menus("index.html");
  assert.ok(home[0].length > 4 && home[1].length > 4, "the homepage's menus look empty");
  for (const page of pages) assert.deepEqual(menus(page), home, page);
});

test("every page has the same icons, colors and shared script", () => {
  const basics = (page) => ({
    lang: tags(html[page], "html")[0].lang,
    viewport: metaOf(page).viewport,
    theme: metaOf(page)["theme-color"],
    scheme: metaOf(page)["color-scheme"],
    icons: tags(html[page], "link")
      .filter((link) => /icon|manifest/.test(link.rel))
      .map((link) => [link.rel, link.sizes, link.type, link.href.replace(/^\//, "")]),
    script: tags(html[page], "script")
      .filter((script) => /^\/?js\/site\.js$/.test(script.src))
      .map((script) => "defer" in script),
  });
  const home = basics("index.html");
  assert.equal(home.lang, "en");
  assert.equal(home.viewport, "width=device-width, initial-scale=1");
  assert.ok(home.theme && home.scheme, "the homepage sets no colors for the browser");
  assert.equal(home.icons.length, 5);
  assert.deepEqual(home.script, [true]);
  for (const page of pages) assert.deepEqual(basics(page), home, page);
});

test("the first thing on every page is a link past the menu", () => {
  for (const page of pages) {
    assert.match(html[page], /<body[^>]*>\s*<a class="skip-link" href="#main">/, page);
    assert.match(html[page], /<main [^>]*id="main"/, page);
  }
});

test("headings start at one h1 and never skip a level", () => {
  for (const page of pages) {
    const levels = [...html[page].matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
    assert.equal(levels.filter((level) => level === 1).length, 1, `${page}: number of h1s`);
    levels.forEach((level, i) => {
      const before = levels[i - 1] ?? 0;
      assert.ok(level <= before + 1, `${page}: h${level} follows h${before}`);
    });
  }
});

/* Browsers repair a missing </section> by guessing, silently, and the guess can
   put half the page inside a card. */
test("every tag that opens is closed, in order", () => {
  const EMPTY = /^(br|hr|img|input|link|meta|source|wbr)$/;
  for (const page of pages) {
    const markup = html[page]
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/g, "$1</script>");
    const open = [];
    for (const [, slash, name, rest] of markup.matchAll(
      /<(\/?)([a-z][\w-]*)((?:"[^"]*"|[^">])*)>/g,
    )) {
      if (slash) assert.equal(name, open.pop(), `${page}: </${name}> closes the wrong tag`);
      else if (!EMPTY.test(name) && !rest.endsWith("/")) open.push(name);
    }
    assert.deepEqual(open, [], `${page} leaves tags open`);
  }
});

test("only the 404 page asks search engines to skip it", () => {
  const hidden = pages.filter((page) => /noindex/.test(metaOf(page).robots));
  assert.deepEqual(hidden, ["404.html"]);
});

test("every share card describes its own page", () => {
  const seen = new Map();
  for (const page of indexable) {
    const meta = metaOf(page);
    assert.equal(meta["og:url"], canonicalOf(page), `${page}: og:url`);
    assert.equal(meta["twitter:card"], "summary_large_image", `${page}: twitter:card`);
    assert.ok(meta["og:title"]?.startsWith(headingOf(page)), `${page}: "${meta["og:title"]}"`);
    assert.ok(meta["og:description"], `${page} has no og:description`);
    for (const part of ["title", "description", "image"]) {
      assert.equal(meta[`twitter:${part}`], meta[`og:${part}`], `${page}: twitter:${part}`);
    }
    const twin = seen.get(meta["og:description"]);
    assert.ok(!twin, `${page} and ${twin} share a description`);
    seen.set(meta["og:description"], page);
  }
});

test("main projects have a share image of their own, and the rest use og.jpg", () => {
  const main = html["index.html"].split('<ul class="mini-projects-grid"')[0];
  const alts = new Map();
  for (const page of indexable) {
    const meta = metaOf(page);
    const file = meta["og:image"]?.replace(SITE, "");
    const own = projects.includes(page) && main.includes(`href="${page}"`);
    assert.ok(file, `${page} has no og:image`);
    assert.equal(file !== "assets/share/og.jpg", own, `${page} uses ${file}`);
    const { width, height } = sizeOf(file);
    assert.deepEqual([meta["og:image:width"], meta["og:image:height"]], [width, height], page);
    if (own) assert.ok(!alts.has(file), `${page} uses another project's ${file}`);
    // One image, one description of it.
    const alt = meta["og:image:alt"];
    assert.ok(alt, `${page} does not describe ${file}`);
    assert.equal(alts.get(file) ?? alt, alt, `${page} describes ${file} differently`);
    alts.set(file, alt);
  }
  assert.equal(new Set(alts.values()).size, alts.size, "two share images have one description");
});

test("every page's search data is valid and describes its own page", () => {
  const seen = new Map();
  for (const page of indexable) {
    const blocks = [
      ...html[page].matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ];
    assert.equal(blocks.length, 1, `${page}: number of JSON-LD blocks`);
    const data = JSON.parse(blocks[0][1]);
    assert.equal(data["@context"], "https://schema.org", page);
    assert.equal(data.url, canonicalOf(page), `${page}: url`);
    assert.ok(data.description, `${page} has no description`);
    // The paper goes by its full title, which its page cites.
    const names = [
      headingOf(page),
      ...[...html[page].matchAll(/<cite\s*>([^<]*)/g)].map((m) => m[1]),
    ];
    assert.ok(names.includes(data.name), `${page}: "${data.name}" is not the name of this page`);
    assert.equal(data.headline ?? data.name, data.name, `${page}: headline`);
    if (page !== "index.html") assert.equal(data.image, metaOf(page)["og:image"], page);
    // schema.org gives each of these to one type only.
    const only = {
      browserRequirements: "WebApplication",
      codeRepository: "SoftwareSourceCode",
      programmingLanguage: "SoftwareSourceCode",
    };
    for (const [key, type] of Object.entries(only)) {
      if (key in data) assert.equal(data["@type"], type, `${page}: ${key}`);
    }
    const runsHere = /<script defer src="(?!js\/site\.js)[^"]+\.js"/.test(html[page]);
    assert.equal(data["@type"] === "WebApplication", runsHere, `${page}: "${data["@type"]}"`);
    // Two pages with one of these in common: a copy that was not finished.
    for (const key of ["name", "description", "sameAs", "codeRepository", "keywords"]) {
      if (!data[key]) continue;
      const value = String(data[key]);
      assert.ok(!seen.has(value), `${page} and ${seen.get(value)} have the same ${key}`);
      seen.set(value, page);
    }
  }
});

test("the script can make every share image", () => {
  const script = read("scripts/generate-og-card.ps1");
  const names = (list) => [...list.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
  const variants = [...script.matchAll(/^ {2}'(\w+)' = @\{\s*Out\s*= '([^']+)'/gm)];
  const images = fs.readdirSync(path.join(ROOT, SHARE));
  assert.deepEqual(variants.map((m) => m[2]).sort(), images.sort());

  // Each variant has to be a choice of its own, and part of "all".
  const known = variants.map((m) => m[1]).sort();
  const choices = names(/\[ValidateSet\(([^)]*)\)\]/.exec(script)[1]);
  assert.deepEqual(
    choices.filter((name) => name !== "all"),
    known,
  );
  assert.deepEqual(names(/'all'\) \{ @\(([^)]*)\)/.exec(script)[1]), known, "missing from all");
});

/* A card is a picture, so a figure on it stays when the page's changes. The
   script holds the words that were drawn: they have to be a rounding of what the
   page's "At a glance" box says, and the picture's description has to match. */
test("a share card gives the same figures as its page", () => {
  const script = read("scripts/generate-og-card.ps1");
  const cards = [...script.matchAll(/^ {4}Out\s*= '([^']+)'[\s\S]*?^ {4}Subtitle\s*= '([^']+)'/gm)];
  const number = (text) => Number(text.replace(/[^\d.]/g, ""));
  const rounds = (value, figure) => {
    if (/%$/.test(figure)) return /%$/.test(value) && Math.round(number(value)) === number(figure);
    const thousands = /k$/.test(figure) && !/k$/.test(value);
    return (thousands ? Math.round(number(value) / 1000) : number(value)) === number(figure);
  };
  let checked = 0;
  for (const [, file, subtitle] of cards) {
    if (file === "og.jpg") continue;
    const page = indexable.find((name) => metaOf(name)["og:image"] === `${SITE}${SHARE}/${file}`);
    const glance = /<section class="tl-dr"[\s\S]*?<\/section>/.exec(html[page])[0];
    const values = [...glance.matchAll(/metric__value">([^<]*)/g)].map((m) => m[1].trim());
    // Not the 1 of "top-1".
    for (const figure of subtitle.match(/(?<![\w{-])\d[\d,.]*[%k]?/g)) {
      assert.ok(metaOf(page)["og:image:alt"].includes(figure), `${page}: alt text lacks ${figure}`);
      assert.ok(
        values.some((value) => rounds(value, figure)),
        `${file} says ${figure}, but ${page} says ${values.join(", ")}`,
      );
      checked++;
    }
  }
  assert.ok(checked > 8, `only ${checked} figures checked`);
});

/* Width and height from the file itself: enough of WebP and JPEG for the images
   this site has. As text, to compare with attributes. */
function sizeOf(file) {
  const bytes = fs.readFileSync(path.join(ROOT, file));
  if (bytes.toString("latin1", 8, 16) === "WEBPVP8L") {
    const bits = bytes.readUInt32LE(21);
    return { width: `${(bits & 0x3fff) + 1}`, height: `${((bits >>> 14) & 0x3fff) + 1}` };
  }
  assert.equal(bytes.readUInt16BE(0), 0xffd8, `${file} is neither lossless WebP nor JPEG`);
  let at = 2;
  while (![0xc0, 0xc1, 0xc2].includes(bytes[at + 1])) at += 2 + bytes.readUInt16BE(at + 2);
  return { width: `${bytes.readUInt16BE(at + 7)}`, height: `${bytes.readUInt16BE(at + 5)}` };
}

/* The browser reserves the space from these before the file arrives. Wrong ones
   make the page jump, or stretch a chart. */
test("every picture is described and states its real size", () => {
  let checked = 0;
  for (const page of pages) {
    for (const picture of [...tags(html[page], "img"), ...tags(html[page], "video")]) {
      const file = picture.src || picture.poster;
      assert.ok(picture.alt || picture["aria-label"], `${page} does not describe ${file}`);
      const real = sizeOf(file);
      assert.deepEqual({ width: picture.width, height: picture.height }, real, `${page}: ${file}`);
      checked += 1;
    }
  }
  assert.ok(checked > 5, `only ${checked} pictures found: has the markup changed?`);
});

test("the section row lists every section, in page order", () => {
  for (const page of projects) {
    const main = html[page].slice(html[page].indexOf("<main"));
    const row = /<nav class="section-nav"[\s\S]*?<\/nav>/.exec(main);
    assert.ok(row, `${page} has no section row`);
    const parts = [...main.matchAll(/<section\b[^>]*\sid="([^"]+)"/g)];
    assert.deepEqual(
      linksIn(row[0]).map((link) => link[1]),
      parts.map((part) => `#${part[1]}`),
      page,
    );
  }
});

test("every table names itself and its columns to a screen reader", () => {
  for (const page of pages) {
    const wraps = tags(html[page], "div").filter((div) => /results-tableWrap/.test(div.class));
    const tables = tags(html[page], "table");
    assert.equal(wraps.length, tables.length, `${page} has a table outside .results-tableWrap`);
    assert.ok(
      wraps.every((wrap) => wrap["data-region-label"]),
      `${page} has a table with no name`,
    );
    // The box's name is only read out while the table overflows. The rest of the
    // time the caption is the only one there is.
    for (const [table] of html[page].matchAll(/<table\b[\s\S]*?<\/table>/g)) {
      assert.match(table, /^<table[^>]*>\s*<caption>\s*\w/, `${page} has a table with no caption`);
    }
    for (const cell of tags(html[page], "th")) {
      assert.match(cell.scope ?? "", /^(col|row)$/, `${page} has a <th> with no scope`);
    }
  }
});

// Firefox's reader view drops a box whose class or id has one of these words in
// it as page furniture. Every list here was once a "contact-list", and it showed
// "Limitations" with nothing under it. An <aside> goes too, whatever it is called.
test("a reader view keeps what a project page says", () => {
  const furniture =
    /-ad-|banner|breadcrumbs|combx|comment|community|contact|disqus|extra|foot|gdpr|header|hidden|legends|masthead|media|menu|meta|outbrain|pager|pagination|popup|promo|related|remark|replies|rss|scroll|share|shopping|shoutbox|sidebar|skyscraper|social|sponsor|supplemental|tags|widget/i;
  for (const page of projects) {
    const main = /<main\b[\s\S]*<\/main>/.exec(html[page])[0];
    assert.doesNotMatch(main, /<aside\b/, `${page}: <aside> would be dropped`);
    for (const name of ["section", "div", "ul", "ol", "li", "p", "figure", "table"]) {
      for (const tag of tags(main, name)) {
        const names = `${tag.class ?? ""} ${tag.id ?? ""}`;
        assert.doesNotMatch(names, furniture, `${page}: <${name}> would be dropped`);
      }
    }
  }
});

// The mini cards once had a title and a sentence, and looked empty under the main ones.
test("every homepage card has a subtitle, a Tech line and a link", () => {
  const cards = html["index.html"].match(
    /<li class="(?:mini-)?project-card\b[\s\S]*?\n {10}<\/li>/g,
  );
  assert.equal(cards.length, projects.length);
  for (const card of cards) {
    const title = /<h[34]>([^<]*)</.exec(card)[1];
    assert.match(card, /<p class="project-subtitle">[^<]+<\/p>\s*<\/a/, `${title}: subtitle`);
    assert.match(
      card,
      /<p class="project-tech">\s*<strong>Tech:<\/strong>\s+\w/,
      `${title}: Tech line`,
    );
    assert.match(card, /<a\s+class="link-chip"/, `${title}: link`);
  }
});

// Voice control finds a card by the words on it.
test("a project goes by one name wherever it is linked", () => {
  const cards = [
    ...html["index.html"].matchAll(
      /<a\s+aria-label="([^"]*)"\s+class="(?:mini-)?project-card__media"[\s\S]*?<h[34]>([^<]*)<\/h[34]>/g,
    ),
  ];
  assert.equal(cards.length, projects.length, "every project page needs one homepage card");
  for (const [, label, title] of cards) {
    assert.ok(label.startsWith(`Open ${title} `), `"${label}" does not say "${title}"`);
  }

  for (const page of projects) {
    const next = /next-project__card" href="([^"]+)"[\s\S]*?next-project__title">([^<]*?) →</.exec(
      html[page],
    );
    assert.equal(next[2], headingOf(next[1]), `${page} misnames its next project`);
  }
  const listed = new Map(linksIn(html["404.html"]).map(([words, href]) => [href, words]));
  const main = html["index.html"].split('<ul class="mini-projects-grid"')[0];
  for (const page of projects.filter((page) => main.includes(`href="${page}"`))) {
    assert.equal(listed.get(`/${page}`), headingOf(page), `404.html should list ${page}`);
  }
});

// Moved off the screen, the trap fields still looked like fields to Chrome's
// autofill, which put the sender's email in them. It skips what is not displayed.
test("autofill cannot reach the contact form's trap fields", () => {
  const form = /<form id="contact-form"[\s\S]*?<\/form>/.exec(html["index.html"])[0];
  const unlabelled = tags(form.replace(/<label[\s\S]*?<\/label>/g, ""), "input");
  assert.equal(unlabelled.length, 2);
  for (const field of unlabelled) assert.equal(field.class, "honeypot", field.name);
  const [, rule] = /^\.honeypot \{([^}]*)\}/m.exec(read("css/_base.css"));
  assert.match(rule, /display: none;/, ".honeypot can be filled in by a browser");
});

// A copied page's words get rewritten. An address behind a button does not show,
// and an old chart still loads.
test("a project's buttons, homepage card and charts are its own", () => {
  const reposIn = (links) =>
    links
      .map((a) =>
        /^https:\/\/(?:github\.com|www\.kaggle\.com\/datasets)\/\w+\/[\w.-]+/.exec(a.href),
      )
      .filter(Boolean)
      .map(([repo]) => repo);
  const cards = html["index.html"].match(
    /<li class="(?:mini-)?project-card\b[\s\S]*?\n {10}<\/li>/g,
  );
  assert.equal(cards.length, projects.length);

  const owner = new Map();
  for (const page of projects) {
    const repos = reposIn(tags(html[page], "a").filter((a) => /\bbtn\b/.test(a.class)));
    const folders = html[page].match(/assets\/projects\/[\w-]+/g) ?? [];
    for (const thing of new Set([...repos, ...folders])) {
      assert.ok(!owner.has(thing), `${page} and ${owner.get(thing)} both use ${thing}`);
      owner.set(thing, page);
    }
    const data = JSON.parse(/ld\+json">([\s\S]*?)<\/script>/.exec(html[page])[1]);
    const card = cards.find((c) => c.includes(`href="${page}"`));
    const named = [data.sameAs, data.codeRepository].filter(Boolean);
    for (const repo of [...named, ...reposIn(tags(card, "a"))]) {
      assert.ok(repos.includes(repo), `no button on ${page} leads to ${repo}`);
    }
  }
});

// One message for both ways a script can be missing: switched off, or lost on the
// way. A <noscript> note covers only the first, and beside a message like these it
// contradicted it: "refresh the page", then "enable JavaScript". Each script wipes
// its message as it starts.
test("everything that needs a script says so when it never arrives", () => {
  for (const [page, place] of [
    ["index.html", /class="form-status"[^>]*>([^<]*)/],
    ["ortega-exposure.html", /id="etc-result-friendly"[^>]*>([^<]*)/],
    ["blackjack-game.html", /class="bj-fallback"[^>]*>([^<]*)/],
  ]) {
    const message = place.exec(html[page])?.[1] ?? "";
    assert.match(message, /needs JavaScript\. If this message stays, .*refresh the page/is, page);
    assert.doesNotMatch(html[page], /<noscript\b[^>]*>/, page);
  }
});

// Without aria-atomic a screen reader is only given the pieces that changed. A
// new magnitude used to be read out as "221 s, (3 min 41 sec), 93.78, 18.08".
test("the calculator announces its answer by name, and leaves the workings to be read", () => {
  const [page, live] = [html["ortega-exposure.html"], /<div\b[^>]*aria-live="polite"[^>]*>/g];
  const starts = [...page.matchAll(live)];
  assert.equal(starts.length, 1, "expected one announced block");
  assert.match(starts[0][0], /aria-atomic="true"/);
  const announced = page.slice(starts[0].index, page.indexOf("</div>", starts[0].index));
  for (const part of ["Recommended exposure", "etc-result-time", "etc-result-friendly"]) {
    assert.ok(announced.includes(part), `${part} is not announced`);
  }
  assert.doesNotMatch(announced, /<dl\b/);
});

// House rules for the wording: no em-dashes, and nothing sent over plain http.
test("no page has an em-dash in its prose or a link over http", () => {
  for (const page of pages) {
    const prose = html[page]
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<pre\b[\s\S]*?<\/pre>/g, "")
      // A lone dash is a result the calculator has not worked out yet.
      .replace(/>—</g, "><");
    assert.doesNotMatch(prose, /.{0,40}(—|&mdash;|&#8212;)/, page);
    assert.doesNotMatch(html[page], /"http:/, page);
  }
});
