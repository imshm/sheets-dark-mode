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

/** A chart with everything that Google's charts use, and a bit more. The same commands on a canvas that is not on the page are never changed, so that is the original. */
const CHART = `(context) => {
  context.clearRect(0, 0, 300, 200);
  context.fillStyle = '#ffffff'; context.fillRect(0, 0, 300, 200);
  context.save();
  const area = new Path2D(); area.rect(20, 20, 260, 140); context.clip(area);
  context.strokeStyle = '#cccccc'; for (let y = 40.5; y < 160; y += 30) { const line = new Path2D(); line.moveTo(0, y); line.lineTo(300, y); context.stroke(line); }
  context.fillStyle = '#4285f4'; context.fillRect(30, 60, 30, 140);
  context.fillStyle = '#fbbc04'; const bar = new Path2D(); bar.rect(70, 90, 30, 110); context.fill(bar);
  context.globalAlpha = 0.5; context.fillStyle = '#34a853'; context.fillRect(110, 30, 30, 170); context.globalAlpha = 1;
  context.restore();
  context.fillStyle = '#ea4335'; context.beginPath(); context.moveTo(220, 90); context.arc(220, 90, 40, 0, 2); context.closePath(); context.fill();
  context.lineWidth = 3; context.strokeStyle = '#1c4587'; context.stroke();
  context.setLineDash([6, 4]); context.strokeStyle = '#ff6d01'; const dashed = new Path2D(); dashed.moveTo(20, 170); dashed.lineTo(150, 120); dashed.lineTo(280, 150); context.stroke(dashed); context.setLineDash([]);
  const blend = context.createLinearGradient(240, 0, 290, 0); blend.addColorStop(0, '#ff0000'); blend.addColorStop(1, '#0000ff'); context.fillStyle = blend; context.fillRect(240, 5, 50, 10);
  context.font = '12px Arial'; context.fillStyle = '#000000'; context.textAlign = 'center'; context.fillText('Planned', 45, 175);
  context.save(); context.translate(12, 100); context.rotate(-Math.PI / 2); context.fillStyle = '#757575'; context.fillText('Hours', 0, 0); context.restore();
  context.fillStyle = '#ffffff'; context.fillText('12', 45, 80);
}`;
/** Paints this on a chart of the page and gives back three functions: the picture now, the original, and the filter. */
async function chartOn(page, painting = CHART) {
  await page.evaluate((code) => {
    document.body.insertAdjacentHTML('beforeend', '<div class="waffle-objwrap-gvizchart"><canvas id="big-chart" width="300" height="200"></canvas></div>');
    new Function('context', `(${code})(context)`)(document.getElementById('big-chart').getContext('2d'));
  }, painting);
  return {
    now: () => page.evaluate(() => document.getElementById('big-chart').toDataURL()),
    original: () => page.evaluate((code) => { const canvas = document.createElement('canvas'); canvas.width = 300; canvas.height = 200; new Function('context', `(${code})(context)`)(canvas.getContext('2d')); return canvas.toDataURL(); }, painting),
    filter: () => page.evaluate(() => document.getElementById('big-chart').style.filter),
  };
}

test('a chart keeps its strong colors', async ({ open }) => {
  const page = await open();
  expect(await pixel(page, 20, 30, 'chart')).toBe('#4285f4');
  expect(await pixel(page, 80, 30, 'chart')).toBe(ground('#ffffff'));
});

test('switched off, a chart is exactly the original again, and switched on exactly the dark one', async ({ open, set }) => {
  const page = await open();
  const chart = await chartOn(page);
  const dark = await chart.now();
  const original = await chart.original();
  expect(dark).not.toBe(original);
  for (let round = 0; round < 2; round += 1) {
    await set({ on: false });
    await expect.poll(chart.now).toBe(original);
    await set({ on: true });
    await expect.poll(chart.now).toBe(dark);
    expect(await chart.filter()).toBe('');
  }
  expect(page.errors).toEqual([]);
});

