// Rules of Google that have a color written directly in them.
import '../../extension/lib/colors.js';
import { expect, seen, test } from './fixtures.js';

const { contrast, look } = globalThis.darkSheetColors;
const styleOf = (page, selector) => page.evaluate((one) => { const { color, backgroundColor, borderTopColor } = getComputedStyle(document.querySelector(one)); return { color, backgroundColor, borderTopColor }; }, selector);
const light = (color) => look(color.replace(/^rgba?\((\d+), (\d+), (\d+).*/, 'rgb($1, $2, $3)')).l;

test('a light window gets dark and its texts light', async ({ open }) => {
  const page = await open();
  const open1 = await styleOf(page, '.old-window');
  expect(light(open1.backgroundColor)).toBeLessThan(0.3);
  expect(light(open1.color)).toBeGreaterThan(0.75);
  expect(open1.color).toContain('0.54'); // as quiet as before
  expect(light(open1.borderTopColor)).toBeLessThan(0.5);
  expect(light((await styleOf(page, '.old-window .title')).color)).toBeGreaterThan(0.75);
  expect(light((await styleOf(page, '.old-window .name')).color)).toBeGreaterThan(0.75);
});

test('a strong button stays as it is, a shadow under the mouse becomes a shine', async ({ open }) => {
  const page = await open();
  expect(await styleOf(page, '.button')).toMatchObject({ backgroundColor: 'rgb(26, 115, 232)', color: 'rgb(255, 255, 255)' });
  expect((await styleOf(page, '.hover')).backgroundColor).toBe('rgba(255, 255, 255, 0.08)');
});

test('the order of the rules stays the same: what was stronger before is stronger now', async ({ open }) => {
  const page = await open();
  const { a, b } = look((await styleOf(page, '.title.stronger')).color);
  expect(a).toBeGreaterThan(0.05); // still red, although ".title" comes later
  expect(b).toBeGreaterThan(0);
});

test('the box for editing a cell and the color palettes are not touched, and paper stays paper', async ({ open }) => {
  const page = await open();
  expect(await styleOf(page, '#waffle-rich-text-editor')).toMatchObject({ color: 'rgb(0, 0, 0)', backgroundColor: 'rgb(255, 255, 255)' });
  expect((await styleOf(page, '.colorswatch')).backgroundColor).toBe('rgb(255, 242, 204)');
  await page.emulateMedia({ media: 'print' });
  expect((await styleOf(page, '.old-window')).backgroundColor).toBe('rgb(254, 254, 254)');
});

test('switched off, all of it has the old colors, and a page that was never dark is not changed at all', async ({ open, set }) => {
  const page = await open();
  await set({ on: false });
  await expect.poll(async () => (await styleOf(page, '.old-window')).backgroundColor).toBe('rgb(255, 255, 255)');
  const other = await open();
  const count = () => other.evaluate(() => document.styleSheets[0].cssRules.length);
  const before = await count();
  await set({ on: true });
  await expect.poll(count).toBeGreaterThan(before);
});

test('a style that comes later gets dark as well', async ({ open }) => {
  const page = await open();
  await page.evaluate(() => { const late = document.createElement('style'); late.textContent = '.late { background: #ffffff; }'; document.head.append(late); document.body.insertAdjacentHTML('beforeend', '<p class="late">Late</p>'); });
  await expect.poll(async () => light((await styleOf(page, '.late')).backgroundColor)).toBeLessThan(0.3);
});

test('a formula can be read in the bar above the cells', async ({ open }) => {
  const page = await open();
  for (const part of ['#formula', '#formula-number']) expect(light((await styleOf(page, part)).color), part).toBeGreaterThan(0.65);
  const { b } = look((await styleOf(page, '#formula-number')).color.replace(/^rgba?\((\d+), (\d+), (\d+).*/, 'rgb($1, $2, $3)'));
  expect(b, 'a number is still blue').toBeLessThan(-0.05);
});

test('the edge of an input field can be seen, also in a window that is a little lighter', async ({ open }) => {
  const page = await open();
  expect(light((await styleOf(page, '.old-window .jfk-textinput')).borderTopColor)).toBeGreaterThan(0.45);
});

test('a black or grey picture in a style rule gets light, one with several colors and a color sample stay', async ({ open, set }) => {
  const page = await open();
  const icons = async () => ({ black: await seen(page, 5, 430), grey: await seen(page, 45, 430), blue: await seen(page, 85, 430), white: await seen(page, 95, 430), sample: await seen(page, 125, 430) });
  const dark = await icons();
  expect(look(dark.black).l).toBeGreaterThan(0.8);
  expect(look(dark.grey).l).toBeGreaterThan(0.65);
  expect(dark).toMatchObject({ blue: '#1a73e8', white: '#ffffff', sample: '#000000' });
  await set({ on: false });
  await expect.poll(icons).toEqual({ black: '#000000', grey: '#5f6368', blue: '#1a73e8', white: '#ffffff', sample: '#000000' });
});

test('a color that stands as a reserve in a variable gets dark, a variable with a value counts as before', async ({ open, set }) => {
  const page = await open();
  const people = await styleOf(page, '.people');
  expect(light(people.backgroundColor)).toBeLessThan(0.3);
  expect(light(people.color)).toBeGreaterThan(0.65);
  expect(light(people.borderTopColor)).toBeLessThan(0.5);
  expect(await styleOf(page, '.people .chosen')).toMatchObject({ backgroundColor: 'rgb(26, 115, 232)', color: 'rgb(255, 255, 255)' });
  expect((await styleOf(page, '.people .given')).color).toBe('rgb(204, 0, 0)');
  await set({ on: false });
  await expect.poll(() => styleOf(page, '.people')).toEqual({ color: 'rgb(95, 99, 104)', backgroundColor: 'rgb(255, 255, 255)', borderTopColor: 'rgb(218, 220, 224)' });
});

test('the main button of a window stays light with dark text, also under the mouse and when it is chosen', async ({ open }) => {
  const page = await open();
  const states = await Promise.all(['.main-button', '.main-button.under-the-mouse', '.main-button.chosen'].map((one) => styleOf(page, one)));
  for (const { color, backgroundColor } of states) expect(contrast(color, backgroundColor), `${color} on ${backgroundColor}`).toBeGreaterThan(7);
  const lights = states.map(({ backgroundColor }) => light(backgroundColor));
  expect(lights[1] - lights[0]).toBeGreaterThan(0.03);
  expect(lights[2] - lights[1]).toBeGreaterThan(0.03);
  // In the spelling window, the rule for the mouse says nothing about the text.
  const change = await styleOf(page, '#docs-spellcheckslidingdialog-button-change');
  expect(contrast(change.color, change.backgroundColor)).toBeGreaterThan(7);
});

test('grey icons out of Google\'s picture file come out of the light one, which lies beside it', async ({ open }) => {
  const page = await open();
  const pictures = () => page.evaluate(() => {
    const style = document.createElement('style');
    const file = (name) => `url("https://ssl.gstatic.com/docs/common/material_common_sprite1078${name}.svg")`;
    style.textContent = `.arrow-icon { background-image: ${file('_gm3_grey_medium')}; } .tab-icon::before { content: ${file('_grey_dark')}; } .green-icon { background-image: ${file('_green')}; } .goog-toolbar-button-checked .arrow-icon { background-image: ${file('_grey_dark')}; } .goog-dimension-picker-unhighlighted { background: url("https://ssl.gstatic.com/docs/documents/images/dimension-unhighlighted.png"); }`;
    document.head.append(style);
    return new Promise((done) => { setTimeout(() => {
      const rules = [...style.sheet.cssRules].filter((rule) => rule.conditionText).map((rule) => rule.cssRules[0]);
      done(rules.map((rule) => `${rule.selectorText.replace(/:where\([^)]*\)+/g, '').replace(/ \*\)+/g, '').trim()} { ${rule.style.cssText} }`));
      style.remove();
    }, 300); });
  });
  const copies = (await pictures()).join('\n');
  expect(copies).toMatch(/arrow-icon.*sprite1078_dark_osv\.svg/);
  expect(copies).toMatch(/tab-icon.*sprite1078_dark_osv\.svg/);
  expect(copies).not.toContain('green');
  expect(copies).not.toContain('checked'); // a chosen button is light blue, there the dark icon is right
  expect(copies).toMatch(/dimension-picker.*filter: invert/);
});

test('only the first simple table is left alone, not everything with ritz in its name', async ({ open }) => {
  const page = await open();
  expect(light((await styleOf(page, '.ritzImportFileDialog')).color)).toBeGreaterThan(0.7);
});

test('a light gradient gets dark, a strong one and the parts of a color picker stay', async ({ open }) => {
  const page = await open();
  const colorsOf = async (selector) => (await page.evaluate((one) => getComputedStyle(document.querySelector(one)).backgroundImage, selector)).match(/rgba?\([^)]+\)/g);
  for (const one of ['.help-me-write', '.org-chart']) {
    const colors = await colorsOf(one);
    expect(colors).toHaveLength(2);
    for (const color of colors) expect(light(color), `${one}: ${color}`).toBeLessThan(0.5);
  }
  expect(await colorsOf('.shining')).toEqual(['rgb(33, 123, 254)', 'rgb(172, 135, 235)']);
  expect((await colorsOf('.color-picker-saturation'))[0]).toBe('rgb(255, 255, 255)');
});
