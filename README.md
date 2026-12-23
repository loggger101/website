# loganmedwardsastrophy.com

Personal portfolio site for Logan M Edwards, astronomy & astrophysics undergraduate at Florida Tech. Showcases coursework, research and deep-learning projects, mini-projects, and contact info.

**Live:** <https://www.loganmedwardsastrophy.com/>

- [Stack](#stack)
- [Local development](#local-development), [tests](#tests), [formatting](#formatting) and [deployment](#deployment)
- [Layout](#layout): what each file is for
- [Adding a project](#adding-a-project): the full checklist
- [Conventions](#conventions): the patterns that are easy to break by accident
- [License](#license)

## Stack

- Static HTML + CSS + vanilla JS: no framework, no build step, no `package.json`
- Hosted on GitHub Pages via the `CNAME` file
- Contact form: [Formspree](https://formspree.io/)
- Visitor analytics: [GoatCounter](https://www.goatcounter.com/) (privacy-respecting, no cookies), [pinned to one version](#analytics)
- Kaggle dataset stats: [refreshed by a workflow](#kaggle-stats) and read by the homepage

## Local development

From the repo root, with any current Node:

```sh
node scripts/serve.mjs
```

Then open <http://localhost:8000>, or add `--port 8001` to move it. Any static file server will show the pages, but this one mirrors GitHub Pages where it matters: unknown paths serve `404.html` with a real 404 status, and directories resolve to `index.html`. The 404 page links its CSS root-absolutely, which a generic server never exercises. The server listens on localhost only, because it serves the whole working tree, `.git` included.

## Tests

The whole suite runs locally with the same one command CI uses, on Node's built-in runner: no npm install, no dev dependencies, and no Python. Formatting is separate (see [Formatting](#formatting)).

```sh
node --test tests/*.test.js
```

| File | Checks |
|---|---|
| `tests/blackjack.test.js`, `tests/ortega.test.js` | The vanilla-JS ports `blackjack.js` and `ortega-exposure.js`: their pure logic, plus blackjack rounds played on a rigged deck through a stand-in DOM |
| `tests/css-links.test.js` | Every page links the full `css/` stylesheet, in order |
| `tests/inline-sync.test.js` | The Python inlined into `blackjack-game.html` and `ortega-exposure.html` still matches `blackjack.py` and `ortega-exposure.py`, reporting the first line that drifted |
| `tests/site.test.js` | `site.js` through a stand-in DOM: project icons update when the Back button restores the homepage from cache, tabbing to a cut-off link scrolls its row, and the contact form confirms, retries and drops spam correctly (nothing is really sent) |
| `tests/serve.test.js` | `scripts/serve.mjs` serves pages, answers unknown paths with a real 404 and malformed ones with a 400, and is still running afterwards |
| `tests/readme.test.js` | Every file, link, CSS class, function, font size and accent color this README names still exists and still has the value given here |
| `tests/site-integrity.test.js` | Everything else about the pages, listed below |

`tests/site-integrity.test.js` holds the pages to these rules:

- Every local link, image, video and `og:image` points at a file that exists, every `#anchor` names a real id, and no page repeats an id.
- Every page carries the same content security policy and the same version-pinned analytics tag.
- `sitemap.xml` lists exactly the pages that exist (all but `404.html`), each under its `<link rel="canonical">` URL.
- Each homepage card matches its page's accent and slug, and the "Next project" links follow the homepage order.
- Headline figures match the tables, counts and files behind them.
- Every title (60 characters) and description (160) is unique and short enough for a search result to show whole.
- Links on a page that read the same go to the same place.
- No stylesheet uses `outline: none`, and every box that scrolls on screen opens up in print.
- Every workflow that pushes commits is followed by `Tests`.

Pass the files rather than the `tests/` directory: a bare directory argument resolves as a module on Node 22+ and fails with `MODULE_NOT_FOUND`.

The `Tests` workflow runs the same command on every pull request and every push to `main`. It also runs after each bot workflow, because GitHub starts nothing for a commit pushed with the Actions token. It has no `paths` filter on purpose: the suite reads nearly every file in the repo, and a filter would have to be kept in step with that by hand.

## Formatting

The repo is auto-formatted with [Prettier](https://prettier.io/), configured in `.prettierrc.json`. The `Format with Prettier` workflow reformats every pull request (committing the result back to the branch) and self-heals `main` on push, so there is no manual step. To format locally before pushing:

```sh
npx prettier@3 --write "**/*.{html,css,js,mjs,json}"
```

Markdown is not covered, so this file is formatted by hand.

## Deployment

A push to `main` is a deploy: GitHub Pages publishes the branch as it stands, usually within a minute. The bots commit to `main` as well, so pull before starting work.

## Layout

### Pages

| Path | Purpose |
|---|---|
| `index.html` | Homepage: about, projects, resume, coursework, contact |
| `asteroid-belt.html`, `aspire-cures.html`, `drone-target.html`, `star-catalog.html` | Main project pages |
| `asteroid-catalog.html`, `general-research.html`, `spacecost.html`, `portfolio-website.html`, `ortega-exposure.html`, `blackjack-game.html` | Mini-project pages |
| `404.html` | Themed page that GitHub Pages serves for unknown URLs |
| `sitemap.xml`, `robots.txt` | For search engines. A workflow keeps each page's `<lastmod>` in step with git |

`asteroid-belt.html`, `asteroid-catalog.html`, `general-research.html` and `spacecost.html` describe work that lives in other repos. Their figures are a pinned snapshot, named on each page (release tag, package version or research round), and are [refreshed by hand](#figures-from-other-repos).

### Styles and scripts

| Path | Purpose |
|---|---|
| `css/_base.css` | Reset, `:root` variables, per-card accents, text links, honeypot, page backdrop |
| `css/_motion.css` | The four [sky layers](#sky-layers), their drift and their scroll parallax |
| `css/_layout.css` | Container, site header, footer, sections, buttons |
| `css/_nav.css` | Skip link, sticky primary nav, About skills chip row |
| `css/_homepage-cards.css` | Project icons and their twinkle, main and mini cards, Kaggle stats, contact form |
| `css/_minis.css` | Blackjack and Ortega widgets, and the source viewers under them |
| `css/_project-pages.css` | Metric grid, results table, sticky section nav, TL;DR, next-project card, figures |
| `css/_print.css` | [Print rules](#print) |
| `site.js` | Shared behaviour: external links, contact form, Kaggle stats, visited icons, section-nav tracking, keyboard access to scrolling boxes, sky parallax for browsers without scroll-driven animations |
| `blackjack.py`, `ortega-exposure.py` | Canonical Python sources of the two playable mini projects. Each is downloadable and also inlined in its page |
| `blackjack.js`, `ortega-exposure.js` | Vanilla-JS ports of those two, which run in the pages |

### Assets and documents

| Path | Purpose |
|---|---|
| `Logan_Edwards_Resume_ATS.pdf`, `Logan_Edwards_CV.pdf` | Public résumé and CV, linked from the homepage. See [Resume and CV dates](#resume-and-cv-dates) before renaming either |
| `assets/` | Star layers, dither noise and the galaxy. `galaxy.webp` is what the sky loads; `galaxy.svg` is the source it is rendered from |
| `assets/projects/` | Charts and videos for the project pages, one folder per project |
| `data/kaggle_stats.json` | [Dataset stats](#kaggle-stats), written by a workflow |
| `og.jpg`, `og-aspire.jpg`, `og-belt.jpg`, `og-drone.jpg`, `og-star.jpg` | 1200×630 share cards. Main project pages have their own; every other page uses `og.jpg` |
| `favicon.svg`, `favicon-16.png`, `favicon-32.png`, `apple-touch-icon.png`, `android-chrome-192.png`, `android-chrome-512.png`, `site.webmanifest` | Icons for tabs and home screens |

Charts are lossless WebP, about a third the size of the PNGs they were converted from, with identical pixels. The inline drone demo ships as both WebM/VP9 and MP4: the `<source>` order hands most browsers the smaller WebM and leaves MP4 as the fallback.

### Tooling

| Path | Purpose |
|---|---|
| `scripts/serve.mjs` | [Preview server](#local-development) |
| `scripts/render-galaxy.mjs` | Bakes `assets/galaxy.svg` to `assets/galaxy.webp` through headless Chrome. See [Sky layers](#sky-layers) |
| `scripts/generate-starfield.mjs` | Regenerates `assets/stars-far.svg`, `assets/stars-mid.svg` and `assets/stars-near.svg` |
| `scripts/generate-og-card.ps1` | Regenerates the share cards: `-Variant default`, `drone`, `star`, `aspire`, `belt` or `all` |
| `tests/` | The [test suite](#tests) |
| `.github/workflows/` | Kaggle stats, sitemap dates, resume and CV dates, tests, formatting. Every job stops after 10 minutes. Node jobs use `node-version: "lts/*"`, so they cannot strand on an end-of-life Node the way a pinned `"20"` did |
| `.prettierrc.json`, `.prettierignore` | 2-space indent, 100 columns (120 for HTML); skips `data/kaggle_stats.json` and binary files |
| `.gitattributes` | Pins text files to LF, so Prettier agrees on Windows and in CI |
| `.nojekyll` | **Required.** Without it Jekyll strips every underscore-prefixed file, which would 404 all of `css/` and leave the site unstyled. Do not delete |
| `CLAUDE.md`, `.claude/launch.json` | Rules and preview config for Claude Code |

## Adding a project

Several files have to agree about a project. The tests catch most of a half-finished one, but not its position in the grid.

1. **Page.** Copy the newest page of the same kind. Update the title, description, canonical URL, every `og:` and `twitter:` tag, and the JSON-LD block.
2. **Accent.** Pick an unused color and define both classes, as described under [Per-card accent colors](#per-card-accent-colors).
3. **Body tag.** Set `class="project-page project-page--<accent>"` and `data-mark-visited="<slug>"`.
4. **Card.** Add it at the **top** of its homepage grid, with the matching accent class, `data-project="<slug>"` and an [inline SVG icon](#project-icons).
5. **Order.** Point the page's "Next project" link at the project that used to be first, and the oldest page's link at the new one. See [Project order](#project-order).
6. **Listings.** Add the page to `sitemap.xml`, to [Pages](#pages) above and, for a main project, to `404.html`.
7. **Share card.** A main project gets a variant in `scripts/generate-og-card.ps1`. Look at the result: a title over about 18 characters runs off the edge without a warning. Mini projects use `og.jpg`.
8. **Figures.** If the numbers come from another repo, name the release on the page. See [Figures from other repos](#figures-from-other-repos).

## Conventions

### Project order

Both homepage grids list projects newest first, and each detail page's "Next project" card follows that order, looping from the oldest back to the newest:

- **Main:** asteroid belt, AspireCURES, drone, star
- **Mini:** asteroid catalog, General Research, spacecost, portfolio, Ortega, blackjack

### Figures from other repos

The pages listed under [Pages](#pages) quote numbers that change in other repos, and nothing here notices when they do. To refresh one, read every figure on the page again from the source repo's newest release, then update the release named in the page's Links section. For the asteroid belt paper, the source is its [results file](https://github.com/loggger101/asteroid-belt-gradient/blob/main/results/summary.json), and the two charts come from the same repo's `figures/` folder.

### Stylesheets

Every page links all of the `css/` modules directly from its `<head>`, in a fixed order: `_base.css` first so its custom properties are in scope, `_print.css` last so its resets win specificity ties. `tests/css-links.test.js` keeps every page's list identical. A new module goes into its `ORDER` and into every page.

There is deliberately no `style.css` entry point that `@import`s them. The browser cannot discover an `@import` until the file holding it has arrived, so that cost a whole extra round trip before first paint.

### Per-card accent colors

Each project carries one accent. A class sets `--accent-rgb`, which the stylesheets then consume via `rgba(var(--accent-rgb), ...)` for icon glows, hover halos, and media-band gradients.

| Class | Used by | Color |
|---|---|---|
| `.project-card--rose` / `.project-page--rose` | Asteroid belt paper | `244,114,182` |
| `.project-card--green` / `.project-page--green` | AspireCURES website | `30,158,150` |
| `.project-card--teal` / `.project-page--teal` | Drone target identification | `34,211,238` |
| `.project-card--blue` / `.project-page--blue` | Star cataloguing | `99,179,237` |
| `.mini-project-card--indigo` / `.project-page--indigo` | Asteroid catalog | `129,140,248` |
| `.mini-project-card--lime` / `.project-page--lime` | General Research library | `163,230,53` |
| `.mini-project-card--gold` / `.project-page--gold` | spacecost | `246,213,92` |
| `.mini-project-card--purple` / `.project-page--purple` | Portfolio website | `183,148,244` |
| `.mini-project-card--amber` / `.project-page--amber` | Ortega exposure | `246,173,85` |
| `.mini-project-card--red` / `.project-page--red` | Blackjack | `252,129,129` |

The card class goes on the homepage card and lives in `css/_base.css`. The page class goes on the detail page's `<body>`, where it colors the in-page nav and TL;DR card, and lives in `css/_project-pages.css`. A project needs both.

Every detail page's `<body>` also carries the plain `project-page` class. That one is not about color: it flags "this page has a sticky in-page `.section-nav`", which is what the taller anchor `scroll-margin-top` in `css/_project-pages.css` keys off. Omit it and anchor jumps will tuck headings under the sticky bar.

### Project icons

Each icon on a homepage card is an inline SVG line drawing (`<svg class="project-icon" viewBox="0 0 24 24">`), not a Unicode character. Glyphs came from whatever font each OS had, so their sizes and weights never matched and some turned into colour emoji on phones.

Draw a new one on the same 24-unit grid as outlines only, with `class="fill"` reserved for small solid details. Stroke width, caps and colour all come from `.project-icon` in `css/_homepage-cards.css`, and hover tints it with the card's accent.

An icon twinkles until the visitor has seen that project. Two things write the `projectIconUsed:<slug>` flag to localStorage:

1. **A click on the homepage:** `setUpProjectIconVisitedState()` in `site.js`, using the icon's `data-project`.
2. **A direct visit to the page:** `markSubpageVisited()`, using the `data-mark-visited` on its `<body>`.

Both attributes must hold the same slug. The icon then picks up `.is-visited` on the next homepage visit.

### Type scale

`css/_base.css` defines the font sizes as tokens on `:root`, and every rem-valued `font-size` in the other modules resolves to one of them. There are no loose rem sizes, so a typography change is a one-line edit.

| Token | Size | Typical use |
|---|---|---|
| `--fs-2xs` | `0.78rem` | Uppercase eyebrow labels: `.tag`, `.tl-dr__label`, `.overlay-label` |
| `--fs-xs` | `0.84rem` | Fine print: metric labels and hints, footer, `.section-nav` pills, form labels |
| `--fs-sm` | `0.92rem` | The workhorse. Most body and UI text, tables, chips, small buttons |
| `--fs-md` | `1rem` | Buttons, section intros, card headings, tagline |
| `--fs-lg` | `1.1rem` | Sub-headings, `.contact-formTitle`, `.next-project__title` |
| `--fs-xl` | `1.4rem` | `.section h2`, compact metric values |
| `--fs-2xl` | `1.6rem` | `.metric__value` |
| `--fs-3xl` | `2rem` | `.etc-result__value` |

The steps are tight at the bottom (about 1.09x apart) because nearly all UI text lives between `0.78rem` and `1rem` and needs fine gradations there; the display end is sparse because only a couple of things use it.

Two kinds of declaration deliberately stay outside the scale. `.site-title` keeps a fluid `clamp()`. A few use `em`, because they size against the text they sit inside rather than against the page: `.site-nav__brand::before`, `.source-viewer > summary::before`, inline `.section code`, and the printed link addresses. Converting those to tokens would decouple them from the text they belong to.

### Sticky nav

`--site-nav-h` (in `css/_base.css`) is the height of the sticky primary nav, and `.site-nav` sets `height` from it rather than deriving height from padding. The project pages' `.section-nav` pins at `top: var(--site-nav-h)` so the two bars stack flush. If the primary nav ever grows a row, change the variable, not the padding.

`.section-nav` styles the **pinned** look by default: a frosted tray, with the same tint and blur as `.site-nav` so the pair reads as one bar. `setUpSectionNavSpy()` in `site.js` adds `.is-unpinned` while the bar is still travelling with the page, which strips the tray back to a bare chip row, and adds `.has-spy` one frame after the first state settles so the cross-fade never runs on page load. That default direction is deliberate: with JS off the tray stays on, and body copy never scrolls visibly behind the pills.

### Keyboard access

A box that scrolls only answers to a pointer unless something focuses it, which leaves keyboard users unable to reach the off-screen part (WCAG 2.1.1 Keyboard). Two kinds of box here scroll, and they are handled differently on purpose:

- **The source viewers** always overflow, by over a thousand pixels, so their `<pre>` carries a static `tabindex="0"`, `role="region"` and `aria-label` in the markup. Being static, it still works with JS off.
- **The results tables** are `width: 100%` and only spill on the narrowest screens, 320px and below, or with enlarged text. A static tab stop would be an empty one almost everywhere, so `setUpScrollableRegions()` in `site.js` grants `tabindex`, `role` and `aria-label` only while a `.results-tableWrap` actually overflows, and withdraws them when it stops.

A table's name is authored in the HTML as `data-region-label` rather than `aria-label`, because browsers drop `aria-label` on a bare `<div>`. It is promoted to a real `aria-label` only when the box gains the role that can carry it.

The primary menu and the project pages' section row scroll too, but their links are already tab stops. There `setUpRowFocusReveal()` scrolls a link clear of the row's edge when it takes keyboard focus, because browsers leave the row alone if even a sliver of the link shows.

Every focusable thing needs a visible focus state, so never write `outline: none`. Fields, summaries and footer pills show focus with a glow or a border colour, which high-contrast modes discard, so they pair it with `outline: var(--focus-outline-fallback)`: transparent normally, painted in the system colour there.

### Sky layers

Four fixed layers sit behind the content: galaxy, far stars, mid and near stars, and a dither overlay. Forced-colours mode drops all four.

- **Depth.** Their z-index range, 4 to 7, is load-bearing. `body` has an opaque `background-color` and is a positioned sibling, so a layer below 4 risks painting behind it and never being seen, while content sits at 10.
- **Two motions, two properties.** The drift animates `transform` and the scroll parallax animates `translate`, because two animations on the same property do not blend: the later one just wins.
- **Drift alternates.** A `normal` infinite animation snaps from its end value back to the start each cycle, which showed as the whole star field jumping 60px every 44 seconds. Translating by exactly one tile would hide the wrap but needs 1500px of overscan, so the layers drift back the way they came, with `ease-in-out` bringing velocity to zero at the turn.
- **Parallax fallback.** Engines without `animation-timeline` (Firefox) take a `@supports not` branch driven by `--sky-scroll`, which `site.js` publishes. Both sides feature-detect on the same query, so exactly one is ever live.
- **Text first.** Every layer is held at `visibility: hidden` for its first frame and then faded in, so text paints without waiting for the sky to rasterise. That took the homepage's first contentful paint from about 1050ms to 600ms in Chrome. It has to be visibility, because an opacity-0 layer is still rasterised, and the reveal leads every animation list because a shorthand replaces the whole list.

Two of the images are generated, so edit the source and re-run the script:

- `node scripts/render-galaxy.mjs` bakes the galaxy (set `CHROME=` if Chrome is not on a default path). Edit `assets/galaxy.svg`, re-run, and commit both. Rasterising the SVG live measured about 2.7s against 55ms for the WebP, a cost paid per visitor that scales with device pixel ratio. Baking also sidesteps engines disagreeing on `feTurbulence`.
- `node scripts/generate-starfield.mjs` writes the star layers. It is seeded, so a re-run reproduces the committed files byte for byte; change `SEED` or a layer's settings to reroll the sky. Stars near a tile edge are redrawn on the opposite side so the repeat stays seamless.

### Print

The site is light-on-dark and browsers do not print background colours, so without `css/_print.css` every page would print `#f5f5f5` text onto white paper. It inverts to ink-on-paper rather than forcing the dark theme through with `print-color-adjust`.

Two things to know before editing it. The `.site-title` glyphs are painted by a clipped gradient behind `-webkit-text-fill-color: transparent`, so resetting `color` alone still prints nothing. And paper does not scroll, so any box with a `max-height` or hidden overflow on screen has to be opened up here.

### Playable mini projects

`blackjack.py` and `ortega-exposure.py` each exist in three places: the file, the copy inlined in the page for search engines and readers, and the JavaScript port. Change the Python first, then the inlined copy, then the port. `tests/inline-sync.test.js` compares the first two; the ports have tests of their own.

### Resume and CV dates

The homepage's `#resume` section offers two PDFs, and neither "Updated <Month Year>" line is written by hand. `.github/workflows/update-resume-date.yml` rewrites each one from the date of the last commit to the PDF it describes.

- **Replace a PDF in place.** Both filenames are intentionally undated, so every existing link keeps working and the date updates itself.
- **Pairing is by `data-doc`.** `<p class="resume-updated" data-doc="cv">` is matched to `Logan_Edwards_CV.pdf` through the `DOCS` map in that workflow, so the two lines cannot take each other's date.
- **To add a third document,** drop the PDF in the root, add a `data-doc` line beside its buttons, then add one row to `DOCS` and one path to the workflow's `paths:` filter. The workflow fails if a key matches no tag, or more than one.

That bot commit changes `index.html`, and GitHub starts no push-triggered workflow for commits made with `GITHUB_TOKEN`, so `update-sitemap.yml` also listens for this workflow finishing. Otherwise the homepage's `<lastmod>` would lag behind.

### Kaggle stats

`.github/workflows/kaggle-stats.yml` runs every 6 hours and writes `data/kaggle_stats.json`, which the homepage reads via `fetch()`. A run that finds the same numbers leaves the file untouched, so it makes no commit and no deploy; `updatedAt` is therefore the last time a number changed, and nothing on the site reads it. If Kaggle's response is missing a count, the workflow fails and leaves the file alone rather than writing a 0.

### Analytics

Every page loads GoatCounter's versioned `count.v5.js` with an integrity hash. Do not switch to plain `count.js`: that file is updated in place, and the day it changes the hash stops matching and browsers silently refuse to run it.

## License

MIT. See [LICENSE](LICENSE). The code is freely reusable; the page content (project descriptions, figures, videos, resume and CV) belongs to Logan M Edwards.
