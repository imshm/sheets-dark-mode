// Checks our promises on Google's public example files, with and without the extension. Run it before every release:
//   pnpm promises
// 1. The paper is exactly the same when Google prints.
// 2. Chrome's own print menu prints the cells in their real colors, and the page has no dark background on paper.
// 3. In the box for editing a cell every style is exactly the one of Google, because Sheets saves these colors in the file.
// 4. On paper a chart is exactly the original too.
import path from 'node:path';
import { chromium } from '@playwright/test';
import { FILES } from './google.mjs';

const extension = path.join(import.meta.dirname, '../extension');
let wrong = 0;
const say = (isRight, text) => { if (!isRight) wrong += 1; console.log(`${isRight ? 'right' : 'WRONG'}  ${text}`); };

/** Opens a file, does something in it and closes everything again. */
async function inFile(name, load, action, prepare = async () => {}) {
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', viewport: { width: 1200, height: 760 }, args: load ? [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] : [] });
  try {
    const page = await context.newPage();
    await prepare(page);
    await page.goto(`https://docs.google.com/${FILES[name]}/edit`, { waitUntil: 'domcontentloaded', timeout: 40_000 });
    await page.waitForTimeout(6500);
    if (load && !(await page.evaluate(() => document.documentElement.hasAttribute('data-dark-mode-for-sheets')))) throw new Error('the page is not dark');
    return await action(page);
  } finally {
    await context.close();
  }
}
const both = (...given) => Promise.all([false, true].map((load) => inFile(given[0], load, ...given.slice(1))));
const attempt = (name, work) => work().catch((error) => say(false, `${name}: ${error.message.split('\n')[0]}`));

// ---------------------------------------------------------------- 1. Google prints
const googlesPaper = (name) => attempt(`paper of ${name}`, async () => {
  const [original, ours] = await both(name, async (page) => {
    await page.mouse.click(600, 400);
    await page.keyboard.press('ControlOrMeta+p');
    await page.waitForTimeout(3500);
    if (FILES[name].startsWith('spreadsheets')) await page.getByText('Next', { exact: true }).first().click();
    await page.waitForFunction(() => window.paper?.length, null, { timeout: 15_000 });
    return page.evaluate(() => window.paper);
  }, (page) => page.addInitScript(() => {
    // Chrome tells the page "beforeprint", takes what is there, and then tells it "afterprint". No printer is used.
    window.print = () => {
      dispatchEvent(new Event('beforeprint'));
      const onScreen = '.kix-canvas-tile-content, [id$="grid-table-container"] canvas, .waffle-objwrap-gvizchart canvas, .waffle-printing-preview-pane canvas';
      window.paper = [...document.querySelectorAll('canvas')].filter((canvas) => !canvas.matches(onScreen) && canvas.width > 300 && canvas.height > 300).map((canvas) => canvas.toDataURL());
      dispatchEvent(new Event('afterprint'));
    };
  }));
  say(original.length > 0 && original.length === ours.length && original.every((one, index) => one === ours[index]), `${name}, printed by Google: ${ours.length} pages of ${original.length} compared pixel by pixel`);
});

// ---------------------------------------------------------------- 2. Chrome's own menu
const chromesPaper = (name) => attempt(`Chrome's print of ${name}`, async () => {
  const [original, ours] = await both(name, async (page) => {
    await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
    await page.emulateMedia({ media: 'print' });
    const seen = await page.evaluate(() => {
      const grid = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
      const { data } = grid.getContext('2d').getImageData(0, 0, grid.width, grid.height);
      let light = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 0 || data[i] + data[i + 1] + data[i + 2] > 690) light += 1;
      const styles = ['html', 'body', '#docs-chrome', '#docs-editor', '#docs-menubar .menu-button'].map((one) => { const { color, backgroundColor } = getComputedStyle(document.querySelector(one)); return `${one}: ${color} on ${backgroundColor}`; });
      return { light: Math.round((400 * light) / data.length), styles };
    });
    await page.emulateMedia({ media: null });
    await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    await page.waitForTimeout(700);
    seen.darkAgain = await page.evaluate(() => document.body.classList.contains('docsDarkMode'));
    return seen;
  });
  say(Math.abs(original.light - ours.light) <= 1 && ours.darkAgain, `${name}, printed with Chrome's own menu: ${ours.light}% of the cells area is light, without the extension ${original.light}%, afterwards it is ${ours.darkAgain ? 'dark again' : 'NOT dark again'}`);
  const different = original.styles.filter((one, index) => one !== ours.styles[index]);
  say(different.length === 0, `${name}, colors of the page on paper${different.length ? `: ${different.map((one) => `${one} became ${ours.styles[original.styles.indexOf(one)]}`).join(' | ')}` : ' are the ones of Google'}`);
});

