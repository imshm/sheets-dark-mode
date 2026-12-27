// Draws the colors people use in Google Sheets, before and after, to judge the color rules with your own eyes:
//   pnpm palette      prints the path of the picture
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import '../extension/lib/colors.js';
import { NAMES } from '../tests/unit/palette.js';

const { ground, ink } = globalThis.darkSheetColors;
const cell = (background, content) => `<td style="background:${background}">${content}</td>`;
const words = (color, on, dark) => ['#000000', '#ffffff', '#444746'].map((text) => `<b style="color:${dark ? ink(text, on) : text}">Abc</b>`).join(' ');
const rows = (dark) => NAMES.map((row) => `<tr>${row.map((color) => cell(dark ? ground(color) : color, words(color, color, dark))).join('')}</tr>`).join('');
const texts = (dark) => NAMES.map((row) => `<tr>${row.map((color) => cell(dark ? ground('#ffffff') : '#ffffff', `<b style="color:${dark ? ink(color, '#ffffff') : color}">Text ${color}</b>`)).join('')}</tr>`).join('');
const scale = (to, dark) => `<tr>${Array.from({ length: 10 }, (_, i) => `#${[1, 3, 5].map((at) => Math.round(255 + (parseInt(to.slice(at, at + 2), 16) - 255) * (i / 9)).toString(16).padStart(2, '0')).join('')}`).map((color) => cell(dark ? ground(color) : color, `<b style="color:${dark ? ink('#000000', color) : '#000'}">${i(color)}</b>`)).join('')}</tr>`;
const i = (color) => color.slice(1);
const table = (dark) => `<table style="background:${dark ? ground('#ffffff') : '#fff'}">${rows(dark)}${texts(dark)}${['#57bb8a', '#e67c73', '#ffd666', '#5b95f9'].map((one) => scale(one, dark)).join('')}</table>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1640, height: 900 }, deviceScaleFactor: 1.4 });
await page.setContent(`<style>body{margin:0;display:flex;gap:16px;padding:16px;background:#888}table{border-collapse:collapse}td{width:78px;height:27px;padding:0 4px;font:11px Arial;text-align:center;white-space:nowrap}</style>${table(false)}${table(true)}`);
const file = path.join(os.tmpdir(), 'sheets-dark-mode-palette.png');
await page.screenshot({ path: file, fullPage: true });
await browser.close();
console.log(file);
