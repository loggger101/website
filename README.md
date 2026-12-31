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

Then open <http://localhost:8000>, or add `--port 8001` to move it. Any static file server will show the pages, but this one mirrors GitHub Pages where it matters: unknown paths serve `404.html` with a real 404 status, directories resolve to `index.html`, and a page also answers at its address without the extension. The 404 page links its CSS root-absolutely, which a generic server never exercises. The server listens on localhost only, because it serves the whole working tree, `.git` included.

## Tests

The whole suite runs locally with the same one command CI uses, on Node's built-in runner: no npm install, no dev dependencies, and no Python. Formatting is separate (see [Formatting](#formatting)).

```sh
node --test tests/*.test.js
```

| File | Checks |
|---|---|
| `tests/blackjack.test.js` | `js/blackjack.js`: the deck, hand totals, and every way a round, a bet or a game can end, played on a rigged deck through a stand-in DOM. Also that the game says what `python/blackjack.py` says, apart from four corrected spellings |
| `tests/ortega.test.js` | `js/ortega-exposure.js`: its tables match `python/ortega-exposure.py`, its answers reach the requested signal-to-noise for every filter and lunar age and are written the same way in every country, and the page explains inputs it cannot use |
| `tests/css-links.test.js` | Every page links the full `css/` stylesheet, in order |
| `tests/inline-sync.test.js` | The Python inlined into `blackjack-game.html` and `ortega-exposure.html` still matches the file in `python/`, reporting the first line that drifted, and each page names the packages its script needs |
| `tests/site.test.js` | `js/site.js` through a stand-in DOM: new-tab links, Kaggle counts, visited project icons, the section row, link rows and wide tables under the keyboard, the sky fallback, and the contact form (nothing is really sent) |
| `tests/serve.test.js` | `scripts/serve.mjs` answers as GitHub Pages does, with the right status and file type, survives malformed addresses, cannot be reached from the network, and suggests another port when its own is taken |
| `tests/readme.test.js` | Every file, link, CSS class, function, font size and accent color this README names still exists and still has the value given here, no two projects share a color, every page with figures from another repo has a row saying [where they are](#figures-from-other-repos), and no words are lost when GitHub shows the file |
| `tests/page-markup.test.js` | What each page needs of its own, listed below |
| `tests/site-integrity.test.js` | How the pages fit together, listed below |

`tests/page-markup.test.js` is for what gets forgotten when a new page starts as a copy of an old one. It holds each page to these rules:

- The menu, footer menu, icons, theme colors, `js/site.js` and skip link are there, and the same as everywhere else.
- The share card and the JSON-LD block name that page, not the one it was copied from, and only `404.html` is hidden from search engines. No two pages share a description, keywords or a repo link in their JSON-LD.
- A page that runs a tool or game of its own is a `WebApplication` in its JSON-LD, and no other page is.
- `scripts/generate-og-card.ps1` has a variant for every share image, and each figure on a card is a rounding of one in its page's "At a glance" box.
- Every tag is closed in order, there is one `<h1>`, and no heading level is skipped.
- Every image and video has a description and its real width and height.
- The section row lists every section in order, and every table has a caption, a name for when it scrolls, and column scopes for screen readers.
- A project's card, its "Next project" link and its `404.html` entry use the name a visitor sees.
- Every homepage card has a subtitle, a Tech line and a link.
- The buttons on a project's page lead to its own repo and dataset, the ones its card and JSON-LD name, and no two projects share a chart folder.
- A browser's autofill cannot reach the contact form's two hidden trap fields.
- The contact form, the calculator and the game each say so, in one message, when their script never arrives or is switched off.
- The calculator announces its answer together with the answer's name.
- Nothing on a project page has a tag, class or id that makes a browser's reader view drop it.
- There are no em-dashes in the prose and no links over plain `http`.

`tests/site-integrity.test.js` holds the pages to these:

- Every local link, image, video and `og:image` points at a file that exists, every `#anchor` names a real id, and no page repeats an id.
- Every page carries the same content security policy and the same version-pinned analytics tag.
- `sitemap.xml` lists exactly the pages that exist (all but `404.html`), each under its `<link rel="canonical">` URL and with a `<lastmod>` date.
- Each homepage card matches its page's accent and slug and has an SVG icon of its own, and the "Next project" links follow the homepage order. The main grid opens with its two pinned projects.
- Headline figures match the tables, counts and files behind them, and one given twice on a page is the same both times. A figure that is only in another repo cannot be checked here.
- Every title (60 characters) and description (160) is unique and short enough for a search result to show whole.
- Links on a page that read the same go to the same place.
- The whole of a homepage card opens its project, not only the band at its top.
- Every box that scrolls can be reached and scrolled by keyboard. A new one fails the test until it is given a way in.
- A page title is held to the width of the window, so its words stay whole when a phone's text size is turned up.
- In high contrast, where backgrounds are dropped, a button keeps a border and the current section keeps its highlight.
- No stylesheet uses `outline: none`, every box that scrolls on screen opens up in print, and every video prints as a still.
- Animations that never end only move, scale or fade.
- A symbol drawn by a stylesheet carries an empty alt text, so screen readers skip it.
- A CSS property that Safari knows only by its `-webkit-` name is given that name too.
- A white box has dark text, so the description of a chart that fails to load can be read.
- The two pinned bars turn solid where they cannot blur the page behind them, and the section row scrolls away in a short window.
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
| `index.html` | Homepage: about, projects, experience, resume, coursework, contact |
| `aspire-cures.html`, `economicspace.html`, `mars-mosaic.html`, `asteroid-belt.html`, `drone-target.html`, `star-catalog.html` | Main project pages |
| `spacesheet.html`, `spacevalue.html`, `samebytes.html`, `quietqueue.html`, `quietlaunch.html`, `satellite-space-flight.html`, `asteroid-catalog.html`, `general-research.html`, `spacecost.html`, `portfolio-website.html`, `ortega-exposure.html`, `blackjack-game.html` | Mini-project pages |
| `404.html` | Themed page that GitHub Pages serves for unknown URLs |
| `sitemap.xml`, `robots.txt` | For search engines. A workflow keeps each page's `<lastmod>` in step with git |

`mars-mosaic.html`, `asteroid-belt.html`, `economicspace.html` and the mini-project pages from `spacesheet.html` to `spacecost.html` describe work that lives in other repos. Their figures are a pinned snapshot, named on each page (release tag, package version, run or research round), and are [refreshed by hand](#figures-from-other-repos).

### Styles and scripts

| Path | Purpose |
|---|---|
| `css/_base.css` | Reset, `:root` variables, per-card accents, text links, honeypot, page backdrop |
| `css/_motion.css` | The four [sky layers](#sky-layers), their drift and their scroll parallax |
| `css/_layout.css` | Container, site header, footer, sections, buttons |
| `css/_nav.css` | Skip link, sticky primary nav, About skills chip row |
| `css/_homepage-cards.css` | Project icons and their twinkle, main and mini cards, Kaggle stats, experience timeline, coursework, resume buttons, contact form, footer menu and links |
| `css/_minis.css` | Blackjack and Ortega widgets, and the source viewers under them |
| `css/_project-pages.css` | Metric grid, results table, sticky section nav, TL;DR, next-project card, figures and videos |
| `css/_print.css` | [Print rules](#print) |
| `js/site.js` | Shared behavior: external links, contact form, Kaggle stats, visited icons, section-nav tracking, keyboard access to scrolling boxes, sky parallax for browsers without scroll-driven animations |
| `python/blackjack.py`, `python/ortega-exposure.py` | Canonical Python sources of the two playable mini projects. Each is downloadable and also inlined in its page |
| `js/blackjack.js`, `js/ortega-exposure.js` | Vanilla-JS ports of those two, which run in the pages |

### Assets and documents

| Path | Purpose |
|---|---|
| `Logan_Edwards_Resume_ATS.pdf`, `Logan_Edwards_CV.pdf` | Public resume and CV, linked from the homepage. See [Resume and CV dates](#resume-and-cv-dates) before renaming either |
| `assets/galaxy.webp`, `assets/galaxy.svg`, `assets/stars-*.svg`, `assets/noise.svg` | Star layers, dither noise and the galaxy. `galaxy.webp` is what the sky loads; `galaxy.svg` is the source it is rendered from |
| `assets/projects/` | Charts and videos for the project pages, one folder per project |
| `data/kaggle_stats.json` | [Dataset stats](#kaggle-stats), written by a workflow |
| `assets/share/og.jpg`, `assets/share/og-aspire.jpg`, `assets/share/og-belt.jpg`, `assets/share/og-drone.jpg`, `assets/share/og-mars.jpg`, `assets/share/og-mining.jpg`, `assets/share/og-star.jpg` | 1200×630 share cards. Main project pages have their own; every other page uses `assets/share/og.jpg` |
| `assets/icons/favicon.svg`, `assets/icons/favicon-16.png`, `assets/icons/favicon-32.png`, `assets/icons/apple-touch-icon.png`, `assets/icons/android-chrome-192.png`, `assets/icons/android-chrome-512.png`, `site.webmanifest` | Icons for tabs and home screens |

Charts are lossless WebP, about a third the size of the PNGs they were converted from, with identical pixels. The four Mars mosaics are a JPEG: they are photographs in all but name, and a lossless copy is over twice the size. The AspireCURES home page is one too, because a photograph fills it. The inline drone demo ships as both WebM/VP9 and MP4: the `<source>` order hands most browsers the smaller WebM and leaves MP4 as the fallback.

### Tooling

| Path | Purpose |
|---|---|
| `scripts/serve.mjs` | [Preview server](#local-development) |
| `scripts/render-galaxy.mjs` | Bakes `assets/galaxy.svg` to `assets/galaxy.webp` through headless Chrome. See [Sky layers](#sky-layers) |
| `scripts/generate-starfield.mjs` | Regenerates `assets/stars-far.svg`, `assets/stars-mid.svg` and `assets/stars-near.svg` |
| `scripts/generate-og-card.ps1` | Regenerates the share cards: `-Variant default`, `drone`, `star`, `aspire`, `belt`, `mars`, `mining` or `all` |
| `tests/` | The [test suite](#tests) |
| `.github/workflows/` | Kaggle stats, sitemap dates, resume and CV dates, tests, formatting. Every job stops after 10 minutes. Node jobs use `node-version: "lts/*"`, so they cannot strand on an end-of-life Node the way a pinned `"20"` did |
| `.prettierrc.json`, `.prettierignore` | 2-space indent, 100 columns (120 for HTML); skips `data/kaggle_stats.json` and binary files |
| `.gitattributes` | Pins text files to LF, so Prettier agrees on Windows and in CI |
| `.nojekyll` | **Required.** Without it Jekyll strips every underscore-prefixed file, which would 404 all of `css/` and leave the site unstyled. Do not delete |
| `CLAUDE.md`, `.claude/launch.json` | Rules and preview config for Claude Code |

## Adding a project

Several files have to agree about a project. The tests notice when a step from 1 to 7 is left out. They cannot see a card and its accent row that are both in the wrong place, or a figure with no source.

1. **Page.** Copy the newest page of the same kind. Update the title, description, canonical URL, every `og:` and `twitter:` tag, the JSON-LD block, and the buttons under Links. Its charts go in a folder of their own under `assets/projects/`.
2. **Accent.** Pick an unused color, define both classes, and add them to the table under [Per-card accent colors](#per-card-accent-colors), in homepage order.
3. **Body tag.** Set `class="project-page project-page--<accent>"` and `data-mark-visited="<slug>"`.
4. **Card.** Add it at the **top** of the mini grid, or **third** in the main one, below the two projects [pinned there](#project-order), with the matching accent class, `data-project="<slug>"` and an [inline SVG icon](#project-icons). Every card, main or mini, has a one-line subtitle, a Tech line and at least one link under its text. A mini card is a third of the page wide, so keep its subtitle under about 35 characters and its tags to two short ones, or the bands along a row stop lining up.
5. **Order.** Point the page's "Next project" link at the project now below it. Point the link that used to lead there at the new page: the oldest mini project's, or the mining pipeline's. See [Project order](#project-order).
6. **Listings.** Add the page to `sitemap.xml` with any `<lastmod>` date, which a workflow then corrects, to [Pages](#pages) above and, for a main project, to `404.html`.
7. **Share card.** A main project gets a variant in `scripts/generate-og-card.ps1` and a place in [Assets and documents](#assets-and-documents). Look at the result: a title over about 17 characters, or a line under it over about 40, runs off the edge without a warning. Mini projects use `assets/share/og.jpg`.
8. **Figures.** If the numbers come from another repo, name the release on the page. See [Figures from other repos](#figures-from-other-repos).

## Conventions

### Project order

The main grid always opens with the AspireCURES website, then the asteroid mining pipeline, whatever is added later. Every other project, main or mini, is listed newest first.

Each detail page's "Next project" card follows its grid, looping from the last project back to the first. The table under [Per-card accent colors](#per-card-accent-colors) lists every project in that order too.

### Figures from other repos

These pages quote numbers from other repos, and nothing here notices when one changes there. To refresh a page, read every figure on it again at its source, those inside sentences too, then update the release named in its Links section, if it names one. A figure that is also on the page's share card has to be changed in `scripts/generate-og-card.ps1` and the card made again.

| Page | Where its figures are |
|---|---|
| AspireCURES | Its lines of code are every line of the HTML, CSS, JavaScript, Perl, shell and config files on the main branch of that site's own repo. Research data and documentation are left out. The two pictures are of the public site on December 31, 2026, at 1280 by 800 pixels |
| Asteroid belt paper | Its [results file](https://github.com/loggger101/asteroid-belt-gradient/blob/main/results/summary.json). The two charts are in the same repo's `figures/` folder |
| Asteroid catalog | The notes on the newest [data release](https://github.com/loggger101/AsteroidCatalog/releases). The number of releases counts only those tagged `data-`. The mistakes its highlights mention are in that repo's README |
| Drone target model | The README and `results/` folder of [its repo](https://github.com/loggger101/drone-target-id). They describe finished training runs, so they change only if the model is trained again |
| Mars Global Mosaic | The README and `docs/contributions.md` of [its repo](https://github.com/loggger101/Mars_Terrestrial_GlobalMosaic_GIS-Data), which is finished. The lava-tube share is in the table on map sheet 17c. The two pictures are cut from sheets 08 and 17c in its `Mars Project/Global60/layouts/` folder |
| Asteroid mining pipeline | The results table is the newest `runs/*/record.json` in [spaceruns](https://github.com/loggger101/spaceruns) with all eight destinations: `best_obj`, `median_obj` and `rows_out` of each. The rest is in the README of [economicspace](https://github.com/loggger101/economicspace) ("Every destination at this release") and in [spacemission](https://github.com/loggger101/spacemission)'s `MODEL.md` ("What the model does not capture"). The bars are widths in the page: 25% for each factor of ten, and a test checks them against the table. The picture is the best case of the same run, opened in [spaceview](https://github.com/loggger101/spaceview) |
| General Research library | Row counts of the CSV files at the top of [its repo](https://github.com/loggger101/General_Research): sources by tier, hosted full texts, and revision candidates, open and closed together. The applied ones are the closed rows with that status. The domains are its numbered folders, and the round is the newest in its research log |
| spacesheet | The README and changelog of [its repo](https://github.com/loggger101/spacesheet). The inputs set beside a published figure are the rows of its `published.csv`, less those marked `setting`. The picture is part 4 of a worksheet built in November 2026, which is not in the repo |
| spacevalue | The tables of the newest `prices-` [release](https://github.com/loggger101/spacevalue/releases): `price_usd_per_kg` at `earth_surface`, `cislunar` and `lunar_surface`, and the count of each `value_route`. The materials with a price on Earth are the rows of the `earth_surface` table where that column is not blank. The number of releases counts only those tagged `prices-`. The rest is in that repo's README |
| samebytes | The README of [its repo](https://github.com/loggger101/samebytes) at the newest tag, and the changelog entry for 0.6.0 for what pandas misread. The system and Python pairs are the matrix in its tests workflow |
| quietqueue | The README of [its repo](https://github.com/loggger101/quietqueue), and the matrix in its tests workflow |
| quietlaunch | The README of [its repo](https://github.com/loggger101/quietlaunch), and the matrix in its tests workflow |
| Satellite Space Flight | The README of [its repo](https://github.com/loggger101/Satellite-Space-Flight), which is finished, and the study in its `docs/analysis/sentinel1/report.md`. The errors in the table are the along-track medians there. The two pictures are in its `docs/images/` folder |
| spacecost | The tables in its `reference/` folder and its README, at the newest [tag](https://github.com/loggger101/spacecost/tags). Its Releases page lags far behind its tags |
| Star cataloguing model | The README and `results/` folder of [its repo](https://github.com/loggger101/star-spectral-classifier), which describe a finished training run too |

### Stylesheets

Every page links all of the `css/` modules directly from its `<head>`, in a fixed order: `_base.css` first so its custom properties are in scope, `_print.css` last so its resets win specificity ties. `tests/css-links.test.js` keeps every page's list identical. A new module goes into its `ORDER` and into every page.

There is deliberately no `style.css` entry point that `@import`s them. The browser cannot discover an `@import` until the file holding it has arrived, so that cost a whole extra round trip before first paint.

### Per-card accent colors

Each project carries one accent. A class sets `--accent-rgb`, which the stylesheets then consume via `rgba(var(--accent-rgb), ...)` for icon glows, hover halos, and media-band gradients.

| Class | Used by | Color |
|---|---|---|
| `.project-card--green` / `.project-page--green` | AspireCURES website | `30,158,150` |
| `.project-card--emerald` / `.project-page--emerald` | Asteroid mining pipeline | `74,222,128` |
| `.project-card--orange` / `.project-page--orange` | Mars Global Mosaic | `251,113,60` |
| `.project-card--rose` / `.project-page--rose` | Asteroid belt paper | `244,114,182` |
| `.project-card--teal` / `.project-page--teal` | Drone target identification | `34,211,238` |
| `.project-card--blue` / `.project-page--blue` | Star cataloguing | `99,179,237` |
| `.mini-project-card--silver` / `.project-page--silver` | spacesheet | `203,213,225` |
| `.mini-project-card--copper` / `.project-page--copper` | spacevalue | `196,125,88` |
| `.mini-project-card--mint` / `.project-page--mint` | samebytes | `153,246,228` |
| `.mini-project-card--olive` / `.project-page--olive` | quietqueue | `178,184,84` |
| `.mini-project-card--mauve` / `.project-page--mauve` | quietlaunch | `190,140,170` |
| `.mini-project-card--magenta` / `.project-page--magenta` | Satellite Space Flight | `217,70,239` |
| `.mini-project-card--indigo` / `.project-page--indigo` | Asteroid catalog | `129,140,248` |
| `.mini-project-card--lime` / `.project-page--lime` | General Research library | `163,230,53` |
| `.mini-project-card--gold` / `.project-page--gold` | spacecost | `246,213,92` |
| `.mini-project-card--purple` / `.project-page--purple` | Portfolio website | `183,148,244` |
| `.mini-project-card--amber` / `.project-page--amber` | Ortega exposure | `246,173,85` |
| `.mini-project-card--red` / `.project-page--red` | Blackjack | `252,129,129` |

The card class goes on the homepage card and lives in `css/_base.css`. The page class goes on the detail page's `<body>`, where it colors the in-page nav and TL;DR card, and lives in `css/_project-pages.css`. A project needs both.

Every detail page's `<body>` also carries the plain `project-page` class. That one is not about color: it flags "this page has a sticky in-page `.section-nav`", which is what the taller anchor `scroll-margin-top` in `css/_project-pages.css` keys off. Omit it and anchor jumps will tuck headings under the sticky bar.

### Project icons

Each icon on a homepage card is an inline SVG line drawing (`<svg class="project-icon" viewBox="0 0 24 24">`), not a Unicode character. Glyphs came from whatever font each OS had, so their sizes and weights never matched and some turned into color emoji on phones.

Draw a new one on the same 24-unit grid as outlines only, with `class="fill"` reserved for small solid details. Stroke width, caps and color all come from `.project-icon` in `css/_homepage-cards.css`, and hover tints it with the card's accent.

An icon twinkles until the visitor has seen that project. The project's page writes a `projectIconUsed:<slug>` flag to localStorage when it opens (`markSubpageVisited()` in `js/site.js`, from the `data-mark-visited` on its `<body>`), and the homepage reads it (`setUpProjectIconVisitedState()`, from the icon's `data-project`). Both attributes must hold the same slug.

An animation that never ends, like this one, may only change `transform`, `translate`, `rotate`, `scale` or `opacity`, which the graphics chip handles by itself. The twinkle used to change `box-shadow` too, which kept the processor of a simulated phone 60% busy on an idle homepage; fading in a second glow instead looks the same and brought that to 0.4%.

### Homepage cards

Everything a card has to say is on it. Main cards used to swap their text for a "Quick view" panel under the pointer, which hid the description and the links from anyone who moved toward them.

The band at the top of a card is its one link, and `.project-card__media::after` stretches that link over the whole card, with the chips lifted above it. That works only while the card is the box the `::after` is measured from. A `position`, `transform` or `filter` on the band takes over that role, and the lower half of the card stops answering clicks.

The main cards give a result, not only a description. Each figure on one is on that project's page too, so change both. The experience entries come from the [resume and CV](#resume-and-cv-dates).

### Type scale

`css/_base.css` defines the font sizes as tokens on `:root`, and every rem-valued `font-size` in the other modules resolves to one of them. There are no loose rem sizes, so a typography change is a one-line edit.

| Token | Size | Typical use |
|---|---|---|
| `--fs-2xs` | `0.78rem` | Uppercase eyebrow labels: `.tag`, `.tl-dr__label` |
| `--fs-xs` | `0.84rem` | Fine print: metric labels and hints, footer, `.section-nav` pills, form labels |
| `--fs-sm` | `0.92rem` | The workhorse. Most body and UI text, tables, chips, small buttons |
| `--fs-md` | `1rem` | Buttons, section intros, card headings, tagline |
| `--fs-lg` | `1.1rem` | Sub-headings, `.contact-formTitle`, `.next-project__title` |
| `--fs-xl` | `1.4rem` | `.section h2`, compact metric values |
| `--fs-2xl` | `1.6rem` | `.metric__value` |
| `--fs-3xl` | `2rem` | `.etc-result__value` |

The steps are tight at the bottom (about 1.09x apart) because nearly all UI text lives between `0.78rem` and `1rem` and needs fine gradations there; the display end is sparse because only a couple of things use it.

Two kinds of declaration deliberately stay outside the scale. `.site-title` keeps a fluid `clamp()`. A few use `em`, because they size against the text they sit inside rather than against the page: `.site-nav__brand::before`, `.source-viewer > summary::before`, inline `.section code`, and the printed link addresses. Converting those to tokens would decouple them from the text they belong to.

### Text width

Paragraphs, `.plain-list` and the section intros stop at `--measure` in `css/_base.css`, `40rem`, about 85 characters. Tables, figures and card grids use the full column. A paragraph directly inside a `.section` gets this without a class.

### Tables

In a `.results-table`, every column after the first is right-aligned, which lines up figures. If the second or third column holds words instead, add `.results-table--text-2` or `.results-table--text-3` to the table to left-align that one.

The mining page puts a `.ratio-bar` under each row's label: an inline SVG whose width attribute is the figure, because the content security policy allows no inline styles.

### Sticky nav

`--site-nav-h` (in `css/_base.css`) is the height of the sticky primary nav, and `.site-nav` sets `height` from it rather than deriving height from padding. The project pages' `.section-nav` pins at `top: var(--site-nav-h)` so the two bars stack flush. If the primary nav ever grows a row, change the variable, not the padding.

`.section-nav` styles the **pinned** look by default: a frosted tray, with the same tint and blur as `.site-nav` so the pair reads as one bar. The tint is `--bar-bg` in `css/_base.css`, which turns solid where the browser cannot blur or the visitor has turned transparency off. `setUpSectionNavSpy()` in `js/site.js` adds `.is-unpinned` while the bar is still traveling with the page, which strips the tray back to a bare chip row, and adds `.has-spy` one frame after the first state settles so the cross-fade never runs on page load. That default direction is deliberate: with JS off the tray stays on, and body copy never scrolls visibly behind the pills.

The homepage has no section row. Its sections are what the primary menu lists, so there `setUpSectionNavSpy()` lights the menu's own links instead.

The lit pill is the section a jump would land on. `js/site.js` works that height out from `scroll-padding-top` (`css/_base.css`) and `scroll-margin-top` (`css/_project-pages.css`), so either can change without a matching edit in the script.

In a window under `25em` tall, such as a phone on its side or a laptop at 400% zoom, the section row scrolls away with the page and only the primary nav stays. At 256px tall the two bars covered 43% of the window.

### Keyboard access

A box that scrolls only answers to a pointer unless something focuses it, which leaves keyboard users unable to reach the off-screen part (WCAG 2.1.1 Keyboard). Three kinds of box here scroll, and they are not all handled the same way, on purpose:

- **The source viewers** always overflow, by over a thousand pixels, so their `<pre>` carries a static `tabindex="0"`, `role="region"` and `aria-label` in the markup. Being static, it still works with JS off.
- **The game log** outgrows its box within the first round, so it carries a static `tabindex="0"` and `aria-label` too. Its `role="log"` stays, because that is what reads new lines out.
- **The results tables** are `width: 100%` and only spill on the narrowest screens, 320px and below, or with enlarged text. A static tab stop would be an empty one almost everywhere, so `setUpScrollableRegions()` in `js/site.js` grants `tabindex`, `role` and `aria-label` only while a `.results-tableWrap` actually overflows, and withdraws them when it stops.

A table's name is authored in the HTML as `data-region-label` rather than `aria-label`, because browsers drop `aria-label` on a bare `<div>`. It is promoted to a real `aria-label` only when the box gains the role that can carry it.

The primary menu and the project pages' section row scroll too, but their links are already tab stops. There `setUpRowFocusReveal()` scrolls a link clear of the row's edge when it takes keyboard focus, because browsers leave the row alone if even a sliver of the link shows.

Every focusable thing needs a visible focus state, so never write `outline: none`. Fields, summaries and footer pills show focus with a glow or a border color, which high-contrast modes discard, so they pair it with `outline: var(--focus-outline-fallback)`: transparent normally, painted in the system color there.

### Sky layers

Four fixed layers sit behind the content: galaxy, far stars, mid and near stars, and a dither overlay. Forced-colors mode drops all four.

- **Depth.** Their z-index range, 4 to 7, is load-bearing. `body` has an opaque `background-color` and is a positioned sibling, so a layer below 4 risks painting behind it and never being seen, while content sits at 10.
- **Two motions, two properties.** The drift animates `transform` and the scroll parallax animates `translate`, because two animations on the same property do not blend: the later one just wins.
- **Drift alternates.** A `normal` infinite animation snaps from its end value back to the start each cycle, which showed as the whole star field jumping 60px every 44 seconds. Translating by exactly one tile would hide the wrap but needs 1500px of overscan, so the layers drift back the way they came, with `ease-in-out` bringing velocity to zero at the turn.
- **Parallax fallback.** Engines without `animation-timeline` (Safari before 26, Firefox before 159) take a `@supports not` branch driven by `--sky-scroll`, which `js/site.js` publishes. Both sides feature-detect on the same query, so exactly one is ever live.
- **Dimmer behind text.** The galaxy's bright core would drop links to 1.9:1 contrast on a tablet, so `html::before` starts with a dark gradient over the reading column. The layer blends with `screen`, where black adds nothing, so the shade dims the galaxy and nothing else. The sky is fixed and any line can scroll over any part of it, so contrast has to hold against the brightest patch, not the average. Contrast checkers do not see the sky at all: measure from a screenshot.
- **Text first.** Every layer is held at `visibility: hidden` for its first frame and then faded in, so text paints without waiting for the sky to rasterize. That took the homepage's first contentful paint from about 1050ms to 600ms in Chrome. It has to be visibility, because an opacity-0 layer is still rasterized, and the reveal leads every animation list because a shorthand replaces the whole list.

Two of the images are generated, so edit the source and re-run the script:

- `node scripts/render-galaxy.mjs` bakes the galaxy (set `CHROME=` if Chrome is not on a default path). Edit `assets/galaxy.svg`, re-run, and commit both. Rasterizing the SVG live measured about 2.7s against 55ms for the WebP, a cost paid per visitor that scales with device pixel ratio. Baking also sidesteps engines disagreeing on `feTurbulence`.
- `node scripts/generate-starfield.mjs` writes the star layers. It is seeded, so a re-run reproduces the committed files byte for byte; change `SEED` or a layer's settings to reroll the sky. Stars near a tile edge are redrawn on the opposite side so the repeat stays seamless.

### Print

The site is light-on-dark and browsers do not print background colors, so without `css/_print.css` every page would print `#f5f5f5` text onto white paper. It inverts to ink-on-paper rather than forcing the dark theme through with `print-color-adjust`.

Three things to know before editing it. The `.site-title` glyphs are painted by a clipped gradient behind `-webkit-text-fill-color: transparent`, so resetting `color` alone still prints nothing. Paper does not scroll, so any box with a fixed `height`, a `max-height` or hidden overflow on screen has to be opened up here. A video prints as an empty frame, so each one is followed by its poster as an `<img class="project-video__still">`, which only shows on paper.

### Playable mini projects

`python/blackjack.py` and `python/ortega-exposure.py` each exist in three places: the file, the copy inlined in the page for search engines and readers, and the JavaScript port. Change the Python first, then the inlined copy, then the port. `tests/inline-sync.test.js` compares the first two. `tests/ortega.test.js` reads its expected tables from the Python; the blackjack rounds are written out by hand, two whole games among them line by line as the Python printed them, so a rule changed in `python/blackjack.py` needs its rounds in `tests/blackjack.test.js` changed too. That file also checks each fixed line the game can say against the Python's `print` calls.

Both scripts are the originals, and their pages say so, so leave the spelling in them alone. The game shows four lines of `python/blackjack.py` with the spelling corrected, and the test lists which. If a rule in one ever has to change, change what its page says about it too.

### Contact form

`setUpContactForm()` in `js/site.js` sends the message to Formspree. A message that goes missing leaves no trace on either side, so one rule comes before keeping spam out: **never say "Sent!" unless Formspree accepted the message, and never clear the boxes otherwise.** Words typed while a message is on its way stay too, since they did not go with it.

- **Trap fields.** Two hidden inputs, `_gotcha` and `url`, catch bots that fill in everything. If either is filled, the script empties both and asks for a second press of Send. Formspree drops any message that arrives with `_gotcha` filled and does not say so.
- **`.honeypot` has to be `display: none`.** When the traps were only moved off the screen, Chrome's autofill put the visitor's email in both and left the real Email box empty. The form then said "Sent!", cleared the message and sent nothing.
- **Two time limits.** A send within `MIN_FILL_MS` of the page loading is refused, because only a bot is that fast. A send with no answer after `MAX_SEND_MS` is given up, because a stalled connection otherwise leaves Send dead for minutes.
- **Changing the form service** means changing the address in `js/site.js` and the content security policy on every page, which names Formspree twice.

After changing the form, fill it in once with Chrome's autofill, starting from the Name box: starting from the Email box hides the bug above. The tests use a stand-in page, so they cannot see what a browser's autofill does.

### Resume and CV dates

The homepage's `#resume` section offers two PDFs, and neither `Updated <Month Year>` line is written by hand. `.github/workflows/update-resume-date.yml` rewrites each one from the date of the last commit to the PDF it describes.

- **Replace a PDF in place.** Both filenames are intentionally undated, so every existing link keeps working and the date updates itself.
- **Pairing is by `data-doc`.** `<p class="resume-updated" data-doc="cv">` is matched to `Logan_Edwards_CV.pdf` through the `DOCS` map in that workflow, so the two lines cannot take each other's date.
- **To add a third document,** drop the PDF in the root, list it under [Assets and documents](#assets-and-documents), add a `data-doc` line beside its buttons, then add one row to `DOCS` and one path to the workflow's `paths:` filter. The workflow fails if a key matches no tag, or more than one.

That bot commit changes `index.html`, and GitHub starts no push-triggered workflow for commits made with `GITHUB_TOKEN`, so `update-sitemap.yml` also listens for this workflow finishing. Otherwise the homepage's `<lastmod>` would lag behind.

### Kaggle stats

`.github/workflows/kaggle-stats.yml` runs every 6 hours and writes `data/kaggle_stats.json`, which the homepage reads via `fetch()`. A run that finds the same numbers leaves the file untouched, so it makes no commit and no deploy; `updatedAt` is therefore the last time a number changed, and nothing on the site reads it. If Kaggle's response is missing a count, or gives 0 for one that was higher, the workflow fails and leaves the file alone rather than writing a 0.

### Analytics

Every page loads GoatCounter's versioned `count.v5.js` with an integrity hash. Do not switch to plain `count.js`: that file is updated in place, and the day it changes the hash stops matching and browsers silently refuse to run it.

## License

MIT. See [LICENSE](LICENSE). The code is freely reusable; the page content (project descriptions, figures, videos, resume and CV) belongs to Logan M Edwards.
