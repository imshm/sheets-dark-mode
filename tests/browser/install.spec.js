import { readFileSync } from 'node:fs';
import path from 'node:path';
import '../../extension/lib/colors.js';
import { SHEET, cellOf, expect, extensionDir, mark, test } from './fixtures.js';
import { CELLS } from './google.js';

const manifest = readFileSync(path.join(extensionDir, 'manifest.json'), 'utf8');

test('Chrome asks for docs.google.com and nothing else', async ({ worker }) => {
  expect(await worker.evaluate((json) => chrome.management.getPermissionWarningsByManifest(json), manifest)).toEqual(['Read and change your data on docs.google.com']);
});

test('a file that was already open gets dark right after installing, without loading it again', async ({ context, worker }) => {
  const page = await context.newPage();
  // Chrome does not run the scripts at this address. Then the address changes, so it looks like a sheet that was open before the extension came.
  await page.goto('https://docs.google.com/forms/already-open');
  await page.evaluate((address) => history.pushState({}, '', address), SHEET);
  expect(await mark(page)).toBe(null);
  await worker.evaluate(() => startInOpenTabs());
  await expect.poll(() => mark(page)).toBe('menus cells');
  await expect.poll(async () => (await cellOf(page, CELLS[0])).cell).toBe(globalThis.darkSheetColors.ground('#ffffff'));
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('docs-chrome')).backgroundColor)).toBe('rgb(27, 27, 27)');
  expect(await page.evaluate(() => document.getElementById('chart').style.filter)).toContain('invert');

  // An update of the extension starts everything a second time. That must not change the colors twice.
  await worker.evaluate(() => startInOpenTabs());
  await page.waitForTimeout(700);
  expect((await cellOf(page, CELLS[0])).cell).toBe(globalThis.darkSheetColors.ground('#ffffff'));
});

test('the shortcut switches off and on', async ({ open, worker }) => {
  const page = await open();
  const press = () => worker.evaluate(() => chrome.commands.onCommand.dispatch('toggle'));
  await press();
  await expect.poll(() => mark(page)).toBe(null);
  await press();
  await expect.poll(() => mark(page)).toBe('menus cells');
});
