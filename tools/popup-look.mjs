// Photographs the popup in its different states, in one language or more:   node tools/popup-look.mjs [de hi ...]
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';

const extension = path.join(import.meta.dirname, '../extension');
const languages = process.argv.slice(2).length ? process.argv.slice(2) : ['en'];
const STATES = [{}, { cells: false }, { on: false }, { when: 'computer' }, { spreadsheets: false }];
const pictures = [];
for (const language of languages) {
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', deviceScaleFactor: 2, colorScheme: 'light', args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, `--lang=${language}`], env: { ...process.env, LANGUAGE: language } });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  for (const state of languages.length > 1 ? STATES.slice(0, 1) : STATES) {
    await worker.evaluate(async (values) => { await chrome.storage.local.clear(); await chrome.storage.local.set(values); }, state);
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 200 });
    await page.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
    await page.waitForTimeout(300);
    pictures.push((await page.screenshot({ fullPage: true })).toString('base64'));
    await page.close();
  }
  await context.close();
}
const browser = await chromium.launch();
const sheet = await browser.newPage({ viewport: { width: pictures.length * 340 + 20, height: 300 } });
await sheet.setContent(`<body style="margin:0;display:flex;align-items:start;gap:20px;padding:20px;background:#8a8a8a">${pictures.map((data) => `<img src="data:image/png;base64,${data}" style="width:320px">`).join('')}`);
const file = path.join(os.tmpdir(), 'sheets-dark-mode-popup.png');
await sheet.screenshot({ path: file, fullPage: true });
await browser.close();
console.log(file);
