# Dark Mode for Google Sheets™, Google Docs™ & Google Slides™

An extension for Chrome and Microsoft Edge (Manifest V3), public in both stores since 28 December 2026. It shows the three programs in dark colors, also the cells and pages, and people's own colors stay recognizable. Plain JavaScript, no build step, no packages inside the extension.

The website https://darkmode.imshyam.in is a second repository in the folder `website/` (private, git ignores it here, it has its own `CLAUDE.md`). It has the pages for the store: start, support and privacy.

**This repository is public:** https://github.com/imshm/sheets-dark-mode. But no page, popup or store text names its address, the owner wants only his own addresses there. No private data, no keys, no links to private files, not in code, tests, commits or this file. What the store has right now and open decisions are in `CLAUDE.local.md` (not in git). Read it at the start and keep it up to date.

## Where things are

| Place | What |
| --- | --- |
| `extension/lib/colors.js` | All color decisions: `ground` for cells and pages, `ink` for text, `line`, `mark` for charts and small signs. No browser code |
| `extension/paint.js` | Runs in the page (`"world": "MAIN"`) and changes the color of the canvas commands |
| `extension/menus.js` | Runs in the page and puts a dark copy behind each of Google's style rules that has a fixed color |
| `extension/page.js`, `page.css` | Decide if a file is dark, mark `<html>`, and give Google's color variables dark values |
| `extension/lib/settings.js` | The settings and which addresses count as a file |
| `extension/popup.*`, `background.js`, `_locales/` | The popup, the shortcut, files that are already open, and all texts |
| `store/` | Texts for the Chrome store (`listing.md`, `languages.md`) and for the store of Microsoft Edge (`edge.md`), and the pictures in every language for both (`screenshots/<language>/`). Never part of the zip |
| `tools/texts/<language>.json` | What stands in our example table and document, and the headlines of the pictures |
| `tests/unit`, `tests/browser` | Node's test runner, and Playwright with the real extension on small copies of Google's pages |

## Commands

- `pnpm install` once. The packages are only for tests and tools
- `pnpm test` (30 seconds). `pnpm test:unit` and `pnpm test:browser` alone
- `BROWSER_PATH="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" pnpm test:browser` runs the browser tests in Microsoft Edge (two minutes). **Run it before every release too**, the website says that we test in both
- `pnpm palette` draws the colors of Sheets before and after. **Open the picture after every change in `colors.js`**
- `pnpm look` photographs Google's public example files with the extension
- `pnpm audit:look` opens every menu, window and panel in `tools/scenes.mjs` and lists what is still light or gone. It compares the dark picture with the original: what a person can see there has to be seen here too. With `SHEET=<address>` or `DOC=<address>` it does that in our own test files, where one may edit (one minute each). **Run it after a change in `page.css`, `menus.js` or `paint.js`, and when somebody reports that Google changed something. Look at the pictures too**
- `pnpm promises` checks our promises on real files, with and without the extension: the paper in both ways of printing, and every style in the box for editing a cell. **Run it before every release**
- `SHEET=<address> DOC=<address> pnpm pictures` makes the pictures for the store in all languages (two minutes, `pnpm pictures de` for one): Google's menus, our example, the popup and the headline. `node tools/fill.mjs` with the same two addresses fills our test files first, one tab for each language. The website takes its pictures from the same photos (`dist/photos`), with `pnpm pictures` in its folder. `pnpm popup` photographs the popup in every language
- `SHEET=<address> DOC=<address> pnpm editing` really works in our own test files, with and without the extension, and compares what Google has saved, what is copied and a downloaded chart. **Run it before every release and after every change near the box for editing a cell**
- `pnpm zip` makes `dist/sheets-dark-mode-<version>.zip`, `EXTENSION_DIR=dist/unpacked pnpm test:browser` tests what is really in it

## Rules

