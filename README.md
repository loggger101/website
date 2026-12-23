# loganmedwardsastrophy.com

Personal portfolio site for Logan M Edwards, astronomy & astrophysics undergraduate at Florida Tech. Showcases coursework, deep-learning research projects, mini-projects, and contact info.

**Live:** <https://www.loganmedwardsastrophy.com/>

## Stack

- Static HTML + CSS + vanilla JS: no framework, no build step
- Hosted on GitHub Pages via the `CNAME` file
- Contact form: [Formspree](https://formspree.io/)
- Visitor analytics: [GoatCounter](https://www.goatcounter.com/) (privacy-respecting, no cookies). Every page loads the versioned `count.v5.js` with an integrity hash. Do not switch to plain `count.js`: that file is updated in place, and the day it changes the hash stops matching and browsers silently refuse to run it
- Kaggle dataset stats: pulled every 6 hours by `.github/workflows/kaggle-stats.yml` and written to `data/kaggle_stats.json`, which the homepage reads via `fetch()`. A run that finds the same numbers leaves the file untouched, so it makes no commit and no Pages deploy; `updatedAt` is therefore the last time a number changed, and nothing on the site reads it

## Layout

| Path | Purpose |
|---|---|
| `index.html` | Homepage (about, coursework, projects, resume, contact) |
| `aspire-cures.html`, `drone-target.html`, `star-catalog.html` | Main project detail pages |
| `asteroid-catalog.html`, `general-research.html`, `spacecost.html`, `portfolio-website.html`, `ortega-exposure.html`, `blackjack-game.html` | Mini-project detail pages. The first three are write-ups of the economicspace sub-repos; their figures are a pinned snapshot, named on each page (release tag, package version or research round), and are refreshed by hand |
| `blackjack.py` | Canonical Python source for the blackjack mini-project; downloadable from the page and inlined for SEO in `blackjack-game.html` (keep them in sync) |
| `blackjack.js` | Vanilla-JS port of `blackjack.py` that powers the in-browser game on `blackjack-game.html` |
| `ortega-exposure.py` | Canonical Python source for the Ortega exposure-time calculator; downloadable and inlined for SEO in `ortega-exposure.html` (keep in sync) |
| `ortega-exposure.js` | Vanilla-JS port of `ortega-exposure.py` that powers the in-browser calculator on `ortega-exposure.html` |
| `Logan_Edwards_Resume_ATS.pdf` | Public résumé served directly from the homepage's Resume & CV section (replaces the prior Google Drive link) |
| `Logan_Edwards_CV.pdf` | Public CV, served from the same section. Deliberately undated in the filename so the URL stays stable across updates: replace the file in place and the displayed date follows from git |
| `css/_*.css` | The stylesheet, in eight modules. Every page links all eight directly from its `<head>`, in a fixed order: `_base.css` first so its custom properties are in scope, `_print.css` last so its resets win specificity ties. There is deliberately no `style.css` entry point that `@import`s them: the browser cannot discover an `@import` until the file holding it has arrived, so that cost a whole extra round trip before first paint. `tests/css-links.test.js` keeps the eleven copies of the list identical; a new module goes into its `ORDER` and into every page |
| `css/_base.css` | Reset, `:root` CSS vars + per-card accent palette, honeypot, html/body base backdrop |
| `css/_motion.css` | The four fixed sky layers (galaxy, far stars, mid + near stars, dither overlay), their z-order, their drift keyframes, and the scroll-linked parallax layered on top of the drift. The z-index range 4-7 is load-bearing: `body` has an opaque `background-color` and is a positioned sibling, so a layer below 4 paints behind it and is never seen, while content sits at 10. The drift animates `transform` and the scroll parallax animates `translate`, deliberately: two animations on the same property do not blend, the later one just wins. The drift also runs `alternate`: a `normal` infinite animation snaps from its end value back to the start each cycle, which showed as the whole star field jumping 60px every 44 seconds. Translating by exactly one tile period would hide the wrap but needs 1500px of overscan, so the layers drift back the way they came instead, with `ease-in-out` bringing velocity to zero at the turn. Engines without `animation-timeline` (Firefox) take a `@supports not` branch driven by `--sky-scroll`, which site.js publishes; both sides feature-detect on the same query, so exactly one is ever live. Every layer is also held at `visibility: hidden` for its first frame and then faded in, so text paints without waiting for the sky to rasterise: that took the homepage's first contentful paint from ~1050ms to ~600ms in Chrome. The hold has to be visibility, because an opacity-0 layer is still rasterised, and the reveal leads every animation list because a shorthand replaces the whole list. Forced-colours mode drops all four layers |
| `css/_layout.css` | Container, site header, footer, sections, buttons |
| `css/_nav.css` | Skip link, sticky primary nav, About skills chip row |
| `css/_homepage-cards.css` | Project icon link + twinkle, flagship and mini cards, homepage expansions, Kaggle stats + contact form |
| `css/_minis.css` | Blackjack and Ortega in-page playable widgets |
| `css/_project-pages.css` | Metric grid, results table, sticky section nav, TL;DR, next-project card, figures |
| `css/_print.css` | Print rules. The site is light-on-dark and browsers do not print background colours, so without this every page printed `#f5f5f5` text onto white paper. Inverts to ink-on-paper rather than forcing the dark theme through with `print-color-adjust`. Note the `.site-title` reset: its glyphs are painted by a clipped gradient behind `-webkit-text-fill-color: transparent`, so resetting `color` alone still prints nothing |
| `site.js` | Small UX helpers (external-link handling, Formspree submit, Kaggle-stats render, project icon visited-state, section-nav scroll-spy, keyboard access for overflowing scroll boxes and link rows, and the background sky-parallax fallback for engines without CSS scroll-driven animations) |
| `assets/` | Parallax SVGs (stars-far/mid/near, noise), the baked `galaxy.webp` the sky actually loads plus the `galaxy.svg` it is rendered from and per-project media under `assets/projects/{drone,star}/` (confusion matrices and training curves as lossless WebP, a third the size of the PNGs they were converted from with identical pixels; demo videos + the poster frame the drone demo shows before playback). The inline drone demo ships as both WebM/VP9 and MP4; the `<source>` order hands most browsers the smaller WebM and leaves MP4 as the fallback |
| `data/kaggle_stats.json` | Auto-updated dataset stats. If Kaggle's response is missing a count, the workflow fails and leaves the file alone rather than writing a 0 |
| `sitemap.xml`, `robots.txt` | SEO basics |
| `404.html` | Themed fallback page served by GitHub Pages for unknown URLs |
| `.nojekyll` | Empty marker that disables Jekyll on GitHub Pages. **Required**: without it Jekyll strips every underscore-prefixed file from the build, which would 404 all of `css/_*.css` and leave the site unstyled. Do not delete |
| `scripts/serve.mjs` | Dependency-free local preview server (`node scripts/serve.mjs`, add `--port 8001` to move it). Mirrors GitHub Pages where it matters: unknown paths serve `404.html` with a real 404 status, and directories resolve to `index.html`. That first one matters because `404.html` links its CSS root-absolutely, which a generic static server never exercises. Listens on localhost only, because it serves the whole working tree, `.git` included |
| `scripts/render-galaxy.mjs` | Bakes `assets/galaxy.svg` to `assets/galaxy.webp` via headless Chrome (`node scripts/render-galaxy.mjs`; set `CHROME=` if it is not on a default path). The SVG is the editable source, the WebP is what ships: rasterising the SVG live measured ~2.7s against 55ms for the WebP, a cost paid per visitor that scales with device pixel ratio. Baking also sidesteps engines disagreeing on `feTurbulence`. Edit the SVG, re-run, commit both |
| `scripts/generate-starfield.mjs` | Regenerates `assets/stars-{far,mid,near}.svg`. Run with `node scripts/generate-starfield.mjs`. Seeded, so a re-run reproduces the committed files byte for byte; change `SEED` or a layer's knobs to reroll the sky. Stars near a tile edge are redrawn on the opposite side so the repeat stays seamless |
| `scripts/generate-og-card.ps1` | Regenerates the 1200×630 social-share cards (`og.jpg`, `og-drone.jpg`, `og-star.jpg`, `og-aspire.jpg`). Takes `-Variant default\|drone\|star\|aspire\|all`. Outputs JPEG at quality 88 (~50 KB each). The homepage and mini-project pages use `og.jpg`; the flagship project pages use their per-project variant |
| `.prettierrc.json`, `.prettierignore` | Prettier config: 2-space indent, 100-col (120 for HTML); ignores the auto-generated `data/kaggle_stats.json` and binary assets |
| `tests/` | The whole check suite, run by `node --test tests/*.test.js` (see [Tests](#tests)) |
| `.github/workflows/` | Kaggle stats refresh, sitemap-lastmod & resume/CV-date auto-update, the test suite, and Prettier auto-formatting. Node jobs use `node-version: "lts/*"` rather than a pinned major, so they cannot strand on an end-of-life Node the way a pinned `"20"` did |
| `.claude/launch.json` | Preview config for Claude Code: runs `scripts/serve.mjs` on port 8000 |

## Conventions

A few non-obvious patterns scattered across the codebase, documented here so they survive future edits:

### Project order

Both homepage grids list projects newest first, and each detail page's "Next project" card follows that order, looping from the oldest back to the newest. Main projects run AspireCURES, drone, star; mini projects run asteroid catalog, General Research, spacecost, portfolio, Ortega, blackjack. A new project goes at the top of its grid, and its page's next link points at the project that used to be first. The previous oldest page's link, which loops back to the top, then points at the new one.

### Per-card accent colors

Project and mini-project cards each carry one accent class. The class sets `--accent-rgb`, which the stylesheets then consume via `rgba(var(--accent-rgb), ...)` for icon glows, hover halos, and media-band gradients. Available classes:

| Class | Used by | Color |
|---|---|---|
| `.project-card--teal` / `.project-page--teal` | Drone target identification | `34,211,238` |
| `.project-card--blue` / `.project-page--blue` | Star cataloguing | `99,179,237` |
| `.project-card--green` / `.project-page--green` | AspireCURES website | `30,158,150` |
| `.mini-project-card--amber` / `.project-page--amber` | Ortega exposure | `246,173,85` |
| `.mini-project-card--red` / `.project-page--red` | Blackjack | `252,129,129` |
| `.mini-project-card--purple` / `.project-page--purple` | Portfolio website | `183,148,244` |
| `.mini-project-card--indigo` / `.project-page--indigo` | Asteroid catalog | `129,140,248` |
| `.mini-project-card--gold` / `.project-page--gold` | spacecost | `246,213,92` |
| `.mini-project-card--lime` / `.project-page--lime` | General Research library | `163,230,53` |

`project-card--*` / `mini-project-card--*` is for the homepage card; `project-page--*` is for the detail page's `<body>` and propagates the same accent through the in-page nav and TL;DR card. The two families live in different files: the card modifiers in `css/_base.css`, the page modifiers in `css/_project-pages.css`. When adding a new project, define a new modifier class (or reuse one) and apply both variants.

Every detail page's `<body>` also carries the plain `project-page` class alongside its color modifier. That one is not about color: it flags "this page has a sticky in-page `.section-nav`", which is what the taller anchor `scroll-margin-top` in `css/_project-pages.css` keys off. Omit it and anchor jumps will tuck headings under the sticky bar.

### Type scale

`css/_base.css` defines eight font-size tokens on `:root`, and every rem-valued `font-size` in the other modules resolves to one of them. There are no loose rem font sizes left, so a typography change is a one-line edit rather than a hunt across seven files.

| Token | Size | Typical use |
|---|---|---|
| `--fs-2xs` | `0.78rem` | Uppercase eyebrow labels: `.tag`, `.tl-dr__label`, `.overlay-label` |
| `--fs-xs` | `0.84rem` | Fine print: metric labels/hints, footer, `.section-nav` pills, form labels |
| `--fs-sm` | `0.92rem` | The workhorse. Most body and UI text, tables, chips, small buttons |
| `--fs-md` | `1rem` | Buttons, section intros, card headings, tagline |
| `--fs-lg` | `1.1rem` | Sub-headings, `.contact-formTitle`, `.next-project__title` |
| `--fs-xl` | `1.4rem` | `.section h2`, compact metric values |
| `--fs-2xl` | `1.6rem` | `.metric__value` |
| `--fs-3xl` | `2rem` | `.etc-result__value` |

The steps are tight at the bottom (about 1.09x apart) because nearly all UI text lives between `0.78rem` and `1rem` and needs fine gradations there; the display end is sparse because only a couple of things use it.

Four declarations deliberately stay outside the scale, and should be left that way. `.site-title` keeps a fluid `clamp()`. Three are in `em` because they size against whatever they sit inside rather than against the page: `.site-nav__brand::before`, `.source-viewer > summary::before`, and inline `.section code`. Converting those to tokens would decouple them from the text they belong to.

### Sticky nav offsets

`--site-nav-h` (in `css/_base.css`) is the height of the sticky primary nav, and `.site-nav` sets `height` from it rather than deriving height from padding. The project pages' `.section-nav` pins at `top: var(--site-nav-h)` so the two bars stack flush. If the primary nav ever grows a row, change the variable, not the padding.

### Section-nav pinned state

`.section-nav` styles the **pinned** look by default (frosted tray, same tint and blur as `.site-nav` so the pair reads as one bar). `setUpSectionNavSpy()` in `site.js` adds `.is-unpinned` whenever the bar is still travelling with the page, which strips the tray back to a bare chip row, and adds `.has-spy` one frame after the first state settles so the cross-fade never runs on page load. That default direction is deliberate: with JS off the tray stays on, and body copy never scrolls visibly behind the pills.

### Keyboard access for scrolling boxes

A box that scrolls only answers to a pointer unless something focuses it, which leaves keyboard users unable to reach the off-screen part (WCAG 2.1.1 Keyboard). Two kinds of box here scroll, and they are handled differently on purpose:

- The inlined `.py` source viewers overflow by thousands of pixels at every viewport, so their `<pre>` carries a static `tabindex="0"` / `role="region"` / `aria-label` in the markup. Being static, it still works with JS off.
- The results tables are `width: 100%` and only spill below roughly 280px, so a static tab stop would be an empty one almost everywhere. `setUpScrollableRegions()` in `site.js` grants `tabindex`, `role`, and `aria-label` only while a `.results-tableWrap` actually overflows, and withdraws them when it stops, re-checking on resize.

The name is authored in the HTML beside its table either way, but the tables hold it as `data-region-label` rather than `aria-label`: on a bare `<div>` (implicit `role=generic`) browsers drop `aria-label`, the same trap noted for the Kaggle glyphs in `site.js`. So the label is only promoted to a real `aria-label` at the moment the box gains the role that can carry it, and all three attributes come and go together. Both boxes get a `:focus-visible` ring: a focusable element with no visible focus state is worse than one that was never focusable.

The primary menu and the project pages' section row scroll too, but their links are already tab stops. There `setUpRowFocusReveal()` scrolls a link clear of the row's edge when it takes keyboard focus, because browsers leave the row alone if even a sliver of the link shows.

Never write `outline: none` on a focus style. Fields, summaries and footer pills show focus with a glow or a border colour, which high-contrast modes discard, so they pair it with `outline: var(--focus-outline-fallback)`: transparent normally, painted in the system colour there.

### Resume and CV dates

The homepage's `#resume` section offers two PDFs, and neither "Updated <Month Year>" line is written by hand. `.github/workflows/update-resume-date.yml` rewrites each one from the git mtime of the PDF it describes, so a date cannot drift from the file it claims to describe.

The pairing is by `data-doc`: `<p class="resume-updated" data-doc="cv">` is matched to `Logan_Edwards_CV.pdf` through the `DOCS` map in that workflow. Matching on the attribute rather than on the whole tag is what keeps the two lines from being rewritten to each other's date, and it survives any future attribute reordering.

To add a third document: drop the PDF in the root, add a `data-doc` line beside its buttons, then add one row to `DOCS` and one path to the workflow's `paths:` filter. The workflow fails loudly if a `data-doc` key has no matching tag, or if a key matches more than one, so a half-finished addition cannot ship silently.

Both filenames are intentionally undated. Replacing a PDF in place keeps every existing link working, and the displayed date updates itself from the commit. That bot commit changes `index.html`, and GitHub starts no push-triggered workflow for commits made with `GITHUB_TOKEN`, so `update-sitemap.yml` also listens for this workflow finishing; otherwise the homepage's `lastmod` would lag behind.

### Visited-icon localStorage hook

Each project icon on the homepage twinkles until the user has visited that project's page. Two mechanisms write the "visited" flag:

1. **Click on the homepage**: `site.js` `setUpProjectIconVisitedState()` writes `projectIconUsed:<slug>=1` when a project icon link is clicked.
2. **Direct subpage visit**: each subpage declares `<body data-mark-visited="<slug>">`; `site.js` `markSubpageVisited()` reads that attribute on load and writes the same key.

When adding a new project page, set `data-mark-visited="<slug>"` on `<body>` and `data-project="<slug>"` on the homepage icon link: same slug. The icon will pick up `.is-visited` styling automatically on the next homepage visit.

The symbol inside that link is an inline SVG line icon (`<svg class="project-icon" viewBox="0 0 24 24">`), not a Unicode character: glyphs came from whatever font each OS had, so their sizes and weights never matched and some turned into colour emoji on phones. Draw a new one on the same 24-unit grid as outlines only, with `class="fill"` reserved for small solid details; stroke width, caps and colour all come from `.project-icon` in `css/_homepage-cards.css`, and hover tints it with the card's accent.

## Local development

The site is fully static. From the repo root:

```sh
node scripts/serve.mjs
```

Then open <http://localhost:8000>. Any static file server will show the pages, but this one mirrors GitHub Pages' 404 handling (see `scripts/serve.mjs` above), which a generic server does not.

## Tests

The whole suite runs locally with the same one command CI uses, on Node's built-in runner: no npm install, no dev dependencies, and no Python. Formatting is separate (see [Formatting](#formatting)).

```sh
node --test tests/*.test.js
```

| File | Checks |
|---|---|
| `tests/blackjack.test.js`, `tests/ortega.test.js` | The vanilla-JS ports `blackjack.js` and `ortega-exposure.js`: their pure logic, plus blackjack rounds played on a rigged deck through a stand-in DOM |
| `tests/css-links.test.js` | Every page links the full `css/` stylesheet, in order |
| `tests/inline-sync.test.js` | The Python inlined into `blackjack-game.html` / `ortega-exposure.html` still matches `blackjack.py` / `ortega-exposure.py`, reporting the first line that drifted |
| `tests/site.test.js` | `site.js` through a stand-in DOM: project icons update when the Back button restores the homepage from cache, and tabbing to a cut-off link scrolls its row |
| `tests/serve.test.js` | `scripts/serve.mjs` serves pages, answers unknown paths with a real 404 and malformed ones with a 400, and is still running afterwards |
| `tests/site-integrity.test.js` | Every local link, image, video and `og:image` points at a file that exists; every `#anchor` names a real id; no page repeats an id; every page carries the same content security policy and the same version-pinned analytics tag; `sitemap.xml` lists exactly the pages that exist (all but `404.html`), each under its `<link rel="canonical">` URL; every workflow that pushes commits is followed by `Tests`; no stylesheet uses `outline: none` |

Pass the files rather than the `tests/` directory: a bare directory argument resolves as a module on Node 22+ and fails with `MODULE_NOT_FOUND`. The `Tests` workflow runs the same command on every pull request and every push to `main`. It also runs after each bot workflow, because GitHub starts nothing for a commit pushed with the Actions token. The workflow has no `paths` filter on purpose: the suite reads nearly every file in the repo, and a filter would have to be kept in step with that by hand.

## Formatting

The repo is auto-formatted with [Prettier](https://prettier.io/). See `.prettierrc.json`. The `Format with Prettier` GitHub Action reformats every pull request (committing the result back to the branch) and self-heals `main` on push, so there's no manual step. To format locally before pushing:

```sh
npx prettier@3 --write "**/*.{html,css,js,mjs,json}"
```

## License

MIT. See [LICENSE](LICENSE). The code is freely reusable; the page content (project descriptions, resume, photos, etc.) belongs to Logan M Edwards.
