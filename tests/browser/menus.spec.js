// Rules of Google that have a color written directly in them.
import '../../extension/lib/colors.js';
import { expect, test } from './fixtures.js';

const { look } = globalThis.darkSheetColors;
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
