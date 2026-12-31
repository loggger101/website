/* tests/inline-sync.test.js: the inlined .py sources match their files.

   blackjack-game.html and ortega-exposure.html each inline the full Python
   source they describe, in a source-viewer <pre><code> block, so crawlers and
   no-JS visitors can read it. The canonical copy is the .py file beside the
   page (also offered as a download), and nothing but this test stops the two
   from drifting apart. It also checks that each page says what its download
   needs installed to run.

   This used to be a Python step that only ran in CI. As a node:test it runs
   with the rest of the suite, locally too, on a machine with no Python.

   Run with: `node --test tests/*.test.js` */

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");

const PAIRS = [
  ["blackjack-game.html", "python/blackjack.py"],
  ["ortega-exposure.html", "python/ortega-exposure.py"],
];

const BLOCK_RE = /<pre[^>]*><code class="source-viewer__code">([\s\S]*?)<\/code><\/pre>/;

/* Just the entities escaped source code can need. Anything else fails the
   test rather than passing through undecoded, so a new entity in the markup
   cannot make the comparison quietly wrong. */
const NAMED = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (entity, body) => {
    if (body[0] === "#") {
      const hex = body[1] === "x" || body[1] === "X";
      return String.fromCodePoint(parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10));
    }
    if (body in NAMED) return NAMED[body];
    throw new Error(`unsupported HTML entity ${entity}`);
  });
}

const trimTrailingNewlines = (s) => s.replace(/\n+$/, "");

for (const [page, source] of PAIRS) {
  test(`inline-sync: ${page} inlines ${source} verbatim`, () => {
    const html = fs.readFileSync(path.join(ROOT, page), "utf8");
    const match = html.match(BLOCK_RE);
    assert.ok(match, `${page}: no source-viewer <pre><code> block found`);

    const file = fs.readFileSync(path.join(ROOT, source), "utf8");
    const original = trimTrailingNewlines(file).split("\n");
    const inlined = trimTrailingNewlines(decode(match[1])).split("\n");

    // Point at the first line that differs: a whole-file string diff of a
    // few hundred lines buries it.
    const at = original.findIndex((line, i) => line !== inlined[i]);
    if (at !== -1 || inlined.length !== original.length) {
      const line = at === -1 ? Math.min(inlined.length, original.length) : at;
      assert.fail(
        `${page} has drifted from ${source} at line ${line + 1}:\n` +
          `  ${source}: ${JSON.stringify(original[line])}\n` +
          `  ${page}:   ${JSON.stringify(inlined[line])}`,
      );
    }
  });
}

/* Colab has these packages ready. On a computer without them the download stops
   at its first import, so the page has to name them. */
const COMES_WITH_PYTHON = ["math", "random", "time"];

for (const [page, source] of PAIRS) {
  test(`${page} names every package ${source} needs`, () => {
    const file = fs.readFileSync(path.join(ROOT, source), "utf8");
    const packages = [...file.matchAll(/^(?:import|from) (\w+)/gm)]
      .map((m) => m[1])
      .filter((name) => !COMES_WITH_PYTHON.includes(name));
    assert.ok(packages.length > 0, `${source}: found no package`);

    const html = fs.readFileSync(path.join(ROOT, page), "utf8");
    const intro = html.split('id="source"')[1].split("<details")[0].toLowerCase();
    for (const name of new Set(packages)) {
      assert.ok(
        intro.includes(name.toLowerCase()),
        `${page}: the Source section leaves out ${name}`,
      );
    }
  });
}
