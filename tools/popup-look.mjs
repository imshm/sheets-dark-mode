// Photographs the popup.
//   pnpm popup              in all languages
//   pnpm popup de           in this language, in five states
import os from 'node:os';
import path from 'node:path';
import { readdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { extension, startIn } from './browser.mjs';

const wanted = process.argv.slice(2);
const languages = wanted.length ? wanted : readdirSync(path.join(extension, '_locales')).filter((one) => one !== '.DS_Store').map((one) => one.replace('_', '-'));
const STATES = languages.length > 1 ? [{}, { when: 'computer' }] : [{}, { cells: false }, { on: false }, { when: 'computer' }, { spreadsheets: false }];
const pictures = await Promise.all(languages.map(async (language) => {
  const { context, worker, id, close } = await startIn(language);
  const shots = [];
  for (const state of STATES) {
    await worker.evaluate(async (values) => { await chrome.storage.local.clear(); await chrome.storage.local.set(values); }, state);
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 200 });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(`chrome-extension://${id}/popup.html`);
    await page.waitForTimeout(400);
    const wide = await page.evaluate(() => [...document.querySelectorAll('span, legend, h1, p, a, button')].filter((one) => one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0 && !one.closest('.only-read, .switch')).map((one) => one.textContent.trim()));
    if (wide.length) console.log(`${language}: does not fit: ${wide.join(' | ')}`);
    shots.push((await page.screenshot({ fullPage: true })).toString('base64'));
    await page.close();
  }
  await close();
  return shots;
}));
const browser = await chromium.launch();
const sheet = await browser.newPage({ viewport: { width: Math.max(...pictures.map((row) => row.length), languages.length) * 340 + 20, height: 300 }, deviceScaleFactor: 1.5 });
const rows = languages.length > 1 ? STATES.map((_, state) => pictures.map((shots) => shots[state])) : pictures;
await sheet.setContent(`<body style="margin:0;padding:20px;background:#8a8a8a">${rows.map((row) => `<div style="display:flex;align-items:start;gap:20px;margin-bottom:20px">${row.map((data) => `<img src="data:image/png;base64,${data}" style="width:320px">`).join('')}</div>`).join('')}`);
const file = path.join(os.tmpdir(), 'sheets-dark-mode-popup.png');
await sheet.screenshot({ path: file, fullPage: true });
await browser.close();
console.log(file);
