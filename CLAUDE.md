# CLAUDE.md: working in this repo

A static portfolio site: HTML, CSS and vanilla JS, no build step, served by GitHub Pages. [README.md](README.md) is the reference for everything else. Read its [Conventions](README.md#conventions) before changing a page, and follow [Adding a project](README.md#adding-a-project) step by step when adding one.

## Before calling a change done

```sh
node --test tests/*.test.js
npx prettier@3 --check "**/*.{html,css,js,mjs,json}"
```

Then look at the page in a real browser, at desktop and phone width: `node scripts/serve.mjs`, port 8000. The tests do not see layout.

## Rules

- **A push to `main` is live within minutes.** Work on a branch and open a pull request.
- **Nothing to install.** No framework, bundler, `package.json` or npm dependency. Tests use Node's built-in runner.
- **AspireCURES is always the first main project and the asteroid mining pipeline the second.** All others run newest first. See [Project order](README.md#project-order).
- **Site prose has no em-dashes.** Use a colon, comma or period.
- **Every number has a source.** Quote it from the file or release it describes, and re-read it there. Do not copy it from another page, and round it once, from the longest form: 0.30148 is 30.1%, not 30.2% by way of 0.3015.
- **Generated files are not edited by hand:** `data/kaggle_stats.json`, `assets/galaxy.webp`, `assets/stars-*.svg`, the cards in `assets/share/`, the `<lastmod>` dates and the "Updated" lines under the resume and CV. README names the script or workflow behind each.
- **`python/blackjack.py` and `python/ortega-exposure.py` are the original scripts,** and their pages promise that. Do not tidy or respell them. See [Playable mini projects](README.md#playable-mini-projects).
- **The contact form never says "Sent!" unless the message went.** It once lost messages that way, and the tests cannot see the browser autofill that caused it. Read [Contact form](README.md#contact-form) before changing it, and never submit it for real when testing.
- **Markdown is formatted by hand.** Never run Prettier on it: it re-pads every table, which buries the real change.
- **A new test must be seen to fail** on the mistake it is for before it counts.
- **Keep README true.** If a change makes a sentence in it wrong, fix the sentence in the same commit. `tests/readme.test.js` checks the names and values it gives, not the reasoning.
