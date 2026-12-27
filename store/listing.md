# Chrome Web Store: texts and pictures for version 1.0.0

Every grey block goes into one field. This folder is not part of the zip. The other languages are in `languages.md`.

## Tab "Package"

Upload `dist/sheets-dark-mode-1.0.0.zip` (made with `pnpm zip`). Title and summary come out of the zip, in every language.

## Tab "Store listing"

**Description**

```text
Dark mode for Sheets, Docs and Slides, including the cells and pages. Your own colors stay recognizable.

WHAT GETS DARK
• Menus, dialogs and tabs in all three programs
• The cells in Sheets and the pages in Docs
• Slides keep their own colors, only the menus around them get dark
• A few separate windows, like Share and Help, stay light

YOUR COLORS STAY
A red cell is still red and a yellow one is still yellow, only deeper. Text stays easy to read. Pictures are not changed.

YOUR FILES STAY THE SAME
Only what you see on your screen changes. Your files, printed pages and what other people see stay as they are.

YOU CHOOSE
• On and off with one switch, or with a shortcut
• Dark cells and pages, or white ones with dark menus
• Always, or only while your computer is dark
• For Sheets, Docs and Slides one by one

PRIVATE
No account, no tracking, no advertising, no server. Chrome says that this extension can "read and change your data on docs.google.com", because it has to work on these pages. It needs only colors, places and how wide a text is. Nothing from your files is stored or sent, only your settings are saved in your browser. Read more: https://darkmode.imshyam.in/privacy

QUESTIONS AND IDEAS
https://darkmode.imshyam.in/support
contact@imshyam.in

Google Sheets, Google Docs and Google Slides are trademarks of Google LLC. Use of these trademarks is subject to Google Permissions. This extension is not made or endorsed by Google.
```

**Category:** Tools

**Language:** English

**Graphic assets**

| Field | File | Size |
| --- | --- | --- |
| Store icon | `icon-128.png` | 128 x 128 |
| Localized screenshots 1 to 5, in each of the six languages | `screenshots/<language>/1.png` to `5.png` | 1280 x 800 |
| Small promo tile | `promo-440x280.png` | 440 x 280 |

**Additional fields**

- Official URL: none
- Homepage URL: `https://darkmode.imshyam.in`
- Support URL: `https://darkmode.imshyam.in/support`
- Mature content: off

## Tab "Privacy"

**Single purpose description**

```text
Shows Google Sheets, Google Docs and Google Slides in dark colors: the menus, and if the user wants it, the cells and pages. It changes only how these pages look on the screen of the user, never the files.
```

**storage justification**

```text
Saves the settings of the user with chrome.storage.local: on or off, dark or white cells, always or only while the computer is dark, and in which of the three programs. A second copy of these settings lies in the storage of docs.google.com in the same browser, so that a file starts dark without a white flash. Nothing else is saved, nothing is synced and nothing is sent.
```

**scripting justification**

```text
Used once after installing or updating the extension: files in Google Sheets, Docs and Slides that are already open get the same style sheet and scripts of the package that new files get through the manifest. Without it, open files would stay light until they are loaded again, and people would think the extension does not work. No code is loaded from outside.
```

**Host permission justification**

```text
The extension changes the colors of Google Sheets, Docs and Slides, so its style sheet and scripts have to run on these pages: docs.google.com/spreadsheets, /document and /presentation, the same three below docs.google.com/a/ (older addresses of companies), and nowhere else. The cells and pages are painted on a canvas. A style sheet cannot change that, so a script changes the color of the paint commands. It uses only the color, the position and the width of what is painted. It looks at the address of the page only to know which of the three programs it is and if a file is open. When text is copied, cut or dragged out of a window, it keeps the dark colors out of it. The commands for a chart stay in the memory of the open page, so that it can be painted again in other colors. Nothing that is written in the files is stored or sent.
```

**Are you using remote code?** No, I am not using remote code.

**Data usage:** no box is ticked, nothing is collected. All three statements below are ticked.

**Privacy policy URL:** `https://darkmode.imshyam.in/privacy`

## Tab "Distribution"

Public, free, all regions.

## Tab "Test instructions"

Only the people at Google who check the extension can read this field ([Google says so](https://developer.chrome.com/docs/webstore/cws-dashboard-test-instructions)). So it names our own example files. Their addresses do not belong into this public repository, the text is in `CLAUDE.local.md`.
