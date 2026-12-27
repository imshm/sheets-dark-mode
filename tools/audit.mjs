// Looks for places that are still light or hard to read in dark mode, on Google's public example files, also with menus and dialogs open.
//   pnpm audit:look            everything
//   pnpm audit:look links      only this file, the names are in google.mjs
// Run it after every change in page.css, and when somebody reports that Google changed something.
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { FILES } from './google.mjs';

const extension = path.join(import.meta.dirname, '../extension');
const out = path.join(os.tmpdir(), 'sheets-dark-mode-audit');
mkdirSync(out, { recursive: true });

const press = (page, name) => page.locator('#docs-menubar .menu-button', { hasText: new RegExp(`^${name}$`) }).click({ force: true, timeout: 3000 });
const menu = (name) => (page) => press(page, name);
/** An entry of a menu that opens a window or a panel. */
const entry = (name, text, then = async () => {}) => async (page) => {
  await press(page, name);
  await page.waitForTimeout(400);
  await page.locator('.goog-menuitem:visible', { hasText: text }).first().click({ force: true, timeout: 3000 });
  await page.waitForTimeout(2200);
  await then(page);
};
const openFilter = async (page) => {
  await page.getByText('Dismiss').first().click({ timeout: 1200 }).catch(() => {});
  const [left, top] = await page.evaluate(() => { const box = [...document.querySelectorAll('canvas')].find((one) => one.width > 600).getBoundingClientRect(); return [box.left, box.top]; });
  await page.mouse.click(left + 46 + 121 * 5 - 14, top + 50); // the sign in the cell "Major"
};
const keys = (combination) => async (page) => { await page.keyboard.press(combination); };
const point = (x, y, button) => async (page) => { await page.mouse.click(x, y, { button }); };
const SCENES = {
  spreadsheets: { 'nothing open': null, ...Object.fromEntries(['File', 'Edit', 'View', 'Data', 'Tools', 'Help'].map((one) => [`menu ${one}`, menu(one)])), 'column stats': entry('Data', 'Column stats'), 'protected ranges': entry('Data', 'Protect sheets'), 'named ranges': entry('Data', 'Named ranges'), 'filter': entry('Data', 'Create filter view', openFilter), 'print': async (page) => { await page.click('#t-print', { timeout: 3000 }); await page.waitForTimeout(3500); }, 'accessibility': entry('Tools', 'Accessibility'), 'replace': entry('Edit', 'Find and replace'), 'right click on a cell': point(420, 420, 'right'), 'zoom list': menu('t-zoom'), 'list of sheets': async (page) => { await page.click('.docs-sheet-all', { force: true, timeout: 3000 }); }, 'find': keys('ControlOrMeta+f'), 'shortcuts': keys('ControlOrMeta+/') },
  document: { 'nothing open': null, ...Object.fromEntries(['File', 'Edit', 'View', 'Tools', 'Help'].map((one) => [`menu ${one}`, menu(one)])), 'preferences': entry('Tools', 'Preferences'), 'details': entry('File', 'Details'), 'right click on the page': point(640, 300, 'right'), 'find': keys('ControlOrMeta+f'), 'word count': keys('ControlOrMeta+Shift+c'), 'shortcuts': keys('ControlOrMeta+/') },
  presentation: { 'nothing open': null, ...Object.fromEntries(['File', 'Edit', 'View', 'Help'].map((one) => [`menu ${one}`, menu(one)])), 'right click on the slide': point(700, 420, 'right'), 'right click in the list': point(120, 200, 'right'), 'grid view': async (page) => { await page.click('#filmstrip-controls [aria-label*="Grid"], #grid-view-toggle', { force: true, timeout: 3000 }); }, 'shortcuts': keys('ControlOrMeta+/') },
};

