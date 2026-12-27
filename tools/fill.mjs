// Fills our own test files with the examples for the pictures of the store, the way a person would do it. Every language gets a tab of its own.
//   SHEET=<address> DOC=<address> node tools/fill.mjs            all languages, one minute
//   SHEET=<address> DOC=<address> node tools/fill.mjs de fr      only these
// ONLY for our own test files. The old tabs of these languages are replaced when the new ones are finished. All other tabs stay, and their names are shown.
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { FIRST_TO_LAST, LANGUAGES, WIDTHS, exampleOf, textsOf } from './example.mjs';
import { all, cell, click, entry, paste, point, press, tab, type, words } from './scenes.mjs';

const wait = (page, time) => page.waitForTimeout(time);
const [FIRST, LAST] = FIRST_TO_LAST;
const chosen = process.argv.slice(2);
const languages = chosen.length ? chosen : LANGUAGES;
const unknown = chosen.filter((one) => !LANGUAGES.includes(one));
if (unknown.length) throw new Error(`Not a language: ${unknown.join(', ')}. There are: ${LANGUAGES.join(', ')}`);

/** The blue frame of the cell that is chosen now. */
const placeOfTheCell = (page) => page.evaluate(() => { const sides = [...document.querySelectorAll('.active-cell-border')].map((one) => one.getBoundingClientRect()); return { left: Math.min(...sides.map((one) => one.left)), top: Math.min(...sides.map((one) => one.top)) }; });

/** Takes something with the mouse and puts it down in another place. */
async function drag(page, [x, y], [toX, toY]) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 6, y + 4, { steps: 3 });
  await page.mouse.move(toX, toY, { steps: 14 });
  await wait(page, 200);
  await page.mouse.up();
  await wait(page, 900);
}

const chartPlace = (page) => page.locator('.waffle-objwrap-gvizchart').first().boundingBox();
const closePanel = async (page) => { await page.locator('[aria-label="Close"]:visible').first().click(); await wait(page, 900); };

/** Two columns for every task. The numbers for it stand far to the right, where no picture shows them. In the end the chart lies beside the table. */
async function chart(page, numbers, title) {
  await all(cell('N2'), paste(numbers), cell('N2'), entry('Insert', 'Chart'), click('.docs-charts-editor-charttype-select-icon'))(page);
  await page.locator('.docs-charts-editor-charttype-menu [aria-label="Column chart"]').first().click();
  await wait(page, 900);
  // Google's own title would have an English "and" in it, in every language.
  await all(words('Customise'), words('Chart and axis titles'))(page);
  await page.locator('textarea[aria-label="Title text"]').fill(title);
  await press('Tab')(page);
  await closePanel(page);
  let { x, y, width, height } = await chartPlace(page);
  await point(x + 240, y + 14)(page);
  await drag(page, [x + width, y + height], [x + 516, y + 330]);
  ({ x, y } = await chartPlace(page));
  await drag(page, [x + 240, y + 14], [x + 240 + (642 - x), y + 14 + (198 - y)]);
  await press('Escape')(page);
}

const sheet = {
  all: '.docs-sheet-tab-name',
  open: '.docs-sheet-active-tab .docs-sheet-tab-name',
  nameIn: (language) => textsOf(language).sheet.tab,
  add: async (page) => { await page.locator('.docs-sheet-add-button').click(); await wait(page, 1500); },
  fill: async (page, language) => {
    const { sheet: html, forTheChart, paid } = exampleOf(language);
    await all(cell('A1'), paste(html))(page);
    for (const [index, width] of WIDTHS[language].entries()) {
      await cell(`${'ABCDEFG'[index]}1`)(page);
      const { left, top } = await placeOfTheCell(page);
      await point(left + 12, top - 12, 'right')(page); // the letter above it
      await page.locator('.goog-menuitem:visible', { hasText: 'Resize' }).last().click();
      await wait(page, 600);
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type(String(width));
      await page.keyboard.press('Enter');
      await wait(page, 700);
    }
    await chart(page, forTheChart, textsOf(language).sheet.chart);
    // A column with ticks
    await all(cell('G2'), paste(paid), cell(`G${FIRST}:G${LAST}`), entry('Insert', 'Tick box'))(page);
    for (const row of [3, 4, 5, 11, 14]) await all(cell(`G${row}`), press('Space'))(page);
    await cell('I18')(page);
  },
  go: async (page, name) => { await page.locator('.docs-sheet-tab').filter({ has: page.getByText(name, { exact: true }) }).first().click(); await wait(page, 900); },
  remove: async (page) => {
    await tab(page);
    await page.locator('.goog-menuitem:visible', { hasText: /^Delete$/ }).first().click();
    await wait(page, 600);
    await page.locator('button, [role=button]', { hasText: /^OK$/ }).locator('visible=true').last().click();
    await wait(page, 1200);
  },
  rename: async (page, name) => {
    await tab(page);
    await page.locator('.goog-menuitem:visible', { hasText: /^Rename$/ }).first().click();
    await all(type(name), press('Enter'), cell('I18'))(page);
  },
};

