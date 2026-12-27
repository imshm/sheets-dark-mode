// Prints Google's public example files with and without the extension and compares the paper. It has to be exactly the same.
//   pnpm paper
import path from 'node:path';
import { chromium } from '@playwright/test';
import { FILES } from './google.mjs';

const extension = path.join(import.meta.dirname, '../extension');

/** What lies on the paper at the moment when Chrome prints. */
async function print(name, load) {
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', viewport: { width: 1200, height: 760 }, args: load ? [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] : [] });
  try {
    return await printIn(context, name);
  } finally {
    await context.close();
  }
}

async function printIn(context, name) {
  const page = await context.newPage();
  // Chrome tells the page "beforeprint", takes what is there, and then tells it "afterprint". No printer is used.
  await page.addInitScript(() => {
    window.print = () => {
      dispatchEvent(new Event('beforeprint'));
      const onScreen = '.kix-canvas-tile-content, [id$="grid-table-container"] canvas, .waffle-objwrap-gvizchart canvas, .waffle-printing-preview-pane canvas';
      const all = [...document.querySelectorAll('canvas')].filter((canvas) => !canvas.matches(onScreen) && canvas.width > 300 && canvas.height > 300);
      window.names = all.map((canvas) => `${canvas.className} in ${canvas.parentElement.className}`);
      window.paper = all.map((canvas) => canvas.toDataURL());
      dispatchEvent(new Event('afterprint'));
    };
  });
  await page.goto(`https://docs.google.com/${FILES[name]}/edit`, { waitUntil: 'domcontentloaded', timeout: 40_000 });
  await page.waitForTimeout(6500);
  await page.mouse.click(600, 400);
  await page.keyboard.press('ControlOrMeta+p');
  await page.waitForTimeout(3500);
  if (FILES[name].startsWith('spreadsheets')) await page.getByText('Next', { exact: true }).first().click();
  await page.waitForFunction(() => window.paper?.length, null, { timeout: 12_000 });
  const paper = await page.evaluate(() => window.paper);
  const [dark, names] = await page.evaluate(() => [document.documentElement.getAttribute('data-dark-mode-for-sheets'), window.names]);
  return { paper, dark, names };
}

let wrong = 0;
await Promise.all(['letter', 'invoices', 'links'].map(async (name) => {
  try {
    const [original, ours] = await Promise.all([print(name, false), print(name, true)]);
    const same = original.paper.length === ours.paper.length && original.paper.every((one, index) => one === ours.paper[index]);
    if (!same || ours.dark !== 'menus cells') wrong += 1;
    console.log(`${name}: ${ours.paper.length} pages, ${same ? 'exactly the same as without the extension' : 'DIFFERENT'}, the screen is ${ours.dark ? 'dark' : 'LIGHT'} (${[...new Set(ours.names)].join(', ')})`);
  } catch (error) {
    wrong += 1;
    console.log(`${name}: could not be printed. ${error.message.split('\n')[0]}`);
  }
}));
process.exitCode = wrong ? 1 : 0;
