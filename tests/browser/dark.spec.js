import '../../extension/lib/colors.js';
import { SHEET, cellOf, expect, mark, pixel, seen, test } from './fixtures.js';
import { CELLS } from './google.js';

const { apart, ground, ink, turned } = globalThis.darkSheetColors;
const original = (one) => ({ cell: one.cell, text: one.text });
const dark = (one) => ({ cell: ground(one.cell), text: ink(one.text, one.cell) });

test('every cell and every text gets the color from the rules', async ({ open }) => {
  const page = await open();
  for (const one of CELLS) expect(await cellOf(page, one), one.name).toEqual(dark(one));
  expect(page.errors).toEqual([]);
});

test('white text on a dark cell stays white, hidden text stays hidden', async ({ open }) => {
  const page = await open();
  expect((await cellOf(page, CELLS.find(({ name }) => name === 'navy header'))).text).toBe('#ffffff');
  const hidden = await cellOf(page, CELLS.find(({ name }) => name === 'hidden'));
  expect(hidden.text).toBe(hidden.cell);
});

test('the page itself does not notice: its own colors are the same after painting', async ({ open }) => {
  const page = await open();
  expect(await page.evaluate(() => window.stylesAfter)).toEqual(['#ff0000', 'rgba(31, 31, 31, 0.133)']);
});

test('switched off, everything is painted exactly as before', async ({ open, set }) => {
  await set({ on: false });
  const page = await open();
  await expect.poll(() => mark(page)).toBe(null);
  for (const one of CELLS) await expect.poll(() => cellOf(page, one), one.name).toEqual(original(one));
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('docs-chrome')).backgroundColor)).toBe('rgb(248, 250, 253)');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(255, 255, 255)');
});

test('switching changes an open file at once, and back again', async ({ open, set }) => {
  const page = await open();
  const plain = CELLS[0];
  await set({ on: false });
  await expect.poll(() => cellOf(page, plain)).toEqual(original(plain));
  await set({ on: true });
  await expect.poll(() => cellOf(page, plain)).toEqual(dark(plain));
  await set({ cells: false });
  await expect.poll(() => cellOf(page, plain)).toEqual(original(plain));
  expect(await mark(page)).toBe('menus');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('docs-chrome')).backgroundColor)).toBe('rgb(27, 27, 27)');
});

test('after switching, the page has its real size again', async ({ open, set }) => {
  const page = await open();
  await set({ on: false });
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => [document.documentElement.clientHeight, Object.hasOwn(document.documentElement, 'clientHeight')])).toEqual([500, false]);
});

test('a chart keeps its strong colors, and turns around when somebody switches', async ({ open, set }) => {
  const page = await open();
  expect(await pixel(page, 20, 30, 'chart')).toBe('#4285f4');
  expect(await pixel(page, 80, 30, 'chart')).toBe(ground('#ffffff'));
  const filter = () => page.evaluate(() => document.getElementById('chart').style.filter);
  expect(await filter()).toBe('');
  await set({ on: false });
  await expect.poll(filter).toContain('invert');
  await set({ on: true });
  await expect.poll(filter).toBe('');
});

test('the simple table that comes first has the same colors', async ({ open }) => {
  const page = await open();
  const colors = await page.evaluate(() => [...document.querySelectorAll('.waffle td')].map((cell) => { const style = getComputedStyle(cell); return [style.backgroundColor, style.color]; }));
  const css = (color) => `rgb(${[1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)).join(', ')})`;
  expect(colors).toEqual([[css(ground('#ffffff')), css(ink('#000000', '#ffffff'))], [css(ground('#ffd966')), css(ink('#000000', '#ffd966'))]]);
});

test('the box for editing a cell keeps its real colors, so no wrong color can get into a file', async ({ open, set }) => {
  const page = await open();
  const editor = () => page.evaluate(() => { const { color, backgroundColor } = getComputedStyle(document.getElementById('waffle-rich-text-editor')); return { color, backgroundColor, turned: getComputedStyle(document.getElementById('frame')).filter !== 'none' }; });
  expect(await editor()).toEqual({ color: 'rgb(0, 0, 0)', backgroundColor: 'rgb(255, 255, 255)', turned: true });
  await set({ cells: false });
  await expect.poll(editor).toEqual({ color: 'rgb(0, 0, 0)', backgroundColor: 'rgb(255, 255, 255)', turned: false });
  await set({ on: false });
  await expect.poll(editor).toEqual({ color: 'rgb(0, 0, 0)', backgroundColor: 'rgb(255, 255, 255)', turned: false });
});