const options = '.chapter-item-label-and-buttons-container-selected [aria-label="Tab options"]';
const doc = {
  all: '.chapter-item-label',
  open: '.chapter-item-label-and-buttons-container-selected .chapter-item-label',
  nameIn: (language) => textsOf(language).doc.tab,
  add: entry('Insert', /^Tab/),
  fill: async (page, language) => { await paste(exampleOf(language).doc)(page); await wait(page, 1500); },
  go: async (page, name) => { await page.locator('.chapter-item-label').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) }).first().click(); await wait(page, 900); },
  remove: async (page) => {
    await click(options)(page);
    await page.locator('.goog-menuitem:visible', { hasText: /^Delete/ }).first().click();
    await wait(page, 700);
    await page.locator('button, [role=button]', { hasText: /^(Delete|OK)$/ }).locator('visible=true').last().click({ timeout: 1500 }).catch(() => {});
    await wait(page, 1500);
  },
  rename: async (page, name) => {
    await click(options)(page);
    await page.locator('.goog-menuitem:visible', { hasText: /^Rename/ }).first().click();
    await wait(page, 500);
    await page.keyboard.press('ControlOrMeta+a');
    await all(type(name), press('Enter'))(page);
  },
};

const context = await chromium.launchPersistentContext('', { channel: 'chromium', viewport: { width: 2300, height: 900 } }); // wide, so nothing has to be scrolled
async function open(address) {
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 40_000 });
  await wait(page, 7000);
  return page;
}
const namesOf = async (page, selector) => (await page.locator(selector).allTextContents()).map((one) => one.trim());
await Promise.all([[process.env.SHEET, sheet, 'sheet'], [process.env.DOC, doc, 'doc']].filter(([address]) => address).map(async ([address, does, name]) => {
  const pages = [];
  try {
    // One window makes all tabs. When several do that at the same moment, Google makes copies with "conflict" in their names.
    const maker = await open(address);
    pages.push(maker);
    const [now, ours] = [await namesOf(maker, does.all), LANGUAGES.map(does.nameIn)];
    const old = now.filter((one) => languages.map(does.nameIn).includes(one));
    const strange = now.filter((one) => !ours.includes(one));
    if (strange.length) console.log(`${name}: these tabs are not ours and stay: ${strange.join(', ')}`);
    const tabs = [];
    for (const language of languages) {
      await does.add(maker);
      tabs.push({ language, address: maker.url(), name: (await namesOf(maker, does.open))[0] });
    }
    const filling = tabs.map(async ({ language, address: place }) => {
      const page = await open(place);
      pages.push(page);
      await does.fill(page, language);
      await wait(page, 3500);
      await page.screenshot({ path: path.join(os.tmpdir(), `fill-${name}-${language}.png`) });
      await page.close();
    });
    await Promise.all(filling);
    // Only now, so that the old ones are still there when something goes wrong before.
    for (const one of old) await all((page) => does.go(page, one), does.remove)(maker);
    for (const one of tabs) await all((page) => does.go(page, one.name), (page) => does.rename(page, does.nameIn(one.language)))(maker);
    await wait(maker, 2500);
    console.log(`${name}: filled. Tabs now: ${(await namesOf(maker, does.all)).join(', ')}`);
  } catch (error) {
    console.log(`${name}: ${error.message.split('\n').slice(0, 3).join(' ')}`);
    process.exitCode = 1;
    await Promise.all(pages.filter((page) => !page.isClosed()).map((page, index) => page.screenshot({ path: path.join(os.tmpdir(), `fill-${name}-stopped-${index}.png`) })));
  }
}));
await context.close();
console.log(`Pictures of the filled tabs: ${path.join(os.tmpdir(), 'fill-*.png')}`);
