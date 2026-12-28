// Draws the icon: a sheet at night. One drawing of 16 x 16 pixels, every size is an exact multiple of it, so it stays sharp.
//   pnpm icons
import { writeFileSync } from 'node:fs';
import { png } from './png.mjs';

export const COLORS = { K: '#1b2040', L: '#3b457d', H: '#55619f', M: '#f4b731' };
const ICON = `
.KKKKKKKKKKKKKK.
KKKKKKKKKKKKKKKK
KKHHHHLHHHHLHHKK
KKHHHHLHHHHLHHKK
KKLLLLLLLLLLLLKK
KKKKKKMMMMKLKKKK
KKKKKMMMKKKLKKKK
KKKKMMMKKKKLKKKK
KKLLMMMLLLLLLLKK
KKKKMMMKKKKLKKKK
KKKKMMMMKKKKKMKK
KKKKKMMMMMMMMMKK
KKKKKKMMMMMMMKKK
KKKKKKKKMMMKKKKK
KKKKKKKKKKKKKKKK
.KKKKKKKKKKKKKK.`.trim().split('\n');

/** @param {number} scale @param {number} edge Empty pixels on every side. */
export function draw(scale, edge = 0) {
  const size = 16 * scale + edge * 2;
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < 16 * scale; y += 1) {
    for (let x = 0; x < 16 * scale; x += 1) {
      const color = COLORS[ICON[Math.floor(y / scale)][Math.floor(x / scale)]];
      if (color) rgba.set([1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)).concat(255), ((y + edge) * size + x + edge) * 4);
    }
  }
  return png(size, size, rgba);
}

/** The same drawing as SVG, for the pictures of the store. */
export function svg() {
  const paths = Object.entries(COLORS).map(([letter, color]) => {
    let d = '';
    ICON.forEach((row, y) => { for (const run of row.matchAll(new RegExp(`${letter}+`, 'g'))) d += `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`; });
    return `<path fill="${color}" d="${d}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${paths.join('')}</svg>\n`;
}

if (process.argv[1] === import.meta.filename) {
  for (const [size, scale] of [[16, 1], [32, 2], [48, 3]]) writeFileSync(new URL(`../extension/icons/icon${size}.png`, import.meta.url), draw(scale));
  // Microsoft asks for 300 pixels.
  writeFileSync(new URL('../store/edge-logo-300.png', import.meta.url), draw(17, 14));
  // The store asks for 96 pixels of picture with 16 empty pixels around it.
  for (const file of ['../extension/icons/icon128.png', '../store/icon-128.png']) writeFileSync(new URL(file, import.meta.url), draw(6, 16));
}