/** Opens the box for a cell with these colors, like Sheets does. Says what a person sees in it, and right behind its blue frame. */
async function edit(page, cell, text) {
  await page.evaluate((colors) => {
    const editor = document.getElementById('waffle-rich-text-editor');
    for (const one of [editor.parentElement, editor]) Object.assign(one.style, colors);
    editor.textContent = '\u2588\u2588\u2588';
    editor.style.font = '30px/40px Arial';
    editor.style.width = editor.style.height = '100px';
    editor.focus();
  }, { backgroundColor: cell, color: text });
  return { frame: await seen(page, 304, 340), cell: await seen(page, 380, 400), text: await seen(page, 330, 326) };
}

for (const [name, cell, text] of [['a white cell', '#ffffff', '#000000'], ['a pale green cell', '#b7e1cd', '#0b5c33'], ['a yellow cell', '#ffd966', '#000000'], ['a navy cell with white text', '#1c4587', '#ffffff'], ['a black cell', '#000000', '#ffffff'], ['a blue cell with white text', '#1155cc', '#ffffff']]) {
  test(`${name} looks almost the same while somebody edits it, up to the frame`, async ({ open }) => {
    const page = await open();
    const box = await edit(page, cell, text);
    expect(box.frame, 'no light edge').toBe(box.cell);
    expect(apart(box.cell, ground(cell)), `the cell is ${box.cell}, painted it is ${ground(cell)}`).toBeLessThan(0.16);
    expect(apart(box.text, ink(text, cell)), `the text is ${box.text}, painted it is ${ink(text, cell)}`).toBeLessThan(0.16);
  });
}

test('the box for editing changes with every cell, and says nothing about the switch', async ({ open, set }) => {
  const page = await open();
  await edit(page, '#1c4587', '#ffffff');
  expect((await edit(page, '#ffffff', '#000000')).cell).toBe(turned('#ffffff'));
  expect((await edit(page, '#1c4587', '#ffffff')).cell).toBe('#1c4587');
  await set({ on: false });
  await expect.poll(() => mark(page)).toBe(null);
  expect((await edit(page, '#ffffff', '#000000'))).toEqual({ frame: '#ffffff', cell: '#ffffff', text: '#000000' });
});

test('inside of the box for editing a cell, every style is exactly the one of Google', async ({ open, set }) => {
  const page = await open();
  const styles = () => page.evaluate(() => [...document.querySelectorAll('#frame, #frame *, #closed-editor, #closed-editor *')].flatMap((element) => [null, '::before'].map((part) => {
    const style = getComputedStyle(element, part);
    return Object.fromEntries([...style].filter((name) => !name.startsWith('--')).map((name) => [name, style.getPropertyValue(name)]));
  })));
  const dark = await styles();
  await set({ on: false });
  await expect.poll(() => mark(page)).toBe(null);
  const original = await styles();
  for (const [index, style] of dark.entries()) {
    const different = Object.keys(style).filter((name) => style[name] !== original[index][name] && name !== 'filter');
    expect(different.map((name) => `${name}: ${original[index][name]} became ${style[name]}`), `element ${index}`).toEqual([]);
  }
});

test('an error page of Google stays light: its texts have no color of their own', async ({ context, worker }) => {
  expect(worker).toBeTruthy();
  const page = await context.newPage();
  await page.goto('https://docs.google.com/document/d/deleted-file/edit');
  await expect.poll(() => mark(page)).toBe(null);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
});

test('with white cells the first simple table is white too', async ({ open, set }) => {
  await set({ cells: false });
  const page = await open();
  await expect.poll(() => mark(page)).toBe('menus');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.waffle .s0')).backgroundColor)).toBe('rgb(255, 255, 255)');
});