// ---------------------------------------------------------------- 3. the box for editing a cell
const editingBox = (name) => attempt(`editing in ${name}`, async () => {
  const [original, ours] = await both(name, async (page) => {
    const look = (state) => page.evaluate((now) => {
      const found = {};
      for (const [index, box] of [...document.querySelectorAll('.input-box, .cell-input:not(.input-box *, #t-formula-bar-input *)')].entries()) {
        const extra = document.createElement('div');
        // What Google puts into the box: links, parts in bold, chips
        for (const [tag, className] of [['a', 'waffle-rich-text-link'], ['a', ''], ['b', ''], ['span', ''], ['span', 'waffle-rich-text-chip'], ['font', '']]) { const part = document.createElement(tag); part.className = className; part.textContent = 'x'; if (tag === 'a') part.href = 'https://example.com'; extra.append(part); }
        box.append(extra);
        for (const element of [box, ...box.querySelectorAll('*')]) {
          for (const pseudo of [null, '::before', '::after']) {
            const style = getComputedStyle(element, pseudo);
            const at = `${now}, box ${index}, ${element === box ? 'the box itself' : `${element.tagName} ${element.className}`}${pseudo ?? ''}`;
            found[at] = Object.fromEntries([...style].filter((one) => !one.startsWith('--') && one !== 'filter').map((one) => [one, style.getPropertyValue(one)]));
          }
        }
        extra.remove();
      }
      return found;
    }, state);
    const closed = await look('closed');
    await page.mouse.dblclick(500, 330);
    await page.waitForTimeout(900);
    return { ...closed, ...(await look('open')) };
  });
  const places = Object.keys(original);
  const different = places.flatMap((at) => Object.keys(original[at]).filter((one) => original[at][one] !== ours[at]?.[one]).map((one) => `${at}: ${one} is ${ours[at]?.[one]} instead of ${original[at][one]}`));
  say(places.length > 10 && different.length === 0, `${name}, box for editing a cell: ${places.length} elements with all their styles compared${different.length ? `\n         ${different.slice(0, 12).join('\n         ')}` : ''}`);
});

// ---------------------------------------------------------------- 4. charts
const charts = (name) => attempt(`charts of ${name}`, async () => {
  const [original, ours] = await both(name, async (page) => {
    const seen = () => page.evaluate(() => [...document.querySelectorAll('.waffle-objwrap-gvizchart canvas')].map((one) => one.toDataURL()));
    const screen = await seen();
    await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
    const paper = await seen();
    await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    return { screen, paper };
  });
  const isSame = original.paper.length > 0 && original.paper.every((one, index) => one === ours.paper[index]);
  say(isSame && original.screen[0] !== ours.screen[0], `${name}, ${original.paper.length} charts on paper are pixel by pixel the original, on the screen they are dark`);
});

// Not everything at once, the computer and Google need some air. `pnpm promises editing` checks only the last one.
const only = process.argv[2];
if (only !== 'editing') {
  await Promise.all([googlesPaper('letter'), googlesPaper('invoices'), googlesPaper('links')]);
  await Promise.all([chromesPaper('invoices'), chromesPaper('letter'), charts('ads')]);
}
await Promise.all([editingBox('links'), editingBox('invoices')]);
console.log(wrong ? `\n${wrong} promises are broken.` : '\nAll promises are kept.');
process.exitCode = wrong ? 1 : 0;
