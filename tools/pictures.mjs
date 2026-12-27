// Makes the pictures for the Chrome Web Store from real files with the real extension, in every language: Google's menus, our example, the popup and the headline.
//   SHEET=<address> DOC=<address> pnpm pictures            all languages, about two minutes
//   SHEET=<address> DOC=<address> pnpm pictures de fr      only these
// The files need the tabs that tools/fill.mjs makes. Their addresses stay out of this public repository, they are in CLAUDE.local.md.
// Writes store/screenshots/<language>/1.png to 5.png, store/promo-440x280.png, and the photos without a headline to dist/photos/<language>/ for the website.
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { startIn } from './browser.mjs';
import { LANGUAGES, textsOf } from './example.mjs';
import { svg } from './icons.mjs';

const extension = path.join(import.meta.dirname, '../extension');
const project = path.join(import.meta.dirname, '..');
const tagOf = (language) => (language === 'pt' ? 'pt-BR' : language);
const fileOf = (address) => new URL(address).pathname.replace(/^\/|\/edit.*$/g, '');
if (!process.env.SHEET || !process.env.DOC) throw new Error('SHEET and DOC are missing: the addresses of our own example files.');
const [SHEET, DOC] = [fileOf(process.env.SHEET), fileOf(process.env.DOC)];
const chosen = process.argv.slice(2);

/** Every photo has a browser of its own, so they can be taken at the same time and every file is opened freshly with these settings. */
async function start(settings, language) {
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', locale: tagOf(language), deviceScaleFactor: 2, viewport: { width: 1180, height: 640 }, args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await worker.evaluate((values) => chrome.storage.local.set(values), settings);
  return context;
}

/** Who else is looking at a file does not belong into a picture for the store. The tabs of the other languages are not shown, and our example files have no names. */
const HIDE = `.docs-presence-plus-container, [class*="presence-plus"], .kix-cursor:not(#kix-current-user-cursor), #gb { visibility: hidden !important; }
  .docs-sheet-tab:not(.docs-sheet-active-tab), .chapter-item:not(:has(.chapter-item-label-and-buttons-container-selected)) { display: none !important; }`;
async function take(language, file, { title, tab }, settings, prepare) {
  const context = await start(settings, language);
  const page = await context.newPage();
  await page.goto(`https://docs.google.com/${file}/edit?hl=${tagOf(language)}`, { waitUntil: 'domcontentloaded', timeout: 40_000 });
  const own = page.locator('.docs-sheet-tab-name, .chapter-item-label').filter({ hasText: new RegExp(`^\\s*${tab}\\s*$`) }).first();
  await own.waitFor({ timeout: 20_000 });
  await page.waitForTimeout(2500);
  await own.click();
  if (file === DOC) {
    // Docs lists the headlines beside the page only for the tab that a file opens with. For the others a second click opens the list.
    await page.waitForTimeout(1500);
    const isFolded = await page.evaluate(() => { const list = document.querySelector('.chapter-item:has(.chapter-item-label-and-buttons-container-selected) .navigation-item-list'); return !list || getComputedStyle(list).display === 'none'; });
    if (isFolded) await own.click();
    // A little further down, so that the last line can be read completely.
    await page.mouse.move(760, 460);
    await page.mouse.wheel(0, 58);
  }
  await page.waitForTimeout(4500);
  await page.evaluate((name) => { const field = document.querySelector('.docs-title-input'); field.value = name; field.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.docs-title-input-label-inner').textContent = name; }, title);
  await prepare(page);
  await page.addStyleTag({ content: HIDE }); // after that, because Google measures all tabs when a panel opens
  await page.mouse.move(590, 636);
  await page.waitForTimeout(700);
  // Google sometimes scrolls the bar with the tabs, and then the name of our tab is gone.
  const place = await own.boundingBox();
  const picture = place?.width > 10 && (await own.evaluate((one) => { const { x, y, width, height } = one.getBoundingClientRect(); return one.parentElement.contains(document.elementFromPoint(x + width / 2, y + height / 2)); })) ? await page.screenshot() : null;
  await context.close();
  return picture;
}
async function photo(language, file, texts, settings, prepare = async () => {}) {
  for (let i = 0; i < 3; i += 1) {
    const picture = await take(language, file, texts, settings, prepare);
    if (picture) return picture;
  }
  throw new Error(`${language}: the tab ${texts.tab} can not be seen`);
}
async function photoOfThePopup(language) {
  const { context, id, close } = await startIn(tagOf(language));
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 300, deviceScaleFactor: 2, mobile: false });
  await page.goto(`chrome-extension://${id}/popup.html`);
  await page.waitForTimeout(500);
  const { cssContentSize: { height } } = await session.send('Page.getLayoutMetrics');
  const { data } = await session.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 320, height, scale: 1 } });
  await close();
  return Buffer.from(data, 'base64');
}
const openChartEditor = async (page) => {
  const { x, y } = await page.locator('.waffle-objwrap-gvizchart').first().boundingBox();
  await page.mouse.dblclick(x + 240, y + 14);
  await page.mouse.move(300, 560);
  await page.waitForTimeout(2500);
};

