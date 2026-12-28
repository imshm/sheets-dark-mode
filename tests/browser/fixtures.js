// Every test gets its own Chromium with the real extension in it. Google Chrome ignores --load-extension, Playwright's Chromium and Microsoft Edge do not.
import path from 'node:path';
import { test as base, chromium, expect } from '@playwright/test';
import { HEIGHT, WIDTH, plain, sheet } from './google.js';

export { expect };
/** `EXTENSION_DIR=dist/unpacked pnpm test:browser` tests what is really in the zip. */
export const extensionDir = path.resolve(process.env.EXTENSION_DIR ?? path.join(import.meta.dirname, '../../extension'));
/** `BROWSER_PATH=<the program>` runs the tests in Microsoft Edge instead. */
const other = process.env.BROWSER_PATH;
export const SHEET = 'https://docs.google.com/spreadsheets/d/test-sheet/edit';

/** Answers for docs.google.com, so nothing goes to the internet. Keeps what else was asked for. */
export async function pretendToBeGoogle(context) {
  const asked = [];
  await context.route(/.*/, (route) => {
    const address = new URL(route.request().url());
    if (address.protocol === 'chrome-extension:') return route.continue();
    if (address.host !== 'docs.google.com') { asked.push(address.href); return route.abort(); }
    if (address.pathname.includes('/deleted-file/')) return route.fulfill({ status: 404, contentType: 'text/html', body: '<!doctype html><html><body><p>Sorry, this file does not exist.</p></body></html>' });
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: /\/(spreadsheets|document|presentation)\/d\/[^/]+\/(?:edit|comment)?$|\/already-open$/.test(address.pathname) ? sheet : plain });
  });
  return asked;
}

export const test = base.extend({
  context: async ({ colorScheme }, use) => {
    const context = await chromium.launchPersistentContext('', {
      ...(other ? { executablePath: other, headless: false } : { channel: 'chromium' }), viewport: { width: 700, height: 500 }, colorScheme,
      args: [...(other ? ['--headless=new', '--no-first-run'] : []), `--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
    });
    context.asked = await pretendToBeGoogle(context);
    await use(context);
    await context.close();
  },

  worker: async ({ context }, use) => {
    await use(context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker')));
  },

  /** Changes settings like the popup does. */
  set: async ({ worker }, use) => {
    await use((values) => worker.evaluate((all) => chrome.storage.local.set(all), values));
  },

  /** Opens a page and says which errors happened in it. */
  open: async ({ context, worker }, use) => {
    await use(async (address = SHEET) => {
      expect(worker).toBeTruthy();
      const page = await context.newPage();
      page.errors = [];
      page.on('pageerror', (error) => page.errors.push(error.message));
      await page.goto(address);
      return page;
    });
  },
});

/** Opens the popup as a page. The tab with the file stays the active one for the popup, like in real life. */
export async function openPopup(context, worker, file = null) {
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 320, height: 600 });
  if (file) {
    // A popup is not a tab. Here it is one, so it has to be told which tab stands behind it.
    let id;
    await expect.poll(async () => { id = await worker.evaluate(async (address) => (await chrome.tabs.query({})).find(({ url }) => url === address)?.id, file.url()); return id; }).toBeTruthy();
    await popup.addInitScript((tab) => { const { query } = chrome.tabs; chrome.tabs.query = async () => (await query.call(chrome.tabs, {})).filter((one) => one.id === tab); }, id);
  }
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
  return popup;
}

export const mark = (page) => page.evaluate(() => document.documentElement.getAttribute('data-dark-mode-for-sheets'));

/** The color of one pixel of a canvas as #rrggbb. */
export const pixel = (page, x, y, id = 'grid') => page.evaluate(([left, top, name]) => {
  const [r, g, b] = document.getElementById(name).getContext('2d').getImageData(left, top, 1, 1).data;
  return `#${[r, g, b].map((one) => one.toString(16).padStart(2, '0')).join('')}`;
}, [x, y, id]);
/** The cell and its text, as they are painted. */
export const cellOf = async (page, { at: [x, y] }) => ({ cell: await pixel(page, x * WIDTH + 100, y * HEIGHT + 5), text: await pixel(page, x * WIDTH + 25, y * HEIGHT + 25) });

/** The color that a person sees at this place of the page, with every filter. */
export async function seen(page, x, y) {
  const picture = (await page.screenshot({ clip: { x, y, width: 1, height: 1 } })).toString('base64');
  return page.evaluate(async (data) => {
    const context = new OffscreenCanvas(1, 1).getContext('2d');
    context.drawImage(await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), 0, 0);
    return `#${[...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((one) => one.toString(16).padStart(2, '0')).join('')}`;
  }, picture);
}