test('a chart that was painted while everything was light gets the same dark colors as any other', async ({ open, set }) => {
  const page = await open();
  const dark = await (await chartOn(page)).now();
  await set({ on: false });
  const other = await open();
  await expect.poll(() => mark(other)).toBe(null);
  const chart = await chartOn(other);
  expect(await chart.now()).toBe(await chart.original());
  await set({ on: true });
  await expect.poll(chart.now).toBe(dark);
});

test('painting a chart again does not change what Google has set on its canvas', async ({ open, set }) => {
  const page = await open();
  await chartOn(page);
  const state = () => page.evaluate(() => { const context = document.getElementById('big-chart').getContext('2d'); const { a, e } = context.getTransform(); return [context.fillStyle, context.strokeStyle, context.font, context.textAlign, context.lineWidth, context.globalAlpha, context.getLineDash().length, a, e]; });
  await page.evaluate(() => { const context = document.getElementById('big-chart').getContext('2d'); context.fillStyle = '#123456'; context.font = '20px Arial'; context.translate(5, 0); });
  const before = await state();
  await set({ on: false });
  await expect.poll(() => mark(page)).toBe(null);
  expect(await state()).toEqual(before);
});

for (const [name, painting] of [
  ['a picture from another canvas, it could look different later', `(context) => { context.clearRect(0, 0, 300, 200); context.fillStyle = '#ffffff'; context.fillRect(0, 0, 300, 200); const other = document.createElement('canvas'); other.width = other.height = 20; context.drawImage(other, 0, 0); }`],
  ['more commands than anybody wants to keep', `(context) => { context.clearRect(0, 0, 300, 200); context.fillStyle = '#ffffff'; context.fillRect(0, 0, 300, 200); context.fillStyle = '#4285f4'; for (let i = 0; i < 6000; i += 1) context.fillRect(i % 300, 50, 1, 20); }`],
]) {
  test(`a chart with ${name}: a filter turns it around`, async ({ open, set }) => {
    const page = await open();
    const chart = await chartOn(page, painting);
    expect(await chart.filter()).toBe('');
    await set({ on: false });
    await expect.poll(chart.filter).toContain('invert');
    await set({ on: true });
    await expect.poll(chart.filter).toBe('');
  });
}

test("on paper out of Chrome's own print menu a chart has its real colors", async ({ open }) => {
  const page = await open();
  const chart = await chartOn(page);
  const dark = await chart.now();
  await page.evaluate(() => { dispatchEvent(new Event('beforeprint')); });
  expect(await chart.now()).toBe(await chart.original());
  expect(await chart.filter()).toBe('');
  await page.evaluate(() => { dispatchEvent(new Event('afterprint')); });
  expect(await chart.now()).toBe(dark);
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

/** Selects the text of an element and drags it with the mouse. Says what the page would give away with it. */
async function dragged(page, selector) {
  await page.evaluate((one) => {
    getSelection().selectAllChildren(document.querySelector(one));
    window.addEventListener('dragstart', (event) => { setTimeout(() => {}, 0); window.given = Object.fromEntries([...event.dataTransfer.types].map((type) => [type, event.dataTransfer.getData(type)])); }, { once: true });
  }, selector);
  const { x, y, width, height } = await page.evaluate((one) => { const range = document.createRange(); range.selectNodeContents(document.querySelector(one)); const box = range.getClientRects()[0]; return { x: box.x, y: box.y, width: box.width, height: box.height }; }, selector);
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.waitForTimeout(500); // on a Mac, a text can be dragged only after a moment
  await page.mouse.move(x + width / 2 + 12, y + height / 2 + 4, { steps: 6 });
  await page.waitForTimeout(100);
  await page.mouse.up();
  return page.evaluate(() => window.given ?? null);
}

test('text dragged out of a window goes without colors', async ({ open }) => {
  const page = await open();
  const given = await dragged(page, '.panel');
  expect(given?.['text/plain']).toContain('Panel');
  expect(given).not.toHaveProperty('text/html');
});

test('text dragged inside of the box for editing a cell keeps its links and all of its looks', async ({ open }) => {
  const page = await open();
  const given = await dragged(page, '#waffle-rich-text-editor');
  expect(given?.['text/html']).toContain('https://example.com');
  expect(given['text/html']).toMatch(/<b/);
});

test('a dragged link and what the page itself gives to a drag stay as they are', async ({ open }) => {
  const page = await open();
  expect(await page.evaluate(() => {
    getSelection().selectAllChildren(document.querySelector('.panel'));
    const drag = (target, types) => { const dataTransfer = new DataTransfer(); for (const type of types) dataTransfer.setData(type, 'x'); target.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer })); return [...dataTransfer.types].sort(); };
    const link = drag(document.getElementById('link-in-a-window'), ['text/html', 'text/uri-list']);
    document.querySelector('.panel').addEventListener('dragstart', (event) => event.dataTransfer.setData('text/html', '<b>from the page</b>'));
    return [link, drag(document.querySelector('.panel').firstChild, ['text/html', 'text/plain'])];
  })).toEqual([['text/html', 'text/uri-list'], ['text/html', 'text/plain']]);
});

