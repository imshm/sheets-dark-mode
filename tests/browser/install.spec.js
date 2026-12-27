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

test('after an update, a file that stayed open can still be switched off and on completely', async ({ context, open, worker }) => {
  const page = await open();
  expect(await mark(page)).toBe('menus cells');
  // Loading the extension again on Chrome's own page does the same as an update: the old scripts lose their connection.
  const id = new URL(worker.url()).host;
  const manager = await context.newPage();
  await manager.goto('chrome://extensions');
  await manager.evaluate(async (one) => { await chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }); await chrome.developerPrivate.reload(one, { failQuietly: true }); }, id);
  await expect.poll(() => manager.goto(`chrome-extension://${id}/popup.html`).then(() => true, () => false)).toBe(true); // from here the new extension can be asked
  const next = manager;
  await expect.poll(() => next.evaluate(async (address) => { const tab = (await chrome.tabs.query({})).find(({ url }) => url === address); return chrome.tabs.sendMessage(tab.id, 'which program').catch(() => null); }, SHEET)).toBe('spreadsheets');
  const state = async () => ({ mark: await mark(page), googlesClass: await page.evaluate(() => document.body.classList.contains('docsDarkMode')), cell: (await cellOf(page, CELLS[0])).cell });
  // Somebody copies a text out of a window. The old script still hears that, but it cannot make the page dark again. So it has to do nothing.
  const dark = { mark: 'menus cells', googlesClass: true, cell: globalThis.darkSheetColors.ground('#ffffff') };
  await page.evaluate(() => { getSelection().selectAllChildren(document.querySelector('.panel')); document.querySelector('.panel').dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true })); });
  await page.waitForTimeout(400);
  expect(await state()).toEqual(dark);
  await next.evaluate(() => chrome.storage.local.set({ on: false }));
  await expect.poll(state).toEqual({ mark: null, googlesClass: false, cell: '#ffffff' });
  await page.waitForTimeout(500);
  expect(await state()).toEqual({ mark: null, googlesClass: false, cell: '#ffffff' });
  await next.evaluate(() => chrome.storage.local.set({ on: true }));
  await expect.poll(state).toEqual(dark);
  expect(page.errors).toEqual([]);
});

test('the shortcut switches off and on', async ({ open, worker }) => {
  const page = await open();
  const press = () => worker.evaluate(() => chrome.commands.onCommand.dispatch('toggle'));
  await press();
  await expect.poll(() => mark(page)).toBe(null);
  await press();
  await expect.poll(() => mark(page)).toBe('menus cells');
});