const STYLE = `
  * { box-sizing: border-box; margin: 0; }
  body { position: relative; width: 100vw; height: 100vh; overflow: hidden; background: radial-gradient(120% 90% at 78% 0%, #2c3566 0%, #1b2040 46%, #12152b 100%); color: #f4f1e8; font: 500 26px/1.4 system-ui, sans-serif; }
  h1 { font-size: 56px; line-height: 1.08; font-weight: 750; letter-spacing: -0.02em; white-space: nowrap; }
  :lang(hi) h1 { letter-spacing: 0; line-height: 1.3; }
  em { font-style: normal; color: #f4b731; }
  .top { display: flex; align-items: center; gap: 22px; height: 110px; padding: 38px 50px 0; }
  .top img { width: 72px; height: 72px; image-rendering: pixelated; }
  .shot { position: absolute; left: 50px; right: 50px; top: 150px; aspect-ratio: 1180 / 640; border-radius: 14px; overflow: hidden; box-shadow: 0 24px 70px #0009, 0 0 0 1px #ffffff26; }
  .shot > img { position: absolute; inset: 0; width: 100%; height: 100%; }
  .shot > img + img { clip-path: polygon(var(--top) 0, 100% 0, 100% 100%, var(--bottom) 100%); }
  .shot.split::after { content: ""; position: absolute; inset: 0; background: #f4b731; clip-path: polygon(calc(var(--top) - 2px) 0, calc(var(--top) + 2px) 0, calc(var(--bottom) + 2px) 100%, calc(var(--bottom) - 2px) 100%); }
  .small { position: absolute; border-radius: 10px; box-shadow: 0 14px 40px #0008, 0 0 0 1px #ffffff26; display: block; }
  .small + p { position: absolute; font-size: 22px; }
  ul { position: absolute; left: 72px; top: 230px; width: 560px; display: grid; gap: 22px; padding: 0; list-style: none; font-size: 29px; line-height: 1.3; }
  li { position: relative; padding-left: 48px; }
  li::before { content: ""; position: absolute; left: 0; top: 6px; width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 9px -4px 0 0 #f4b731; }
`;
const maker = await chromium.launch();
async function picture(file, language, width, height, html) {
  // The store wants exactly this many pixels, so one pixel of the page has to be one pixel of the picture.
  const page = await maker.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html lang="${tagOf(language)}"><head><meta charset="utf-8"><style>${STYLE}</style></head><body>${html}</body></html>`);
  await page.evaluate(() => Promise.all([...document.images].map((one) => one.decode())));
  // A long headline gets smaller until it fits into one line.
  await page.evaluate(() => { for (const one of document.querySelectorAll('.top h1')) for (let size = 56; size > 30 && one.getBoundingClientRect().right > innerWidth - 50; size -= 1) one.style.fontSize = `${size}px`; });
  mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file });
  await page.close();
}
const image = (buffer) => `data:image/png;base64,${buffer.toString('base64')}`;
const icon = `data:image/svg+xml;base64,${Buffer.from(svg()).toString('base64')}`;
const yellow = (text) => text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
const head = (title) => `<div class="top"><img src="${icon}" alt=""><h1>${yellow(title)}</h1></div>`;
/** The same file twice: light on the left side of a yellow line, dark on the right side. */
const split = (title, light, dark, top, bottom) => `${head(title)}<div class="shot split" style="--top:${top}%;--bottom:${bottom}%"><img src="${light}" alt=""><img src="${dark}" alt=""></div>`;

async function make(language) {
  const { sheet, doc, pictures: t } = textsOf(language);
  const taken = Object.fromEntries(await Promise.all(Object.entries({
    'sheet-light': () => photo(language, SHEET, sheet, { on: false }),
    'sheet-dark': () => photo(language, SHEET, sheet, {}),
    'sheet-menus': () => photo(language, SHEET, sheet, { cells: false }),
    'sheet-panel': () => photo(language, SHEET, sheet, {}, openChartEditor),
    'doc-light': () => photo(language, DOC, doc, { on: false }),
    'doc-dark': () => photo(language, DOC, doc, {}),
    popup: () => photoOfThePopup(language),
  }).map(async ([name, take]) => [name, await take()])));
  const photos = path.join(project, 'dist/photos', language);
  mkdirSync(photos, { recursive: true });
  for (const [name, buffer] of Object.entries(taken)) writeFileSync(path.join(photos, `${name}.png`), buffer);

  const at = Object.fromEntries(Object.entries(taken).map(([name, buffer]) => [name, image(buffer)]));
  const out = (number) => path.join(project, 'store/screenshots', language, `${number}.png`);
  await Promise.all([
    picture(out(1), language, 1280, 800, split(t.cells, at['sheet-light'], at['sheet-dark'], 39, 27)),
    picture(out(2), language, 1280, 800, split(t.pages, at['doc-light'], at['doc-dark'], 58, 46)),
    picture(out(3), language, 1280, 800, `${head(t.menus)}<div class="shot"><img src="${at['sheet-panel']}" alt=""></div>`),
    picture(out(4), language, 1280, 800, `${head(t.choose)}
      <img class="small" src="${at.popup}" width="340" alt="" style="left:62px;top:158px">
      <img class="small" src="${at['sheet-dark']}" width="520" alt="" style="right:60px;top:158px"><p style="right:60px;width:520px;top:452px">${t.everything}</p>
      <img class="small" src="${at['sheet-menus']}" width="520" alt="" style="right:210px;top:498px"><p style="right:20px;width:170px;top:590px">${t.white}</p>`),
    picture(out(5), language, 1280, 800, `${head(t.files)}<ul>${t.points.map((point) => `<li>${point}</li>`).join('')}</ul><img class="small" src="${at['sheet-dark']}" width="980" alt="" style="left:660px;top:190px">`),
    // The store takes this one only once, for all languages.
    language === 'en' && picture(path.join(project, 'store/promo-440x280.png'), language, 440, 280, `<div style="display:grid;place-items:center;height:100%;align-content:center;gap:16px;text-align:center"><img src="${icon}" width="112" height="112" alt="" style="image-rendering:pixelated"><p style="font-size:30px;font-weight:750;line-height:1.15">${yellow(t.cells).replace(' <em>', '<br><em>')}</p></div>`),
  ]);
  console.log(`${language}: done`);
}
const wanted = chosen.length ? chosen : LANGUAGES;
// Seven browsers for each language are enough work for one computer.
for (const language of wanted) await make(language);
await maker.close();