/** Runs in the page. */
function findLeftovers() {
  const numbers = (color) => { const all = color.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return color.startsWith('color(') ? [all[0] * 255, all[1] * 255, all[2] * 255, all[3] ?? 1] : [all[0], all[1], all[2], all[3] ?? 1]; };
  const bright = ([r, g, b]) => { const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
  const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
  const name = (element) => { const parts = []; for (let e = element; e && e !== document.body && parts.length < 4; e = e.parentElement) parts.push((e.id && !/^[:\d]/.test(e.id) ? `#${e.id}` : '') + String(e.className?.baseVal ?? e.className ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 3).map((c) => `.${c}`).join('')); return parts.join(' < '); };
  const behind = (element) => { const layers = []; for (let e = element; e; e = e.parentElement) { const c = numbers(getComputedStyle(e).backgroundColor); if (c[3] > 0) layers.push(c); if (c[3] === 1) break; } return layers.reverse().reduce((under, top) => over(top, under), [19, 19, 20]); };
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
    if (own[3] > 0.5 && bright(own) > 0.5 && box.width * box.height > 60 && style.filter === 'none') found.push(['light area', `${Math.round(box.width)}x${Math.round(box.height)} at ${Math.round(box.left)},${Math.round(box.top)}`, style.backgroundColor, name(element)]);
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      const color = numbers(style[`border${side}Color`]);
      if (parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' && color[3] > 0.5 && bright(color) > 0.55 && (side === 'Top' || side === 'Bottom' ? box.width : box.height) > 14) found.push(['light line', `${side} ${style[`border${side}Width`]}, ${Math.round(box.width)}x${Math.round(box.height)} at ${Math.round(box.left)},${Math.round(box.top)}`, style[`border${side}Color`], name(element)]);
    }
    const text = [...element.childNodes].filter((node) => node.nodeType === 3 && node.textContent.trim()).map((node) => node.textContent.trim()).join(' ');
    if (text && !element.closest('[aria-disabled=true], .goog-menuitem-disabled, .goog-control-disabled, [disabled], .goog-toolbar-button-disabled, .jfk-button-disabled')) {
      const back = behind(element);
      const front = over(numbers(style.color), back);
      const [high, low] = [bright(front), bright(back)].sort((a, b) => b - a);
      if ((high + 0.05) / (low + 0.05) < 3) found.push(['weak text', `"${text.slice(0, 30)}" ${((high + 0.05) / (low + 0.05)).toFixed(1)}:1`, `${style.color} on ${back.map(Math.round)}`, name(element)]);
    }
  }
  return found;
}

const wanted = process.argv.slice(2).filter((one) => one in FILES);
const names = wanted.length ? wanted : ['students', 'links', 'letter', 'album'];
const seen = new Map();
const problems = [];
await Promise.all(names.flatMap((file) => {
  const scenes = Object.entries(SCENES[FILES[file].split('/')[0]]);
  // Several browsers for every file, each does a part of the scenes.
  const PARTS = scenes.length > 15 ? 4 : 2;
  return Array.from({ length: PARTS }, async (_, part) => {
    const context = await chromium.launchPersistentContext('', { channel: 'chromium', viewport: { width: 1360, height: 800 }, args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] });
    const page = await context.newPage();
    try {
      await page.goto(`https://docs.google.com/${FILES[file]}/edit`, { waitUntil: 'domcontentloaded', timeout: 40_000 });
      await page.waitForTimeout(6000);
      for (const [scene, open] of scenes.filter((_, index) => index % PARTS === part)) {
        try {
          if (open) { await open(page); await page.waitForTimeout(900); }
          await page.screenshot({ path: path.join(out, `${file}-${scene.replaceAll(' ', '-')}.png`) });
          for (const [kind, where, color, element] of await page.evaluate(findLeftovers)) {
            const key = `${file.padEnd(8)} ${kind.padEnd(10)} ${color.padEnd(24)} ${element}`;
            if (!seen.has(key)) seen.set(key, `${where}  [${scene}]`);
          }
        } catch (error) { problems.push(`${file}, ${scene}: ${error.message.split('\n')[0].slice(0, 120)}`); }
        for (let i = 0; i < 3; i += 1) await page.keyboard.press('Escape');
        await page.locator('.docs-sidebar-close:visible, [aria-label="Close"]:visible').first().click({ timeout: 400 }).catch(() => {});
        await page.waitForTimeout(250);
      }
    } catch (error) { problems.push(`${file}: ${error.message.split('\n')[0].slice(0, 140)}`); }
    await context.close();
  });
}));
for (const [key, where] of [...seen].sort()) console.log(key, ' ', where);
console.log(`\n${seen.size} places. Pictures: ${out}`);
if (problems.length) console.log(`Could not be checked:\n  ${problems.join('\n  ')}`);
