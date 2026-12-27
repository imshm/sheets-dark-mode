// The promise of the extension: the sheet gets dark, every text stays readable, and a red cell is still a red cell.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../extension/lib/colors.js';
import { NAMES, PALETTE } from './palette.js';

const { canBeTurned, chartLine, ground, ink, line, mark, look, turned } = globalThis.darkSheetColors;
const WHITE = '#ffffff';
const hueGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
/** Contrast as WCAG counts it: 1 is no difference, 21 is black on white. */
const contrast = (a, b) => {
  const [light, dark] = [look(a).y, look(b).y].sort((one, two) => two - one);
  return (light + 0.05) / (dark + 0.05);
};

test('white paper gets dark, black text gets light', () => {
  assert.ok(look(ground('#ffffff')).l < 0.26);
  assert.ok(look(ink('#000000', WHITE)).l > 0.88);
  assert.ok(contrast(ink('#000000', WHITE), ground('#ffffff')) > 12);
});

test('no cell is bright any more, whatever color it had', () => {
  for (const color of PALETTE) assert.ok(look(ground(color)).l <= 0.52, `${color} became ${ground(color)}`);
});

test('every color of the Sheets palette keeps its hue', () => {
  for (const color of PALETTE) {
    const before = look(color);
    if (before.c < 0.02) continue;
    for (const [name, after] of [['cell', look(ground(color))], ['text', look(ink(color, WHITE))]]) {
      assert.ok(after.c > 0.015, `${name} ${color} lost its color`);
      assert.ok(hueGap(before.h, after.h) < 14, `${name} ${color}: hue ${before.h.toFixed(0)} became ${after.h.toFixed(0)}`);
    }
  }
});

test('grey stays grey', () => {
  for (const color of ['#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#cccccc', '#d9d9d9', '#efefef', '#f3f3f3', '#ffffff']) {
    assert.ok(look(ground(color)).c < 0.012, color);
    assert.ok(look(ink(color, WHITE)).c < 0.012, color);
  }
});

test('the area beside the cells is grey, although Google paints it a little green', () => {
  assert.ok(look(ground('#f8faf8')).c < 0.002, ground('#f8faf8'));
});

test('black and white text can be read on every cell color, at least as well as before or well enough', () => {
  for (const color of PALETTE) {
    for (const text of ['#000000', '#ffffff']) {
      const before = contrast(text, color);
      if (before < 2) continue; // nobody could read that before either
      const after = contrast(ink(text, color), ground(color));
      assert.ok(after >= Math.min(before, 4.5), `${text} on ${color}: ${before.toFixed(1)} became ${after.toFixed(1)}`);
    }
  }
});

test('colored text on white can be read', () => {
  for (const color of PALETTE) {
    const before = contrast(color, '#ffffff');
    if (before < 3) continue;
    const after = contrast(ink(color, WHITE), ground('#ffffff'));
    assert.ok(after >= 4.5, `${color}: ${before.toFixed(1)} became ${after.toFixed(1)}, ${ink(color, WHITE)}`);
  }
});

test('colored text on colored cells stays readable when it was readable before', () => {
  for (const color of PALETTE) {
    for (const text of PALETTE) {
      const before = contrast(text, color);
      if (before < 4.5) continue;
      const after = contrast(ink(text, color), ground(color));
      assert.ok(after >= 3.5, `${text} on ${color}: ${before.toFixed(1)} became ${after.toFixed(1)}`);
    }
  }
});

test('hidden text stays hidden: people write white on white on purpose', () => {
  for (const color of ['#ffffff', '#f3f3f3', '#fff2cc', '#d9ead3', '#c9daf8', '#434343', '#990000', '#1155cc']) {
    const after = contrast(ink(color, color), ground(color));
    assert.ok(after < 1.15, `${color} on itself has a contrast of ${after.toFixed(2)} now`);
  }
});

