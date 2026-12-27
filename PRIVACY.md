# Privacy: Dark Mode for Google Sheets™, Google Docs™ & Google Slides™

Last change: 27 December 2026

**In short: nothing from your files is stored or sent. Only your settings are saved, in your own browser.**

## What the extension does

It shows Google Sheets, Google Docs and Google Slides in dark colors. For that it runs on the pages of these three programs, and only there. It changes the colors of the menus, cells and pages on your screen. Your files are not changed.

## What it sees

To paint a cell or a page in another color, the extension gets each paint command of the page just before it is carried out: a color, a place, and for text also the letters. It uses the color and the place. Chrome is also asked how wide a text is, to find the cell it stands on. The letters themselves are passed on to Chrome and are not looked at, stored or sent. Google paints a chart only once, so the paint commands of a chart stay in the memory of the open page until it is closed. With them the chart gets its real colors back when you print it or switch the extension off.

## What it saves

Your choices in the popup: on or off, cells dark or white, when, and in which of the three programs. They are saved in your browser (`chrome.storage.local`). A second copy lies in the storage of docs.google.com in your browser, so that a file starts dark without a white flash. The pages of docs.google.com can read this second copy. Both copies stay on your device. Removing the extension removes the first one, deleting the site data of docs.google.com removes the second one.

## What it does not do

- It sends nothing. There is no server, no account, no statistics, no advertising and no tracking.
- It loads no code or files from the internet.
- It does not sell or give data to anybody, because it has none.

The use of information received from Google APIs will adhere to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/limited-use), including the Limited Use requirements.

## Permissions

- **Read and change your data on docs.google.com:** Chrome shows this sentence for every extension that works on a page. It is needed to change the colors there.
- **scripting:** files that are already open when you install the extension get dark at once, without loading them again.
- **storage:** saves the settings.

## Questions

contact@imshyam.in
