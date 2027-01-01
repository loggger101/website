// README.md and CLAUDE.md describe this repo in names and values: files, links,
// classes, functions, font sizes, colors. Renaming one of those leaves the prose
// behind without breaking anything, so nobody notices. These tests do.
//
// They check what can be looked up. Whether the reasoning still holds is on the
// person making the change.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const list = (dir) => fs.readdirSync(path.join(ROOT, dir));

const DOCS = ["README.md", "CLAUDE.md"];
const readme = read("README.md");
const css = list("css")
  .map((file) => read(`css/${file}`))
  .join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, "");

// Fenced blocks are commands, not references.
const prose = (file) => read(file).replace(/```[\s\S]*?```/g, "");
const codeSpans = (file) => [...prose(file).matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);

// Named on purpose although they do not exist here: what this repo does without,
// and what GoatCounter hosts.
const NOT_OURS = new Set(["package.json", "style.css", "count.js", "count.v5.js"]);

// GitHub's heading ids: lower case, punctuation dropped, spaces to hyphens.
const headingIds = (file) =>
  [...prose(file).matchAll(/^#+ (.+)$/gm)].map((m) =>
    m[1]
      .toLowerCase()
      .replace(/[^\w\- ]/g, "")
      .replace(/ /g, "-"),
  );

test("links in the docs lead somewhere", () => {
  for (const doc of DOCS) {
    const links = [...prose(doc).matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);
    assert.ok(links.length, `${doc} has no links`);
    for (const link of links.filter((l) => !/^https?:/.test(l))) {
      const [file, anchor] = link.split("#");
      const target = file || doc;
      assert.ok(fs.existsSync(path.join(ROOT, target)), `${doc} links to missing ${target}`);
      if (anchor) assert.ok(headingIds(target).includes(anchor), `${doc}: no heading #${anchor}`);
    }
  }
});

// GitHub reads <Month Year> as an HTML tag it does not know and drops it, so the
// words vanish from the page while the source still looks right.
test("nothing in the docs disappears when GitHub shows them", () => {
  for (const doc of DOCS) {
    const text = prose(doc).replace(/`[^`\n]+`/g, "");
    const tags = [...text.matchAll(/<(?!https?:\/\/)[a-z/][^>]*>/gi)].map((m) => m[0]);
    assert.deepEqual(tags, [], `${doc}: put these in backticks`);
  }
});

test("files the docs name exist", () => {
  const folders = ["", ".github/workflows/"];
  for (const doc of DOCS) {
    const files = codeSpans(doc).filter((span) =>
      /^[\w./-]+\.(html|css|m?js|json|py|ps1|yml|xml|txt|svg|png|jpg|webp|pdf|webmanifest)$/.test(
        span,
      ),
    );
    assert.ok(files.length, `${doc} names no files`);
    for (const file of files.filter((f) => !NOT_OURS.has(f))) {
      // A bare module name such as `_base.css` is shorthand for its css/ path,
      // and an image may be named next to a mention of its folder.
      const found = [...folders, "css/", "assets/"].some((dir) =>
        fs.existsSync(path.join(ROOT, dir + file)),
      );
      assert.ok(found, `${doc} names ${file}, which does not exist`);
    }
  }
});

test("README lists every page, stylesheet, script, test and share card", () => {
  const spans = new Set(codeSpans("README.md"));
  const expected = [
    ...list(".").filter((f) => /\.(html|pdf)$/.test(f)),
    ...["js", "python", "assets/share", "assets/icons"].flatMap((dir) =>
      list(dir).map((f) => `${dir}/${f}`),
    ),
    ...list("css").map((f) => `css/${f}`),
    ...list("scripts").map((f) => `scripts/${f}`),
    ...list("tests").map((f) => `tests/${f}`),
  ];
  assert.deepEqual(
    expected.filter((file) => !spans.has(file)),
    [],
    "missing from README",
  );
});

// A page with a button to a repo of its own quotes figures from there. Without a
// row in that table, whoever refreshes them has to go looking for each one.
test("README says where the figures from other repos come from", () => {
  const section = /^### Figures from other repos\n([\s\S]*?)^### /m.exec(readme)[1];
  const elsewhere =
    /class="btn[^>]*href="(https:\/\/github\.com\/loggger101\/(?!website")[\w-]+)"/g;
  let found = 0;
  for (const page of list("").filter((file) => file.endsWith(".html"))) {
    for (const [, repo] of read(page).matchAll(elsewhere)) {
      found++;
      assert.ok(section.includes(repo), `${page} quotes ${repo}, which has no row`);
    }
  }
  assert.ok(found > 3, "found too few repo buttons to be reading the pages correctly");
});

test("classes, variables and functions README names exist", () => {
  const siteJs = read("js/site.js");
  const spans = codeSpans("README.md");

  // Dotfiles look like classes, so set them apart by name: .git may be missing.
  const classes = spans.filter((s) => /^\.(?!git|nojekyll|prettier)[a-z][\w-]*$/.test(s));
  assert.ok(classes.length > 20, "found too few class names to be reading README correctly");
  for (const name of classes) {
    assert.match(css, new RegExp(`\\${name}(?![\\w-])`), `no rule for ${name}`);
  }
  for (const name of spans.filter((s) => /^--[a-z][\w-]*$/.test(s) && s !== "--port")) {
    assert.ok(css.includes(name), `no stylesheet uses ${name}`);
  }
  const functions = spans.filter((s) => /^(setUp|mark)\w+\(\)$/.test(s));
  assert.ok(functions.length > 3, "found too few function names to be reading README correctly");
  for (const name of functions) {
    assert.ok(siteJs.includes(`function ${name.slice(0, -2)}(`), `site.js has no ${name}`);
  }
  const limits = spans.filter((s) => /^[A-Z_]+_MS$/.test(s));
  assert.ok(limits.length > 1, "found too few time limits to be reading README correctly");
  for (const name of limits) {
    assert.ok(siteJs.includes(`var ${name} = `), `site.js has no ${name}`);
  }
});

test("README's font sizes and accents match the stylesheets", () => {
  const defined = Object.fromEntries(
    [...css.matchAll(/(--fs-\w+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]),
  );
  const stated = Object.fromEntries(
    [...readme.matchAll(/^\| `(--fs-\w+)` \| `([^`]+)` \|/gm)].map((m) => [m[1], m[2]]),
  );
  assert.deepEqual(stated, defined);

  const rows = [
    ...readme.matchAll(
      /^\| `\.((?:mini-)?project-card--(\w+))` \/ `\.project-page--(\w+)` \|[^|]+\| `([\d,]+)` \|/gm,
    ),
  ];
  for (const [, card, accent, page, color] of rows) {
    assert.equal(accent, page, "a row should pair the two classes of one accent");
    for (const name of [card, `project-page--${page}`]) {
      const rule = new RegExp(`\\.${name} \\{\\s*--accent-rgb: ([\\d, ]+);`).exec(css);
      assert.ok(rule, `no accent rule for .${name}`);
      assert.equal(rule[1].replace(/ /g, ""), color, `.${name}`);
    }
  }

  assert.equal(new Set(rows.map((row) => row[4])).size, rows.length, "two projects share a color");

  // The table is in homepage order, which README also spells out in words.
  const cards = [...read("index.html").matchAll(/project-card--(?!enhanced)([a-z]+)"/g)];
  assert.deepEqual(
    rows.map((row) => row[2]),
    cards.map((card) => card[1]),
    "the accent table should follow the homepage",
  );
});
