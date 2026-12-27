// The most important promise: working in dark mode must not change what is saved in a file, what is copied out of it, or a chart that is downloaded.
// Does the same work with and without the extension, in files that everybody with the link may edit, and compares the results.
//   SHEET=<address> DOC=<address> SLIDES=<address> node tools/edit.mjs      one of the three is enough
// ONLY for our own test files. Every browser makes a tab or a slide of its own in the file and deletes it at the end.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { CLEAN_UP, all, cell, click, entry, paste, point, prepare, press, type } from './scenes.mjs';

const extension = path.resolve(process.env.EXTENSION_DIR ?? path.join(import.meta.dirname, '../extension'));
const idOf = (address) => /\/d\/([\w-]+)/.exec(address)[1];

/** What the page would give to the clipboard. The clipboard of this computer is not touched. */
const copy = (name) => async (page, results) => {
  const html = await page.evaluate(() => {
    const { contentWindow: inside = window } = document.activeElement;
    const data = new inside.DataTransfer();
    inside.document.activeElement.dispatchEvent(new inside.ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: data }));
    return data.getData('text/html');
  });
  results.push([name, html]);
};
const pasteCopied = async (page, results) => paste(results.at(-1)[1])(page);
/** A part of the text in a cell gets another look. */
const inTheCell = (keys) => all(press('F2'), press('Shift+Home'), press(keys), press('Enter'));

const sheet = [
  cell('A4'), type('x typed'), press('Enter'), // over a cell
  cell('B2'), press('F2'), type(' x'), press('Enter'), // white text on navy, in the cell
  cell('F5'), press('F2'), type(' x'), press('Enter'), // green on green
  cell('E6'), press('F2'), press('Home'), type('1'), press('Enter'), // a colored number
  cell('A7'), point(400, 129), press('End'), type(' x'), press('Enter'), // in the bar above the cells
  cell('A8'), press('F2'), press('Shift+Home'), press('ControlOrMeta+b'), press('End'), type(' x'), press('Enter'), // a part in bold
  cell('B9'), inTheCell('ControlOrMeta+i'), // only the look
  cell('H3'), type('new x'), press('Enter'), // an empty cell
  cell('H6'), type('see https://example.com/x now'), press('Enter'), // Google makes a link out of it
  cell('H7'), type('a part x'), press('Shift+Home'), press('ControlOrMeta+k'), type('example.org'), press('Enter'), press('Enter'), // a link on a text
  cell('H6'), point(400, 129), press('End'), type(' y'), press('Enter'), // a link and a text, changed in the bar
  cell('F3'), copy('one cell'), cell('H5'), pasteCopied,
  cell('A1:H11'), copy('the whole table'),
];
const SHEET_CHANGES = ['x typed', 'Who x', 'Done x', '1410', 'Bookshelf x', 'Bathroom tiles x', 'new x', 'https://example.com/x', 'now y', 'a part x'];

const word = point(545, 335, 'left', 2); // "evening" in our example
const toTheEndOfTheLine = press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End'); // on a Mac, "End" only scrolls
const doc = [
  point(480, 288), toTheEndOfTheLine, type(' x'), // in the heading
  point(620, 544), toTheEndOfTheLine, type(' x'), // in the table
  word, press('ControlOrMeta+u'), copy('a word'), press('ControlOrMeta+ArrowDown'), press('Enter'), type('Pasted: '), pasteCopied,
  press('Enter'), type('Normal, '), press('ControlOrMeta+b'), type('bold, '), press('ControlOrMeta+b'), press('ControlOrMeta+i'), type('italic'), press('ControlOrMeta+i'),
  press('Enter'), type('See https://example.com/x now'), // Google makes a link out of it
  press('Enter'), type('Marked'), press('Shift+Home'), click('#bgColorButton'), click('[aria-label="yellow" i], [aria-label*="yellow" i]'), click('#textColorButton'), click('[aria-label="red" i], [aria-label*="red" i]'), press('ArrowRight'),
  press('ControlOrMeta+a'), copy('the whole document'),
];
const DOC_CHANGES = ['evening', 'Pasted:', 'bold,', 'italic', 'https://example.com/x', 'Marked', 'mountains x', 'lake x'];

const slides = [
  point(747, 380), toTheEndOfTheLine, type(' x'), // in the title
  point(747, 380, 'left', 2), press('ControlOrMeta+b'), copy('a word'), // a word in bold
  point(747, 478), type('Plan for the summer '), pasteCopied, // the text below, with the copied word
  press('Shift+Home'), press('ControlOrMeta+k'), type('example.org'), press('Enter'), press('Escape'), press('Escape'), // a link
  point(747, 380), press('Escape'), click('#fillColorMenuButton'), click('[aria-label="yellow" i], [aria-label*="yellow" i]'), // the box gets a color
];
/** The file as Google has saved it, only the tab of this browser. */
async function savedSheet(context, address, page) {
  const name = (await page.locator('.docs-sheet-active-tab').innerText()).trim();
  const answer = await context.request.get(`https://docs.google.com/spreadsheets/d/${idOf(address)}/export?format=zip`);
  const folder = mkdtempSync(path.join(os.tmpdir(), 'dark-mode-edit-'));
  const file = path.join(folder, 'sheet.zip');
  writeFileSync(file, await answer.body());
  const html = execFileSync('unzip', ['-p', file, `${name}.html`], { encoding: 'utf8' });
  rmSync(folder, { recursive: true });
  return html;
}
async function savedDoc(context, address, page) {
  const tab = new URL(page.url()).searchParams.get('tab');
  return (await context.request.get(`https://docs.google.com/document/d/${idOf(address)}/export?format=html&tab=${tab}`)).text();
}