- **Never change the file.** Sheets reads computed colors from the box in which a cell is edited (`.cell-input` in its frame `.input-box`) and saves them, also those of a link in it. So every style in there has to be exactly Google's: `page.css` takes the value of all variables away there, `menus.js` leaves it out, and only a `filter` on the frame turns the finished picture around. `paint.js` marks the frame of a dark cell, that one is not turned. Other dark modes damaged files this way.
- **A text is never looked at.** `paint.js` gets the letters of `fillText`, asks Chrome how wide they are and passes them on. No network, no other storage than the settings.
- **Paper stays white, and only canvases on the page are changed.** Google paints for the printer in the browser, and it prepares pictures and drawings on canvases that are not on the page. All our styles stand in `@media screen`. Chrome's own print menu prints the screen, so the cells are painted again in their real colors for that moment.
- **If something cannot get dark, it stays light and readable.** Never light text on a light place.
- A bug gets a failing test first, then the fix.
- No new permission without the owner's yes.
- **Every language has the same texts and pictures**, in the popup, in the store and on the website. For a language that the owner can not read (all but English and Hindi), a second agent checks it as a native editor.
- Changed colors, popup texts or example texts: `pnpm sync` in `website/`. Changed behaviour, permission or stored data: also `/privacy` on the website in every language, and it has to be live before the upload, the store links to it.
- **The same zip goes to the Chrome store and to the one of Microsoft Edge.** Microsoft wants that an extension, its store texts and its privacy policy name no other browser. So nothing that people see in the extension says "Chrome", `store/edge.md` has its own words, and its privacy address is `/privacy/edge`. A test compares the texts of the two stores: change them together.
- Google's names only after "for" and with ™: "Dark Mode for Google Sheets™", never "Google Sheets Dark Mode".
- Simple English in all texts, no long dashes.

## Good to know

- Google's menus take almost all colors from variables (`--gm3-sys-color-…`). Google has a dark set for them and a hidden class `docsDarkMode` since August 2026, a sign that its own dark mode will come. We set the variables ourselves and add the class, because it brings light icons that always fit Google's current picture file.
- Sheets paints in this order: white areas, colored cells, lines, text. `paint.js` remembers which color lies where, so a text knows on which cell it stands.
- Google paints again only when `document.documentElement.clientHeight` really changes. So `paintAgain` makes it one pixel lower for 300 ms. Charts are never painted again, so `paint.js` keeps the commands of every chart (`keepForChart`) and carries them out again in the other colors (`repeatChart`). Only that gives back the exact colors for paper and for the pipette. When the commands are not known, a filter has to do.
- Most of Google's older windows (filter, print, statistics) have fixed colors. `menus.js` handles all of them at once: about 2,000 copies in 0.1 seconds. The copies stand directly behind their originals and use `:where()`, so the order and weight of Google's rules stay the same. Only what neither the variables nor this script can know stands in `page.css`.
- After an update of the extension the old `page.js` keeps running in open files without a connection. It has to be quiet (`isCutOff`), or it fights with the new one.
- In a chart a strong color stays as it is, so the black or white number on it has to stay as well. `paint.js` remembers the parts of a chart for that. A text on a picture is written twice: in its own color on the picture, in the new color beside it.
- Some places of Slides are dark without us (slide show, theme builder). There Google's variables need their original value (`initial`).
- `page.js` works only where `[id^="docs-"]` or a class with `docs-` on `<body>` exists. The error page for a deleted file has neither, and its text has no color of its own.
- Small black pictures that stand directly in a style rule get a light copy in `menus.js` (`lightPicture`). Google's grey icon file has a light twin with every icon at the same place (`…_dark_osv.svg`), so `menus.js` only changes the name of the file. Samples of colors, charts and themes stay as they are, with their paper.
- Everything that takes colors out of the page needs Google's real ones for that moment: copying and cutting out of a window (`copyInRealColors` in `page.js`, also Google's class has to go), the box for editing a cell, paper, and the pipette for an own color (`EyeDropper` in `paint.js`, it reads the screen). Nothing in the box for editing a cell may be touched for that: a rule for dragged text once removed links there.
- The `page.js` of an old version stays in open files after an update and still hears every event. So every new listener in it asks `isCutOff()` first.
- Several windows without signing in may work in one test file at the same time, but only one may make tabs: when two do that in the same moment, Google makes copies with "conflict" in their names. And Sheets reads "3 feb" as an English date, so the example writes `'3 feb`.
- Until the cells are painted, Sheets shows a simple table with its colors in a `<style>`. `darkPreview` gives it the same colors, or there would be a white flash.
- Chrome loads a file only once per page, also when it stands in two groups of `content_scripts`. So `colors.js` is only in the group of the page.
- Adding a class that is there already still wakes up a MutationObserver. Ask first, or it runs for ever.
- Google Chrome ignores `--load-extension`, the tests need Playwright's Chromium.
- Several public files at once without signing in: Google sometimes shows "Something went wrong". That happens without the extension too (2 of 32 pages).

## Git and releases

- Work on a branch with the name of the next version (`v1.0`). `main` is what was submitted last. **Never push to `main` without the owner's yes.**
- A tag `vX.Y.Z` means: this was submitted to the store. A number with a tag is used up.
- The steps for a release are the ones of Text Insights Counter: `../text-insights/Text-Insights-Counter/.claude/skills/release/SKILL.md`. The website is in `website/` here.
