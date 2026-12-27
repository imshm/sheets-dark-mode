// Opens Google's public example files with the real extension and photographs them.
//   pnpm look                    all of them
//   pnpm look links letter       only these, the names are in google.mjs
//   pnpm look links --menu docs-file-menu --off --white --light
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { FILES } from './google.mjs';

const extension = path.join(import.meta.dirname, '../extension');
const given = process.argv.slice(2);
const option = (name) => given.includes(`--${name}`);
const menu = option('menu') ? given[given.indexOf('--menu') + 1] : null;
const names = given.filter((one) => one in FILES);
const out = path.join(os.tmpdir(), 'sheets-dark-mode-look');
mkdirSync(out, { recursive: true });

const context = await chromium.launchPersistentContext('', { channel: 'chromium', viewport: { width: 1360, height: 800 }, args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] });
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
await worker.evaluate((settings) => chrome.storage.local.set(settings), { on: !option('off'), cells: !option('white') });
const queue = names.length ? names : Object.keys(FILES);
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {
    const name = queue.shift();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message.slice(0, 200)));
    try {
      await page.goto(`https://docs.google.com/${FILES[name]}/edit`, { waitUntil: 'domcontentloaded', timeout: 40_000 });
      await page.waitForTimeout(6500);
      if (menu) { await page.click(`#${menu}`); await page.waitForTimeout(600); }
      const file = path.join(out, `${name}${menu ? `-${menu}` : ''}${option('off') ? '-off' : ''}${option('white') ? '-white' : ''}.png`);
      await page.screenshot({ path: file });
      console.log(file, errors.length ? `ERRORS: ${errors.join(' | ')}` : '');
    } catch (error) {
      console.log(name, 'did not work:', error.message.slice(0, 160));
    }
    await page.close();
  }
}));
await context.close();
