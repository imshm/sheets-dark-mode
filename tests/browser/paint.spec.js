// What Google paints in cells and pages besides plain text on a plain cell. Every test repeats commands that Sheets or Docs really use.
import '../../extension/lib/colors.js';
import { expect, test } from './fixtures.js';

const { ground, ink, look } = globalThis.darkSheetColors;
const contrast = (a, b) => { const [high, low] = [look(a).y, look(b).y].sort((one, two) => two - one); return (high + 0.05) / (low + 0.05); };

/** Paints on a new canvas and gives back the colors at these places. `where` is a selector for the element the canvas is put into. */
const paint = (page, painting, places, where = 'body') => page.evaluate(async ([code, points, parent]) => {
  const canvas = document.createElement('canvas');
  canvas.width = 400; canvas.height = 200;
  document.querySelector(parent).append(canvas);
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, 400, 200);
  await new Function('context', 'canvas', `return (${code})(context, canvas)`)(context, canvas);
  return points.map(([x, y]) => { const [r, g, b] = context.getImageData(x, y, 1, 1).data; return `#${[r, g, b].map((one) => one.toString(16).padStart(2, '0')).join('')}`; });
}, [painting.toString(), places, where]);

// The ready-made chips of Google Sheets, as [chip, text]
const CHIPS = [['#ffc8aa', '#753800'], ['#b10202', '#ffcfc9'], ['#11734b', '#d4edbc'], ['#0a53a8', '#bfe0f6'], ['#753800', '#ffc8aa'], ['#d4edbc', '#11734b'], ['#ffcfc9', '#b10202'], ['#e8eaed', '#000000'], ['#3d3d3d', '#e5e5e5'], ['#5a3286', '#e6cff2'], ['#215a6c', '#c6dbe1'], ['#473822', '#ffe5a0']];
for (const [chip, text] of CHIPS) {
  test(`a dropdown chip ${chip} with ${text} can be read`, async ({ open }) => {
    const page = await open();
    const [background, letter] = await paint(page, `(context) => {
      const path = new Path2D(); const [x, y, w, h, r] = [20, 20, 120, 24, 8];
      path.moveTo(x + r, y); path.lineTo(x + w - r, y); path.bezierCurveTo(x + w, y, x + w, y, x + w, y + r); path.lineTo(x + w, y + h - r); path.bezierCurveTo(x + w, y + h, x + w, y + h, x + w - r, y + h); path.lineTo(x + r, y + h); path.bezierCurveTo(x, y + h, x, y + h, x, y + h - r); path.lineTo(x, y + r); path.bezierCurveTo(x, y, x, y, x + r, y);
      context.fillStyle = '${chip}'; context.fill(path);
      context.fillStyle = '${text}'; context.font = 'bold 20px Arial'; context.fillText('███', 60, 40);
    }`, [[30, 32], [75, 32]]);
    expect(background).toBe(ground(chip));
    expect(contrast(letter, background)).toBeGreaterThan(4.5);
  });
}

test('a white checkbox on a dark row stays light, a dark one on white gets light', async ({ open }) => {
  const page = await open();
  const [onNavy, onWhite] = await paint(page, (context) => {
    context.fillStyle = '#1c4587'; context.fillRect(0, 0, 100, 100);
    for (const [x, color] of [[40, '#ffffff'], [240, '#595959']]) { const box = new Path2D(); box.moveTo(x, 40); box.lineTo(x + 12, 40); box.lineTo(x + 12, 52); box.lineTo(x, 52); context.fillStyle = color; context.fill(box); }
  }, [[46, 46], [246, 46]]);
  expect(contrast(onNavy, ground('#1c4587'))).toBeGreaterThan(6);
  expect(contrast(onWhite, ground('#ffffff'))).toBeGreaterThan(5);
});

test('white text on a dark cell stays white when its beginning is outside of the picture', async ({ open }) => {
  const page = await open();
  const [letter] = await paint(page, (context) => {
    context.fillStyle = '#990000'; context.fillRect(0, 0, 400, 60);
    context.fillStyle = '#ffffff'; context.font = 'bold 30px Arial'; context.fillText('██████████', -90, 40);
  }, [[60, 30]]);
  expect(letter).toBe('#ffffff');
});

