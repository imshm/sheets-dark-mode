// Makes the pictures for the Chrome Web Store from real files with the real extension.
//   SHEET=<address> DOC=<address> pnpm pictures      with our own example files, for the store
//   pnpm pictures                                    with Google's public example files, only to see the layout
// Writes store/*.png. The addresses of our own files stay out of this public repository, they are in CLAUDE.local.md.
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { FILES } from './google.mjs';
import { svg } from './icons.mjs';

const extension = path.join(import.meta.dirname, '../extension');
const out = (name) => path.join(import.meta.dirname, '../store', name);
const pathOf = (address, usual) => (address ? new URL(address).pathname.replace(/^\/|\/edit.*$/g, '') : usual);
const SHEET = pathOf(process.env.SHEET, FILES.links);
const DOC = pathOf(process.env.DOC, FILES.letter);
if (!process.env.SHEET || !process.env.DOC) console.log('ONLY A DRAFT: this shows files of Google. For the store give SHEET and DOC.');

const context = await chromium.launchPersistentContext('', { channel: 'chromium', deviceScaleFactor: 2, viewport: { width: 1180, height: 640 }, args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] });
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
const set = (settings) => worker.evaluate(async (values) => { await chrome.storage.local.clear(); await chrome.storage.local.set(values); }, settings);
const image = (buffer) => `data:image/png;base64,${buffer.toString('base64')}`;

/** The same file in different settings. */
async function photos(file, all) {
  const page = await context.newPage();
  await page.goto(`https://docs.google.com/${file}/edit`, { waitUntil: 'domcontentloaded', timeout: 40_000 });
  await page.waitForTimeout(7000);
  const shots = {};
  for (const [name, settings] of Object.entries(all)) {
    await set(settings);
    await page.waitForTimeout(1600);
    shots[name] = image(await page.screenshot());
  }
  await page.close();
  return shots;
}
const sheet = await photos(SHEET, { light: { on: false }, dark: {}, menus: { cells: false } });
const doc = await photos(DOC, { light: { on: false }, dark: {} });
await set({});
const popupPage = await context.newPage();
await popupPage.setViewportSize({ width: 320, height: 300 });
await popupPage.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
await popupPage.waitForTimeout(400);
const popup = image(await popupPage.screenshot({ fullPage: true }));

const icon = `data:image/svg+xml;base64,${Buffer.from(svg()).toString('base64')}`;
const STYLE = `
  * { box-sizing: border-box; margin: 0; }
  body { position: relative; width: 100vw; height: 100vh; overflow: hidden; background: radial-gradient(120% 90% at 78% 0%, #2c3566 0%, #1b2040 46%, #12152b 100%); color: #f4f1e8; font: 500 26px/1.4 system-ui, sans-serif; }
  h1 { font-size: 56px; line-height: 1.08; font-weight: 750; letter-spacing: -0.02em; }
  h1 em { font-style: normal; color: #f4b731; }
  .top { display: flex; align-items: center; gap: 22px; padding: 38px 50px 0; }
  .top img { width: 72px; height: 72px; image-rendering: pixelated; }
  .shot { position: absolute; left: 50px; right: 50px; top: 150px; aspect-ratio: 1180 / 640; border-radius: 14px; overflow: hidden; box-shadow: 0 24px 70px #0009, 0 0 0 1px #ffffff26; }
  .shot > img { position: absolute; inset: 0; width: 100%; height: 100%; }
  .shot > img + img { clip-path: polygon(56% 0, 100% 0, 100% 100%, 44% 100%); }
  .shot::after { content: ""; position: absolute; inset: 0; background: #f4b731; clip-path: polygon(calc(56% - 2px) 0, calc(56% + 2px) 0, calc(44% + 2px) 100%, calc(44% - 2px) 100%); }
  .small { border-radius: 10px; box-shadow: 0 14px 40px #0008, 0 0 0 1px #ffffff26; display: block; }
  ul { display: grid; gap: 22px; padding: 0; list-style: none; font-size: 29px; }
  li { position: relative; padding-left: 48px; }
  li::before { content: ""; position: absolute; left: 0; top: 7px; width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 9px -4px 0 0 #f4b731; }
`;
async function picture(name, width, height, html) {
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  // The store wants exactly this many pixels, so one pixel of the page has to be one pixel of the picture.
  await session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await page.setContent(`<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${STYLE}</style></head><body>${html}</body></html>`);
  await page.evaluate(() => Promise.all([...document.images].map((one) => one.decode())));
  const { data } = await session.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out(name), Buffer.from(data, 'base64'));
  await page.close();
}
const split = (title, { light, dark }) => `<div class="top"><img src="${icon}" alt=""><h1>${title}</h1></div><div class="shot"><img src="${light}" alt=""><img src="${dark}" alt=""></div>`;

await picture('screenshot-1.png', 1280, 800, split('Dark cells. <em>Your colors stay.</em>', sheet));
await picture('screenshot-2.png', 1280, 800, split('Dark pages, <em>easy to read</em>', doc));
await picture('screenshot-3.png', 1280, 800, `
  <div class="top"><img src="${icon}" alt=""><h1>You choose <em>what gets dark</em></h1></div>
  <img class="small" src="${popup}" width="340" alt="" style="position:absolute;left:62px;top:158px">
  <img class="small" src="${sheet.dark}" width="520" alt="" style="position:absolute;right:60px;top:158px"><p style="position:absolute;right:60px;width:520px;top:452px;font-size:22px">Everything dark</p>
  <img class="small" src="${sheet.menus}" width="520" alt="" style="position:absolute;right:210px;top:498px"><p style="position:absolute;right:20px;width:170px;top:590px;font-size:22px">White cells, dark menus</p>`);
await picture('screenshot-4.png', 1280, 800, `
  <div class="top"><img src="${icon}" alt=""><h1>Your files <em>stay the same</em></h1></div>
  <ul style="position:absolute;left:72px;top:230px;width:560px"><li>Only what you see changes</li><li>Printed pages stay white</li><li>Pictures keep their colors</li><li>No account, no tracking</li><li>Nothing from your files is sent</li></ul>
  <img class="small" src="${sheet.dark}" width="980" alt="" style="position:absolute;left:660px;top:190px">`);
await picture('promo-440x280.png', 440, 280, `<div style="display:grid;place-items:center;height:100%;align-content:center;gap:16px;text-align:center"><img src="${icon}" width="112" height="112" alt="" style="image-rendering:pixelated"><p style="font-size:30px;font-weight:750;line-height:1.15">Dark cells.<br><span style="color:#f4b731">Your colors stay.</span></p></div>`);
await context.close();
