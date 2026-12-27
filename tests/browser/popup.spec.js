import { SHEET, expect, mark, openPopup, test } from './fixtures.js';

const saved = (worker) => worker.evaluate(() => chrome.storage.local.get());

test('the switch changes the file behind the popup, and stays after closing', async ({ context, open, worker }) => {
  const file = await open();
  const popup = await openPopup(context, worker, file);
  await expect(popup.getByRole('switch')).toBeChecked();
  await popup.getByRole('switch').click();
  await expect.poll(() => mark(file)).toBe(null);
  await popup.close();
  await expect((await openPopup(context, worker, file)).getByRole('switch')).not.toBeChecked();
});

test('every choice is saved and shown', async ({ context, worker }) => {
  const popup = await openPopup(context, worker);
  await popup.getByRole('radio', { name: 'White, only menus dark' }).check();
  await popup.getByRole('radio', { name: 'Like my computer' }).check();
  await popup.getByRole('checkbox', { name: 'Slides' }).uncheck();
  await expect.poll(() => saved(worker)).toEqual({ cells: false, when: 'computer', presentation: false });
  await popup.reload();
  await expect(popup.getByRole('radio', { name: 'White, only menus dark' })).toBeChecked();
  await expect(popup.getByRole('radio', { name: 'Like my computer' })).toBeChecked();
  await expect(popup.getByRole('checkbox', { name: 'Slides' })).not.toBeChecked();
  await expect(popup.getByRole('checkbox', { name: 'Docs' })).toBeChecked();
});

test('the settings are shown at once, also when the file behind the popup is busy and does not answer', async ({ context, open, set, worker }) => {
  await set({ presentation: false });
  const file = await open();
  await context.addInitScript(() => { if (globalThis.chrome?.tabs) chrome.tabs.sendMessage = () => new Promise(() => {}); });
  const popup = await openPopup(context, worker, file);
  await expect(popup.getByRole('switch')).toBeChecked({ timeout: 700 });
  await expect(popup.getByRole('checkbox', { name: 'Docs' })).toBeChecked({ timeout: 100 });
  await expect(popup.getByRole('checkbox', { name: 'Slides' })).not.toBeChecked();
  await popup.getByRole('switch').click();
  await expect.poll(() => mark(file)).toBe(null);
});

test('a busy file: what the address alone says is right from the start', async ({ context, open, set, worker }) => {
  await set({ document: false });
  const file = await open('https://docs.google.com/document/d/abc/edit');
  await context.addInitScript(() => { if (globalThis.chrome?.tabs) chrome.tabs.sendMessage = () => new Promise(() => {}); });
  const popup = await openPopup(context, worker, file);
  await expect(popup.getByRole('status')).toContainText('switched off for this program', { timeout: 700 });
  expect(await popup.evaluate(() => document.body.className)).not.toContain('dark');
});

test('a screen reader hears which language the texts really have', async ({ context, worker }) => {
  const popup = await openPopup(context, worker);
  await expect(popup.getByRole('switch')).toBeVisible();
  expect(await popup.evaluate(() => [document.documentElement.lang, chrome.i18n.getMessage('language')])).toEqual(['en', 'en']);
});

test('a problem can be reported on the website, in the language of the popup', async ({ context, worker }) => {
  const link = (popup) => popup.getByRole('link', { name: 'Report a problem' });
  await expect(link(await openPopup(context, worker))).toHaveAttribute('href', 'https://darkmode.imshyam.in/support');
  await context.addInitScript(() => { if (globalThis.chrome?.i18n) { const { getMessage } = chrome.i18n; chrome.i18n.getMessage = (name, ...more) => (name === 'language' ? 'pt-BR' : getMessage.call(chrome.i18n, name, ...more)); } });
  // the website has one Portuguese, at /pt
  expect(await link(await openPopup(context, worker)).evaluate((one) => one.href)).toBe('https://darkmode.imshyam.in/pt/support');
});

test('nobody can click before the settings are there', async ({ context, worker }) => {
  await context.addInitScript(() => { if (globalThis.chrome?.storage) { const { local } = chrome.storage; const get = local.get.bind(local); local.get = async (...given) => { await new Promise((done) => { setTimeout(done, 400); }); return get(...given); }; } });
  const popup = await openPopup(context, worker);
  await expect(popup.getByRole('switch')).toBeHidden({ timeout: 100 });
  await expect(popup.getByRole('switch')).toBeChecked();
});

test('a broken value in the storage cannot break anything', async ({ context, open, set, worker }) => {
  await set({ on: 'yes', cells: 7, when: null, spreadsheets: {} });
  expect(await mark(await open())).toBe('menus cells');
  await expect((await openPopup(context, worker)).getByRole('switch')).toBeChecked();
});

test('it says when a file has no connection, also when it is switched off', async ({ context, worker }) => {
  // Right after installing, the extension connects the files that are open. This one has to come later.
  await worker.evaluate(() => new Promise((done) => { setTimeout(done, 800); }));
  const file = await context.newPage();
  await file.goto('https://docs.google.com/forms/already-open');
  await file.evaluate((address) => history.pushState({}, '', address), SHEET);
  const popup = await openPopup(context, worker, file);
  await expect(popup.getByRole('status')).toHaveText(/Load it again once/);
  await popup.getByRole('switch').click();
  await expect(popup.getByRole('switch')).not.toBeChecked();
  await expect(popup.getByRole('status')).toHaveText(/Load it again once/);
});

test('no hint while everything is fine, and one when this program is switched off', async ({ context, open, worker }) => {
  const popup = await openPopup(context, worker, await open());
  await expect(popup.locator('#on')).toBeChecked();
  await expect(popup.locator('#hint')).toBeHidden();
  await popup.getByRole('checkbox', { name: 'Sheets' }).uncheck();
  await expect(popup.getByRole('status')).toHaveText(/switched off for this program/);
});

test('it can be used with the keyboard alone', async ({ context, worker }) => {
  const popup = await openPopup(context, worker);
  await expect(popup.getByRole('switch')).toBeChecked();
  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('switch')).toBeFocused();
  await popup.keyboard.press('Space');
  await expect.poll(async () => (await saved(worker)).on).toBe(false);
  await popup.keyboard.press('Tab');
  await popup.keyboard.press('ArrowRight');
  await expect.poll(async () => (await saved(worker)).cells).toBe(false);
});