test('a long text that begins in the cell next to it takes the color for its own cell', async ({ open }) => {
  const page = await open();
  const [letter] = await paint(page, (context) => {
    context.fillStyle = '#1c4587'; context.fillRect(150, 0, 250, 60);
    context.save(); context.beginPath(); context.rect(150, 0, 250, 60); context.clip();
    context.fillStyle = '#ffffff'; context.font = 'bold 30px Arial'; context.fillText('██████████', 100, 40);
    context.restore();
  }, [[200, 30]]);
  expect(letter).toBe('#ffffff');
});

test('the line under a link on a yellow cell has the color of the link', async ({ open }) => {
  const page = await open();
  const [line] = await paint(page, (context) => {
    context.fillStyle = '#ffd966'; context.fillRect(0, 0, 200, 60);
    const under = new Path2D(); under.moveTo(10, 40.5); under.lineTo(120, 40.5);
    context.strokeStyle = '#0000ff'; context.lineWidth = 1; context.stroke(under);
  }, [[60, 40]]);
  expect(line).toBe(ink('#0000ff', '#ffd966'));
});

test('white lines between dark cells stay visible', async ({ open }) => {
  const page = await open();
  const [line] = await paint(page, (context) => {
    context.fillStyle = '#000000'; context.fillRect(0, 0, 400, 200);
    const lines = new Path2D(); for (const y of [40.5, 80.5, 120.5]) { lines.moveTo(0, y); lines.lineTo(400, y); }
    context.strokeStyle = '#ffffff'; context.stroke(lines);
  }, [[60, 80]]);
  expect(contrast(line, '#000000')).toBeGreaterThan(5);
});

test('selected text: a half transparent selection does not count as a cell', async ({ open }) => {
  const page = await open();
  const [letter] = await paint(page, (context) => {
    context.fillStyle = 'rgba(78, 143, 248, 0.5)'; context.fillRect(0, 0, 200, 60);
    context.fillStyle = '#1155cc'; context.font = 'bold 30px Arial'; context.fillText('███', 20, 40);
  }, [[50, 30]]);
  expect(letter).toBe(ink('#1155cc', '#ffffff'));
});

test('a drawing with black lines and no background can be seen: it lies on the paper it was made for', async ({ open }) => {
  const page = await open();
  const [line, between, outside] = await paint(page, async (context) => {
    const picture = new Image();
    picture.src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path d="M0 50h100" stroke="black" stroke-width="10"/></svg>')}`;
    await picture.decode();
    context.drawImage(picture, 50, 50, 100, 100);
  }, [[100, 100], [100, 70], [300, 100]]);
  expect([line, between, outside]).toEqual(['#000000', '#ffffff', ground('#ffffff')]);
});

test('a small picture, like the sign in a chip, gets no white box', async ({ open }) => {
  const page = await open();
  const [beside] = await paint(page, async (context) => {
    const picture = new Image();
    picture.src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"><path d="M0 9h18" stroke="red" stroke-width="2"/></svg>')}`;
    await picture.decode();
    context.drawImage(picture, 50, 50, 18, 18);
  }, [[59, 53]]);
  expect(beside).toBe(ground('#ffffff'));
});

test('when Sheets moves its own picture while scrolling, nothing is put under it', async ({ open }) => {
  const page = await open();
  const [moved] = await paint(page, (context, canvas) => { context.drawImage(canvas, 0, 20); }, [[60, 100]]);
  expect(moved).toBe(ground('#ffffff'));
});

test('paper stays white: while printing, and in the preview of the print window', async ({ open }) => {
  const page = await open();
  const white = (context) => { context.fillStyle = '#ffffff'; context.fillRect(0, 0, 400, 200); };
  expect(await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<div class="waffle-printing-preview-pane"><div class="waffle-printing-preview-card" id="preview"></div></div>'); return true; })).toBe(true);
  expect(await paint(page, white, [[5, 5]], '#preview')).toEqual(['#ffffff']);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  expect(await paint(page, white, [[5, 5]])).toEqual(['#ffffff']);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  expect(await paint(page, white, [[5, 5]])).toEqual([ground('#ffffff')]);
});