for (const kind of ['copy', 'cut']) {
  test(`${kind}: text out of a window has the colors of Google, and nothing is painted again for it`, async ({ open }) => {
    const page = await open();
    const colors = () => page.evaluate(() => ['.old-window', '.panel', '#closed-editor'].map((one) => { const { color, backgroundColor } = getComputedStyle(document.querySelector(one)); return `${color} on ${backgroundColor}`; }));
    const dark = await colors();
    expect(await page.evaluate((name) => {
      getSelection().selectAllChildren(document.querySelector('.panel'));
      const before = window.painted;
      // A real copy would write over the clipboard of this computer. Chrome reads the colors right after this event.
      document.querySelector('.panel').dispatchEvent(new ClipboardEvent(name, { bubbles: true, cancelable: true }));
      // The page can answer before Chrome reads them.
      return Promise.resolve().then(() => {
        const seen = ['.old-window', '.panel', '#closed-editor'].map((one) => { const { color, backgroundColor } = getComputedStyle(document.querySelector(one)); return `${color} on ${backgroundColor}`; });
        return new Promise((done) => { setTimeout(() => done({ seen, paintedAgain: window.painted - before }), 500); });
      });
    }, kind)).toEqual({ seen: ['rgba(0, 0, 0, 0.54) on rgb(255, 255, 255)', 'rgb(31, 31, 31) on rgb(255, 255, 255)', 'rgb(31, 31, 31) on rgb(255, 255, 255)'], paintedAgain: 0 });
    expect(await colors()).toEqual(dark);
    expect(await mark(page)).toBe('menus cells');
    expect(await page.evaluate(() => document.body.classList.contains('docsDarkMode'))).toBe(true);
  });
}

test('text dragged out of a window goes without colors', async ({ open }) => {
  const page = await open();
  expect(await page.evaluate(() => {
    getSelection().selectAllChildren(document.querySelector('.panel'));
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/plain', 'Panel');
    dataTransfer.setData('text/html', '<p style="color: rgb(227, 227, 227); background: rgb(19, 19, 20)">Panel</p>'); // like Chrome does it
    document.querySelector('.panel').dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer }));
    return dataTransfer.types;
  })).toEqual(['text/plain']);
});

test('the pipette for an own color finds the real colors on the screen, afterwards all is dark again', async ({ context, open }) => {
  // No real pipette, it would wait for the mouse of the person at this computer.
  await context.addInitScript(() => { if (window.EyeDropper) EyeDropper.prototype.open = async function open() { const { data } = document.getElementById('grid').getContext('2d').getImageData(340, 5, 1, 1); window.picked = [...data].slice(0, 3).join(); await new Promise((done) => { setTimeout(done, 200); }); return { sRGBHex: window.picked }; }; });
  const page = await open();
  const yellow = CELLS.find(({ name }) => name === 'yellow');
  await expect.poll(() => cellOf(page, yellow)).toEqual(dark(yellow));
  expect(await page.evaluate(() => new EyeDropper().open())).toEqual({ sRGBHex: '255,217,102' });
  await expect.poll(() => mark(page)).toBe('menus cells');
  await expect.poll(() => cellOf(page, yellow)).toEqual(dark(yellow));
  // Somebody presses Escape: the promise fails, and it is dark again too.
  await page.evaluate(() => { EyeDropper.prototype.open.call({}).catch(() => {}); });
  await expect.poll(() => mark(page)).toBe('menus cells');
});

test('when Google copies cells itself, nothing changes for a moment', async ({ open }) => {
  const page = await open();
  expect(await page.evaluate(() => {
    getSelection().selectAllChildren(document.querySelector('.old-window .title'));
    const event = new ClipboardEvent('copy', { bubbles: true, cancelable: true });
    event.preventDefault();
    document.body.addEventListener('copy', (one) => one.preventDefault(), { once: true });
    document.querySelector('.old-window .title').dispatchEvent(event);
    return document.documentElement.getAttribute('data-dark-mode-for-sheets');
  })).toBe('menus cells');
});

for (const [name, address] of [['the list of files', 'https://docs.google.com/spreadsheets/u/0/'], ['a published sheet', 'https://docs.google.com/spreadsheets/d/e/2PACX-1v/pubhtml'], ['the slide show', 'https://docs.google.com/presentation/d/abc/present'], ['a preview', 'https://docs.google.com/document/d/abc/preview'], ['a form', 'https://docs.google.com/forms/d/abc/edit']]) {
  test(`${name} is left alone`, async ({ open }) => {
    const page = await open(address);
    await page.waitForTimeout(300);
    expect(await mark(page)).toBe(null);
    expect(await pixel(page, 5, 5)).toBe('#ffffff');
  });
}