test('a color scale stays in order: more color stays more color', () => {
  const steps = (to) => Array.from({ length: 11 }, (_, i) => `#${[1, 3, 5].map((at) => Math.round(255 + (parseInt(to.slice(at, at + 2), 16) - 255) * (i / 10)).toString(16).padStart(2, '0')).join('')}`);
  for (const end of ['#57bb8a', '#e67c73', '#ffd666', '#5b95f9']) {
    const light = steps(end).map((color) => look(ground(color)).l);
    for (let i = 1; i < light.length; i += 1) assert.ok(light[i] >= light[i - 1] - 0.004, `${end}, step ${i}: ${light.map((one) => one.toFixed(3)).join(' ')}`);
  }
});

test('neighbours in the palette can still be told apart', () => {
  for (const row of NAMES) {
    for (let i = 1; i < row.length; i += 1) {
      const [a, b] = [look(ground(row[i - 1])), look(ground(row[i]))];
      const apart = Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b);
      assert.ok(apart > 0.012, `${row[i - 1]} and ${row[i]} became ${ground(row[i - 1])} and ${ground(row[i])}`);
    }
  }
});

test('colors with transparency keep it', () => {
  assert.match(ink('rgba(31, 31, 31, 0.133)', WHITE), /^rgba\(\d+, \d+, \d+, 0\.133\)$/);
  assert.match(ground('rgba(255, 255, 255, 0.5)'), /, 0\.5\)$/);
  assert.equal(ink('rgba(0, 0, 0, 0)', WHITE), 'rgba(0, 0, 0, 0)');
});

test('lines and small signs: grid lines show, chart colors stay as they are', () => {
  assert.ok(look(line('#000000', WHITE)).l > 0.65 && look(line('#000000', WHITE)).l < 0.8);
  assert.ok(look(line('#c4c7c5', WHITE)).l > look(ground(WHITE)).l + 0.05);
  assert.ok(look(mark('#444746')).l > 0.6);
  for (const color of ['#4285f4', '#ea4335', '#fbbc04', '#34a853', '#ff6d01', '#46bdc6']) assert.equal(mark(color), color);
  assert.ok(look(mark('#ffffff')).l < 0.26);
});

test('the box for editing a cell is turned around only when that looks right', () => {
  for (const [cell, text] of [['#ffffff', '#000000'], ['#f3f3f3', '#000000'], ['#ffffff', '#cc0000'], ['#d9ead3', '#38761d'], ['#ffd966', '#000000'], ['#ffffff', '#ffffff']]) assert.ok(canBeTurned(cell, text), `${text} on ${cell}`);
  for (const [cell, text] of [['#1c4587', '#ffffff'], ['#000000', '#ffffff'], ['#434343', '#ffffff'], ['#4285f4', '#ffffff'], ['#ff0000', '#ffffff'], ['#e06666', '#000000']]) assert.ok(!canBeTurned(cell, text), `${text} on ${cell}`);
});

test('a text can be read while its cell is edited, on every color', () => {
  for (const cell of PALETTE) {
    for (const text of ['#000000', '#ffffff']) {
      const change = canBeTurned(cell, text) ? turned : (color) => color;
      assert.ok(contrast(change(text), change(cell)) >= Math.min(contrast(text, cell), 3), `${text} on ${cell} became ${change(text)} on ${change(cell)}`);
    }
  }
});

test('every line in a chart can be seen on dark paper, and strong ones keep their color', () => {
  for (const color of PALETTE) if (contrast(color, WHITE) >= 2 && look(color).c >= 0.06) assert.ok(contrast(chartLine(color), ground(WHITE)) >= 2.9, `${color} became ${chartLine(color)}`);
  for (const color of ['#4285f4', '#ea4335', '#fbbc04', '#34a853', '#ff6d01', '#46bdc6']) assert.equal(chartLine(color), color);
});

test('what is not a plain color stays untouched', () => {
  for (const odd of ['color(display-p3 1 0 0)', 'nonsense', '', undefined, null, {}, 'transparent']) {
    assert.equal(ground(odd), odd);
    assert.equal(ink(odd, WHITE), odd);
    assert.equal(line(odd, WHITE), odd);
    assert.equal(mark(odd), odd);
  }
});

test('many different colors do not fill the memory', () => {
  for (let i = 0; i < 30_000; i += 1) ground(`#${(i * 547).toString(16).padStart(6, '0').slice(-6)}`);
  assert.ok(globalThis.darkSheetColors.remembered() <= 6000);
});
