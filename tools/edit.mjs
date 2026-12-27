// The most important promise: editing in dark mode must not change the colors of a file.
// Types into a sheet that everybody with the link may edit, once with and once without the extension, and compares what Google has saved.
//   node tools/edit.mjs <address of an empty test sheet>
// ONLY for our own test sheet. It writes over the first cells.
import path from 'node:path';
import { chromium } from '@playwright/test';
import { SHEET_HTML } from './example.mjs';

const extension = path.join(import.meta.dirname, '../extension');
const id = /\/d\/([\w-]+)/.exec(process.argv[2] ?? '')?.[1];
if (!id) throw new Error('The address of our own test sheet is missing.');

/** Every cell as Google has saved it: its text, and the colors it has in the simple web view of the sheet. */
async function saved(page) {
  await page.goto(`https://docs.google.com/spreadsheets/d/${id}/htmlview`, { waitUntil: 'load' });
  const frame = page.frames().find((one) => one.url().includes('/htmlview/sheet')) ?? page.mainFrame();
  return frame.evaluate(() => [...document.querySelectorAll('table.waffle tbody tr')].slice(0, 16).map((row) => [...row.querySelectorAll('td')].slice(0, 8).map((cell) => {
    const inner = cell.querySelector('span, div, a') ?? cell;
    return [cell.textContent, getComputedStyle(cell).backgroundColor, getComputedStyle(inner).color].join(' | ');
  })));
}

async function start(load) {
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'], args: load ? [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] : [] });
  const page = await context.newPage();
  await page.goto(`https://docs.google.com/spreadsheets/d/${id}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7000);
  return { context, page };
}
const goTo = async (page, cell) => { await page.click('#t-name-box'); await page.keyboard.type(cell); await page.keyboard.press('Enter'); await page.waitForTimeout(300); };
const waitUntilSaved = (page) => page.waitForTimeout(4000);

/** The same work a person does. Every way to change a cell is in it. */
async function work(page, word) {
  await goTo(page, 'A4'); await page.keyboard.type(`${word} typed`); await page.keyboard.press('Enter'); // over a cell
  await goTo(page, 'B2'); await page.keyboard.press('F2'); await page.keyboard.type(` ${word}`); await page.keyboard.press('Enter'); // white text on navy, in the cell
  await goTo(page, 'F5'); await page.keyboard.press('F2'); await page.keyboard.type(` ${word}`); await page.keyboard.press('Enter'); // dark red on pink
  await goTo(page, 'E6'); await page.keyboard.press('F2'); await page.keyboard.press('Home'); await page.keyboard.type('1'); await page.keyboard.press('Enter'); // a colored number
  await goTo(page, 'A7'); await page.click('#t-formula-bar-input .cell-input'); await page.keyboard.press('End'); await page.keyboard.type(` ${word}`); await page.keyboard.press('Enter'); // in the formula bar
  await goTo(page, 'A8'); await page.keyboard.press('F2'); await page.keyboard.press('Shift+Home'); await page.keyboard.press('ControlOrMeta+b'); await page.keyboard.press('End'); await page.keyboard.type(` ${word}`); await page.keyboard.press('Enter'); // a part in bold
  await goTo(page, 'H3'); await page.keyboard.type(`new ${word}`); await page.keyboard.press('Enter'); // an empty cell
  await goTo(page, 'F3'); await page.keyboard.press('ControlOrMeta+c'); await goTo(page, 'H5'); await page.keyboard.press('ControlOrMeta+v'); await page.waitForTimeout(600); // copy and paste
  await waitUntilSaved(page);
}

async function fill(page) {
  await goTo(page, 'A1');
  await page.evaluate((html) => navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob(['x'], { type: 'text/plain' }) })]), SHEET_HTML);
  await page.keyboard.press('ControlOrMeta+v');
  await waitUntilSaved(page);
}

const results = {};
for (const load of [false, true]) {
  const { context, page } = await start(load);
  await fill(page);
  await work(page, 'x');
  results[load] = await saved(page);
  await context.close();
}
const differences = results[false].flatMap((row, y) => row.map((cell, x) => (cell === results[true][y]?.[x] ? null : `${String.fromCharCode(65 + x)}${y + 1}: without "${cell}", with "${results[true][y]?.[x]}"`))).filter(Boolean);
console.log(differences.length ? `DIFFERENT, the extension changes the file:\n${differences.join('\n')}` : `The same ${results[true].flat().length} cells with and without the extension: every text and every color.`);
process.exitCode = differences.length ? 1 : 0;