/** The slide as a drawing: every shape and letter with its color. */
async function savedSlide(context, address, page) {
  const slide = /id\.([\w-]+)/.exec(page.url())[1];
  const drawing = await (await context.request.get(`https://docs.google.com/presentation/d/${idOf(address)}/export/svg?id=${idOf(address)}&pageid=${slide}`)).text();
  // The names in it and the time stamp in a link are different every time.
  return drawing.replaceAll(slide, 'slide').replace(/ id="[^"]*"|url\(#[^)]*\)/g, '').replace(/&amp;ust=\d+&amp;usg=[\w-]+/g, '');
}

/** Every text with all its styles. The names of classes and the numbers that Google gives to things are different every time, the styles are not. */
async function partsOf(context, html) {
  const page = await context.newPage();
  await page.setContent(html);
  const parts = await page.evaluate(() => [...document.body.querySelectorAll('td, p, h1, h2, li, span, a, b, i, div')].filter((one) => one.textContent.trim()).map((one) => {
    const { color, backgroundColor, fontWeight, fontStyle, fontFamily, fontSize, textDecorationLine, textDecorationColor, borderTopColor, borderBottomColor } = getComputedStyle(one);
    return [one.tagName, `"${one.textContent.trim().slice(0, 60)}"`, color, backgroundColor, fontWeight, fontStyle, fontFamily, fontSize, textDecorationLine, textDecorationColor, borderTopColor, borderBottomColor].join(' ');
  }));
  await page.close();
  return parts;
}

async function chartPicture(page) {
  await all(cell('A2'), entry('Insert', 'Chart'))(page);
  const [x, y] = await page.evaluate(() => { const box = document.querySelector('.waffle-objwrap-gvizchart').getBoundingClientRect(); return [box.right - 18, box.top + 18]; });
  await point(x, y)(page);
  await page.locator('.goog-menuitem:visible, .goog-submenu:visible', { hasText: 'Download' }).last().click();
  await page.waitForTimeout(600);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.goog-menuitem:visible', { hasText: 'PNG' }).last().click()]);
  return readFileSync(await download.path()).toString('base64');
}

/** The same work a person does. Gives back everything that must be the same with and without us. */
async function work(program, address, load) {
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', viewport: { width: 1360, height: 800 }, args: load ? [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] : [] });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  try {
    await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 40_000 });
    await page.waitForTimeout(6000);
    const state = await page.evaluate(() => document.documentElement.getAttribute('data-dark-mode-for-sheets'));
    if (state !== (load ? 'menus cells' : null)) throw new Error(`The page should be ${load ? 'dark' : 'light'}, but it is "${state}".`);
    await prepare(page, program);
    const copied = [];
    for (const step of { spreadsheets: sheet, document: doc, presentation: slides }[program]) await step(page, copied);
    const results = {};
    for (const [name, html] of copied) results[`copied: ${name}`] = await partsOf(context, html);
    if (program === 'spreadsheets') results['a downloaded chart'] = [await chartPicture(page)];
    await page.waitForTimeout(3500);
    if (program === 'presentation') results['saved in the file'] = (await savedSlide(context, address, page)).match(/<[^>]+>/g);
    else results['saved in the file'] = await partsOf(context, await (program === 'document' ? savedDoc : savedSheet)(context, address, page));
    for (let i = 0; i < 3; i += 1) await page.keyboard.press('Escape');
    await CLEAN_UP[program](page);
    return results;
  } catch (error) {
    await page.screenshot({ path: path.join(os.tmpdir(), `edit-problem-${program}-${load}.png`) });
    throw error;
  } finally {
    await context.close();
  }
}

let wrong = 0;
await Promise.all([['spreadsheets', process.env.SHEET, SHEET_CHANGES], ['document', process.env.DOC, DOC_CHANGES], ['presentation', process.env.SLIDES, ['#ffab40', '#0097a7']]].filter(([, address]) => address).map(async ([program, address, changes]) => {
  const [ours, original] = await Promise.all([true, false].map((load) => work(program, address, load)));
  const lines = [];
  for (const [name, parts] of Object.entries(ours)) {
    const different = Array.from({ length: Math.max(parts.length, original[name].length) }, (_, index) => index).filter((index) => parts[index] !== original[name][index]);
    lines.push(`${different.length || parts.length === 0 ? 'WRONG' : 'right'}  ${program}, ${name}: ${parts.length} parts compared${different.slice(0, 5).map((index) => `\n   without: ${original[name][index]?.slice(0, 260)}\n   with:    ${parts[index]?.slice(0, 260)}`).join('')}`);
    wrong += different.length || parts.length === 0 ? 1 : 0;
  }
  // A test that has done nothing would find no difference either.
  const text = ours['saved in the file'].join('\n').replaceAll(',', '');
  for (const change of changes.filter((one) => !text.includes(one.replaceAll(',', '')))) { wrong += 1; lines.push(`WRONG  ${program}: the test itself did not work, "${change}" is missing in the file`); }
  console.log(lines.join('\n'));
}));
console.log(wrong ? `\n${wrong} things are wrong.` : '\nThe files, the copies and the picture are the same with and without the extension.');
process.exitCode = wrong ? 1 : 0;
