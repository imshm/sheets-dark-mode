// Looks for places that are still light, hard to read or gone in dark mode, with menus, windows and panels open.
//   pnpm audit:look                      Google's public example files
//   pnpm audit:look links                only this file, the names are in google.mjs
//   SHEET=<address> pnpm audit:look      our own test sheet, where everything may be changed. DOC=… and SLIDES=… for the other two.
//                                        Add the name of a scene to see only that one
// Run it after every change in page.css, menus.js and paint.js, and when somebody reports that Google changed something. Then look at the pictures too.
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { FILES } from './google.mjs';
import { CLEAN_UP, EDITING, PREPARE, READING } from './scenes.mjs';

const extension = path.join(import.meta.dirname, '../extension');
const out = path.join(os.tmpdir(), 'sheets-dark-mode-audit');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

/** The colors that we have chosen ourselves. A light button in one of them is meant to be light. */
const OUR_COLORS = [...new Set([...readFileSync(path.join(extension, 'page.css'), 'utf8').matchAll(/--(?:gm3|ws)-sys-color-[\w-]+: #([\da-f]{3,6});/g)].map(([, hex]) => `rgb(${(hex.length === 3 ? [...hex].map((one) => one + one).join('') : hex).match(/../g).map((one) => parseInt(one, 16)).join(', ')})`))];

/** Runs in the page: areas and lines that are still light, by their styles. */
function findLeftovers(ourColors) {
  /** A sample of a color that somebody can choose has its color in the element itself. Samples of charts and themes keep their white paper. */
  const isSample = (element) => { if (element.closest('.waffle-theme-thumbnail, .docs-charts-editor-charttype-option, .waffle-charteditor-recommendation-option')) return true; for (let e = element, i = 0; e && i < 4; e = e.parentElement, i += 1) if (/background/.test(e.getAttribute('style') ?? '')) return true; return false; };
  const isTurned = (element) => { for (let e = element; e; e = e.parentElement) if (getComputedStyle(e).filter !== 'none') return true; return false; };
  const numbers = (color) => { const all = color.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return color.startsWith('color(') ? [all[0] * 255, all[1] * 255, all[2] * 255, all[3] ?? 1] : [all[0], all[1], all[2], all[3] ?? 1]; };
  const bright = ([r, g, b]) => { const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
  const name = (element) => { const parts = []; for (let e = element; e && e !== document.body && parts.length < 4; e = e.parentElement) parts.push((e.id && !/^[:\d]/.test(e.id) ? `#${e.id}` : '') + String(e.className?.baseVal ?? e.className ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 3).map((c) => `.${c}`).join('')); return parts.join(' < '); };
  const slide = document.querySelector('#canvas-container, .punch-viewer-content');
  const found = [];
  for (const element of document.body.querySelectorAll('*')) {
    if (element.closest('canvas, iframe, defs') || slide?.contains(element) || element.closest('.punch-filmstrip-thumbnail, [id^="filmstrip-slide"], .punch-filmstrip-thumbnails')) continue;
    const box = element.getBoundingClientRect();
    if (box.width < 2 || box.height < 1 || box.right < 0 || box.bottom < 0 || box.left > innerWidth || box.top > innerHeight) continue;
    const style = getComputedStyle(element);
    if (style.visibility === 'hidden' || Number(style.opacity) < 0.1) continue;
    const at = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, box.left + box.width / 2)), Math.min(innerHeight - 1, Math.max(0, box.top + box.height / 2)));
    if (!at || !(element.contains(at) || at.contains(element))) continue;
    const own = numbers(style.backgroundColor);
    if (own[3] > 0.5 && bright(own) > 0.5 && box.width * box.height > 60 && !ourColors.includes(style.backgroundColor) && style.maskImage === 'none' && !isSample(element) && !isTurned(element)) found.push(['light area', `${Math.round(box.width)}x${Math.round(box.height)} at ${Math.round(box.left)},${Math.round(box.top)}`, style.backgroundColor, name(element)]);
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      const color = numbers(style[`border${side}Color`]);
      if (parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' && color[3] > 0.5 && bright(color) > 0.55 && !ourColors.includes(style[`border${side}Color`]) && !/border/.test(element.getAttribute('style') ?? '') && (side === 'Top' || side === 'Bottom' ? box.width : box.height) > 14) found.push(['light line', `${side} ${style[`border${side}Width`]}, ${Math.round(box.width)}x${Math.round(box.height)} at ${Math.round(box.left)},${Math.round(box.top)}`, style[`border${side}Color`], name(element)]);
    }
  }
  return found;
}

/** Runs in the page: the places of everything small that stands on top, and if it is a text. */
function findPlaces() {
  const found = [];
  const name = (element) => { const parts = []; for (let e = element; e && e !== document.body && parts.length < 4; e = e.parentElement) parts.push((e.id && !/^[:\d]/.test(e.id) ? `#${e.id}` : '') + String(e.className?.baseVal ?? e.className ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 3).map((c) => `.${c}`).join('')); return parts.join(' < '); };
  for (const element of document.body.querySelectorAll('*')) {
    if (element.closest('iframe, defs') || element.closest('#canvas-container, .punch-filmstrip-thumbnails')) continue;
    const box = element.getBoundingClientRect();
    if (box.width < 5 || box.height < 5 || box.width > 460 || box.height > 90 || box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) continue;
    const style = getComputedStyle(element);
    const hasOwnLook = element.childElementCount === 0 || style.borderTopStyle !== 'none' || style.backgroundImage !== 'none' || element instanceof SVGSVGElement;
    const at = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    if (hasOwnLook && at && (element.contains(at) || at.contains(element))) found.push([[box.left, box.top, box.width, box.height].map(Math.round), name(element), [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim())]);
  }
  return found;
}

/** Runs in an empty page: what can be seen in the original has to be seen in the dark. Compares how far the darkest and the lightest point of a place lie apart. */
async function findLost([dark, original, places]) {
  const [ours, theirs] = await Promise.all([dark, original].map(async (picture) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${picture}`)).blob());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  }));
  const linear = Float32Array.from({ length: 256 }, (_, value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
  const range = ({ data, width: row }, [left, top, width, height]) => {
    const seen = new Float32Array(width * height);
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) { const i = 4 * ((top + y) * row + left + x); seen[y * width + x] = Math.cbrt(0.2126 * linear[data[i]] + 0.7152 * linear[data[i + 1]] + 0.0722 * linear[data[i + 2]]); }
    seen.sort();
    const few = Math.min(6, seen.length >> 4); // single pixels do not count
    return seen[seen.length - 1 - few] - seen[few];
  };
  // 0.3 is about what a text needs: three times as light as what is behind it. For a sign or an edge half of that is enough.
  return places.map(([place, name, isText]) => [isText ? 'weak text' : 'gone', place, name, range(theirs, place), range(ours, place)])
    .filter(([kind, , , before, after]) => before >= 0.12 && after < (kind === 'gone' ? 0.45 : 0.6) * before && after < (kind === 'gone' ? 0.14 : 0.3));
}

const own = { spreadsheets: process.env.SHEET, document: process.env.DOC, presentation: process.env.SLIDES };
const isOwn = Object.values(own).some(Boolean);
const given = process.argv.slice(2);
const jobs = [];
/** A browser needs some seconds to start, so each one gets several scenes. */
const share = (address, name, program, scenes, parts) => { for (let part = 0; part < parts; part += 1) jobs.push({ address, name, program, part, scenes: scenes.filter((_, index) => index % parts === part) }); };
if (isOwn) for (const [program, address] of Object.entries(own)) { if (address) share(address, program, program, Object.entries(EDITING[program]).filter(([scene]) => !given.length || given.includes(scene)), given.length ? 1 : 5); }
else for (const name of given.length ? given : ['students', 'links', 'letter', 'album']) { const program = FILES[name].split('/')[0]; share(`https://docs.google.com/${FILES[name]}/edit`, name, program, Object.entries(READING[program]), program === 'spreadsheets' ? 2 : 1); }

const seen = new Map();
const problems = [];
async function work({ address, name, program, part, scenes }) {
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', viewport: { width: 1360, height: 800 }, args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const page = await context.newPage();
  const helper = await context.newPage();
  await page.bringToFront();
  page.setDefaultTimeout(2500);
  page.on('pageerror', (error) => problems.push(`${name}: ERROR IN THE PAGE ${error.message.slice(0, 160)}`));
  const add = (kind, color, element, where) => { const key = `${name.padEnd(8)} ${kind.padEnd(10)} ${color.padEnd(24)} ${element}`; if (!seen.has(key)) seen.set(key, where); };
  const photo = async (file) => (await page.screenshot({ path: path.join(out, file) })).toString('base64');
  try {
    await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 40_000 });
    await page.waitForTimeout(6000);
    if (isOwn) await PREPARE[program](page);
    for (const [scene, open] of scenes) {
      try {
        await open(page);
        await page.waitForTimeout(400);
      } catch (error) { problems.push(`${name}, ${scene}: ${error.message.split('\n')[0].slice(0, 120)}`); }
      const file = `${name}-${scene.replaceAll(/[ ,]+/g, '-')}`;
      const dark = await photo(`${file}.png`);
      for (const [kind, where, color, element] of await page.evaluate(findLeftovers, OUR_COLORS)) add(kind, color, element, `${where}  [${scene}]`);
      const places = await page.evaluate(findPlaces);
      // The same moment without us. The extension itself switches back, with everything that is open.
      await worker.evaluate(() => chrome.storage.local.set({ on: false }));
      await page.waitForTimeout(550);
      const still = new Set((await page.evaluate(findPlaces)).map(String));
      const original = await photo(`${file}-original.png`);
      await worker.evaluate(() => chrome.storage.local.set({ on: true }));
      const same = places.filter((place) => still.has(String(place)));
      if (same.length < places.length * 0.85) problems.push(`${name}, ${scene}: only ${same.length} of ${places.length} places were still there after switching`);
      for (const [kind, place, element, before, after] of await helper.evaluate(findLost, [dark, original, same])) add(kind, `${before.toFixed(2)} became ${after.toFixed(2)}`, element, `${place}  [${scene}]`);
      for (let i = 0; i < 3; i += 1) await page.keyboard.press('Escape');
      await page.locator('.docs-sidebar-close:visible, [aria-label="Close"]:visible, .modal-dialog-title-close:visible').first().click({ timeout: 300 }).catch(() => {});
      await page.waitForTimeout(400);
    }
    if (isOwn) await CLEAN_UP[program](page);
  } catch (error) {
    problems.push(`${name}, part ${part}: ${error.message.split('\n')[0].slice(0, 160)}`);
    await photo(`${name}-problem-${part}.png`).catch(() => {});
  }
  await context.close();
}
// Six browsers at once are enough for one computer.
await Promise.all(Array.from({ length: 6 }, async () => { while (jobs.length) await work(jobs.shift()); }));
for (const [key, where] of [...seen].sort()) console.log(key, ' ', where);
console.log(`\n${seen.size} places. Pictures: ${out}`);
if (problems.length) console.log(`Could not be checked:\n  ${problems.join('\n  ')}`);
