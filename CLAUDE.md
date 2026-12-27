# Dark Mode for Google Sheets™, Google Docs™ & Google Slides™

A Chrome extension (Manifest V3). It shows the three programs in dark colors, also the cells and pages, and people's own colors stay recognizable. Plain JavaScript, no build step, no packages inside the extension.

**This repository is public** (or will be). No private data, no keys, no links to private files, not in code, tests, commits or this file. What the store has right now and open decisions are in `CLAUDE.local.md` (not in git). Read it at the start and keep it up to date.

## Where things are

| Place | What |
| --- | --- |
| `extension/lib/colors.js` | All color decisions: `ground` for cells and pages, `ink` for text, `line`, `mark` for charts and small signs. No browser code |
| `extension/paint.js` | Runs in the page (`"world": "MAIN"`) and changes the color of the canvas commands |
| `extension/page.js`, `page.css` | Decide if a file is dark, mark `<html>`, and give Google's color variables dark values |
| `extension/lib/settings.js` | The settings and which addresses count as a file |
| `extension/popup.*`, `background.js`, `_locales/` | The popup, the shortcut, files that are already open, and all texts |
| `store/` | Texts and pictures for the store. Never part of the zip |
| `tests/unit`, `tests/browser` | Node's test runner, and Playwright with the real extension on small copies of Google's pages |

## Commands

- `pnpm install` once. The packages are only for tests and tools
- `pnpm test` (10 seconds). `pnpm test:unit` and `pnpm test:browser` alone
- `pnpm palette` draws the colors of Sheets before and after. **Open the picture after every change in `colors.js`**
- `pnpm look` photographs Google's public example files with the extension, `pnpm audit:look` lists places that are still light or hard to read, also in open menus. **Run both after a change in `page.css` or `paint.js`, and when somebody reports that Google changed something**
- `pnpm zip` makes `dist/sheets-dark-mode-<version>.zip`, `EXTENSION_DIR=dist/unpacked pnpm test:browser` tests what is really in it

## Rules

- **Never change the file.** Sheets reads computed colors from the box in which a cell is edited (`.cell-input`) and saves them. So `color` and `background-color` stay as they are there, only a `filter` turns the picture around. Other dark modes damaged files this way.
- **A text is never looked at.** `paint.js` gets the letters of `fillText` and only passes them on. No network, no other storage than the settings.
- **If something cannot get dark, it stays light and readable.** Never light text on a light place.
- A bug gets a failing test first, then the fix.
- No new permission without the owner's yes.
- Google's names only after "for" and with ™: "Dark Mode for Google Sheets™", never "Google Sheets Dark Mode".
- Simple English in all texts, no long dashes.

## Good to know

- Google's menus take almost all colors from variables (`--gm3-sys-color-…`). Google has a dark set for them and a hidden class `docsDarkMode` since August 2026, a sign that its own dark mode will come. We set the variables ourselves and add the class, because it brings light icons that always fit Google's current picture file.
- Sheets paints in this order: white areas, colored cells, lines, text. `paint.js` remembers which color lies where, so a text knows on which cell it stands.
- Google paints again only when `document.documentElement.clientHeight` really changes. So `paintAgain` makes it one pixel lower for 300 ms. Charts are not painted again, they get a filter until then.
- Until the cells are painted, Sheets shows a simple table with its colors in a `<style>`. `darkPreview` gives it the same colors, or there would be a white flash.
- Chrome loads a file only once per page, also when it stands in two groups of `content_scripts`. So `colors.js` is only in the group of the page.
- Adding a class that is there already still wakes up a MutationObserver. Ask first, or it runs for ever.
- Google Chrome ignores `--load-extension`, the tests need Playwright's Chromium.
- Several public files at once without signing in: Google sometimes shows "Something went wrong". That happens without the extension too (2 of 32 pages).

## Git and releases

- Work on a branch with the name of the next version (`v1.0`). `main` is what was submitted last. **Never push to `main` without the owner's yes.**
- A tag `vX.Y.Z` means: this was submitted to the store. A number with a tag is used up.
- The steps for a release are the ones of Text Insights Counter: `../text-insights/Text-Insights-Counter/.claude/skills/release/SKILL.md`. Without a website, and the store texts are in `store/`.