test('the pipette for an own color finds the real colors on the screen, afterwards all is dark again', async ({ context, open }) => {
  // No real pipette, it would wait for the mouse of the person at this computer.
  await context.addInitScript(() => { if (window.EyeDropper) EyeDropper.prototype.open = async function open() { if (window.pipette) return window.pipette(); const { data } = document.getElementById('grid').getContext('2d').getImageData(340, 5, 1, 1); window.picked = [...data].slice(0, 3).join(); await new Promise((done) => { setTimeout(done, 200); }); return { sRGBHex: window.picked }; }; });
  const page = await open();
  const yellow = CELLS.find(({ name }) => name === 'yellow');
  await expect.poll(() => cellOf(page, yellow)).toEqual(dark(yellow));
  expect(await page.evaluate(() => new EyeDropper().open())).toEqual({ sRGBHex: '255,217,102' });
  await expect.poll(() => mark(page)).toBe('menus cells');
  await expect.poll(() => cellOf(page, yellow)).toEqual(dark(yellow));
  // Two clicks: Chrome lets only one pipette open and refuses the other. The colors stay real until the first one is closed.
  expect(await page.evaluate(async () => {
    let isOpen = false;
    const answers = [];
    const pipette = async () => { if (isOpen) throw new DOMException('busy', 'InvalidStateError'); isOpen = true; await new Promise((done) => { setTimeout(done, 900); }); isOpen = false; return [...document.getElementById('grid').getContext('2d').getImageData(340, 5, 1, 1).data].slice(0, 3).join(); };
    window.pipette = pipette;
    const open = () => new EyeDropper().open().then((color) => answers.push(color.sRGBHex ?? color), (error) => answers.push(error.name));
    const first = open();
    await new Promise((done) => { setTimeout(done, 150); });
    await Promise.all([first, open()]);
    window.pipette = null;
    return answers.sort();
  })).toEqual(['255,217,102', 'InvalidStateError']);
  await expect.poll(() => mark(page)).toBe('menus cells');
  // Somebody presses Escape: the promise fails, and it is dark again too.
  await page.evaluate(() => { EyeDropper.prototype.open.call({}).catch(() => {}); });
  await expect.poll(() => mark(page)).toBe('menus cells');
});

test('text copied out of something that changes its colors slowly has the real colors at once, and nothing fades afterwards', async ({ open }) => {
  const page = await open();
  await page.addStyleTag({ content: '.panel { transition: color 2s, background-color 2s; }' });
  await page.waitForTimeout(100);
  const colors = () => page.evaluate(() => { const { color, backgroundColor } = getComputedStyle(document.querySelector('.panel')); return `${color} on ${backgroundColor}`; });
  const dark = await colors();
  expect(await page.evaluate(() => {
    getSelection().selectAllChildren(document.querySelector('.panel'));
    document.querySelector('.panel').dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true }));
    const { color, backgroundColor } = getComputedStyle(document.querySelector('.panel'));
    return `${color} on ${backgroundColor}`;
  })).toBe('rgb(31, 31, 31) on rgb(255, 255, 255)');
  await page.waitForTimeout(150);
  expect(await colors()).toBe(dark);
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