for (const address of [SHEET, 'https://docs.google.com/spreadsheets/u/1/d/abc/edit', 'https://docs.google.com/document/d/abc/edit?tab=t.0', 'https://docs.google.com/presentation/d/abc/edit#slide=id.p', 'https://docs.google.com/a/example.com/spreadsheets/d/abc/edit', 'https://docs.google.com/document/d/abc/comment', 'https://docs.google.com/spreadsheets/d/abc/']) {
  test(`works at ${address}`, async ({ open }) => {
    expect(await mark(await open(address))).toBe('menus cells');
  });
}

test('each program can be switched off alone', async ({ open, set }) => {
  await set({ document: false });
  const doc = await open('https://docs.google.com/document/d/abc/edit');
  await expect.poll(() => mark(doc)).toBe(null);
  expect(await mark(await open())).toBe('menus cells');
});

test.describe('while the computer is light', () => {
  test.use({ colorScheme: 'light' });
  test('"like my computer" stays light and follows when the computer gets dark', async ({ open, set }) => {
    await set({ when: 'computer' });
    const page = await open();
    await expect.poll(() => mark(page)).toBe(null);
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect.poll(() => mark(page)).toBe('menus cells');
  });
});

test('the class of Google comes back when Google takes it away, without an endless loop', async ({ open, set }) => {
  const page = await open();
  const has = () => page.evaluate(() => document.body.classList.contains('docsDarkMode'));
  expect(await has()).toBe(true);
  await page.evaluate(() => document.body.classList.remove('docsDarkMode'));
  await expect.poll(has).toBe(true);
  const changes = await page.evaluate(async () => { let count = 0; new MutationObserver((all) => { count += all.length; }).observe(document.body, { attributes: true }); await new Promise((done) => { setTimeout(done, 300); }); return count; });
  expect(changes).toBe(0);
  await set({ on: false });
  await expect.poll(has).toBe(false);
});

test('when Google itself is set to dark, switching us off does not touch that', async ({ open, set }) => {
  await set({ on: false });
  const page = await open();
  await page.evaluate(() => document.body.classList.add('docsDarkMode'));
  await set({ on: true });
  await expect.poll(() => mark(page)).toBe('menus cells');
  await set({ on: false });
  await expect.poll(() => mark(page)).toBe(null);
  expect(await page.evaluate(() => document.body.classList.contains('docsDarkMode'))).toBe(true);
});

test('the next file starts dark before any script of the page runs', async ({ context, open, set }) => {
  await set({ on: true });
  await (await open()).close();
  const page = await context.newPage();
  await page.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { window.atStart = document.documentElement.getAttribute('data-dark-mode-for-sheets'); }); });
  await page.goto(SHEET);
  expect(await page.evaluate(() => window.atStart)).toBe('menus cells');
  expect(await page.evaluate(() => window.painted)).toBe(1); // painted once, in the right colors
});

test('the paint functions still behave like the real ones', async ({ open }) => {
  const page = await open();
  expect(await page.evaluate(() => {
    const context = document.createElement('canvas').getContext('2d');
    const errors = [() => context.fillRect(1), () => context.fillText('a')].map((wrong) => { try { wrong(); return 'no error'; } catch (error) { return error.constructor.name; } });
    context.fillStyle = context.createLinearGradient(0, 0, 10, 0);
    context.fillRect(0, 0, 10, 10); // a gradient is left alone
    context.fillText('without a place', NaN, NaN);
    return { errors, name: context.fillRect.name, traces: Object.keys(window).filter((key) => /dark/i.test(key)) };
  })).toEqual({ errors: ['TypeError', 'TypeError'], name: 'fillRect', traces: [] });
});

test('painting stays fast', async ({ open }) => {
  const page = await open();
  const time = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2560; canvas.height = 1300;
    document.body.append(canvas);
    const context = canvas.getContext('2d');
    const run = () => { const start = performance.now(); for (let i = 0; i < 6000; i += 1) { context.fillStyle = i % 3 ? '#ffd966' : '#ffffff'; context.fillRect((i % 40) * 60, (i % 60) * 20, 60, 20); context.fillStyle = '#000000'; context.fillText('123', (i % 40) * 60 + 4, (i % 60) * 20 + 15); } return performance.now() - start; };
    run();
    return Math.min(run(), run(), run());
  });
  // 12,000 commands are about ten full pages of a big sheet
  expect(time).toBeLessThan(120);
});

test('nothing is asked from the internet', async ({ context, open, set }) => {
  await open();
  await set({ on: false });
  await open();
  expect(context.asked).toEqual([]);
});
