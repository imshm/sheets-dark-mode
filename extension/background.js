importScripts('lib/settings.js');

const { complete } = globalThis.darkSheetSettings;
const [inThePage, besideThePage] = chrome.runtime.getManifest().content_scripts;

/** Files that were already open when the extension came get dark as well, without loading them again. */
async function startInOpenTabs() {
  const tabs = await chrome.tabs.query({ url: besideThePage.matches });
  // All at the same time: a file that waits with a question of the browser must not stop the others.
  await Promise.all(tabs.map(async ({ id }) => {
    const target = { tabId: id };
    try {
      await chrome.scripting.insertCSS({ target, files: besideThePage.css });
      await chrome.scripting.executeScript({ target, files: inThePage.js, world: 'MAIN' });
      await chrome.scripting.executeScript({ target, files: besideThePage.js });
    } catch { /* a tab that sleeps or shows an error page: it gets dark when it is loaded the next time */ }
  }));
}
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason !== 'chrome_update') startInOpenTabs(); // after an update of Chrome itself all files are loaded again anyway
});

chrome.commands.onCommand.addListener(async (name) => {
  if (name !== 'toggle') return;
  const { on } = complete(await chrome.storage.local.get());
  await chrome.storage.local.set({ on: !on });
});
