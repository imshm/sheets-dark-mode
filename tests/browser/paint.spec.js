// What Google paints in cells and pages besides plain text on a plain cell. Every test repeats commands that Sheets or Docs really use.
import '../../extension/lib/colors.js';
import { expect, test } from './fixtures.js';

const { ground, ink, line, look } = globalThis.darkSheetColors;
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

const PICTURE = `async (context) => {
  const picture = new Image();
  picture.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path d="M0 90h100" stroke="black" stroke-width="6"/></svg>');
  await picture.decode();
  return picture;
}`;

test('a text on a picture keeps its own color, beside the picture it gets the new one', async ({ open }) => {
  const page = await open();
  const [on, beside] = await paint(page, `async (context) => {
    const picture = await (${PICTURE})(context);
    context.drawImage(picture, 100, 40, 100, 100);
    context.fillStyle = '#000000'; context.font = 'bold 30px Arial'; context.fillText('██████████', 20, 90);
  }`, [[150, 80], [50, 80]]);
  expect(on).toBe('#000000');
  expect(beside).toBe(ink('#000000', '#ffffff'));
});

test('a picture in front of a text does not hide the text', async ({ open }) => {
  const page = await open();
  const [letter] = await paint(page, `async (context) => {
    context.fillStyle = '#000000'; context.font = 'bold 30px Arial'; context.fillText('██████████', 20, 90);
    const picture = await (${PICTURE})(context);
    context.drawImage(picture, 100, 40, 100, 100);
  }`, [[150, 80]]);
  expect(letter).toBe(ink('#000000', '#ffffff'));
});

test('a faded picture, like a watermark, gets no white box', async ({ open }) => {
  const page = await open();
  const [beside, letter] = await paint(page, `async (context) => {
    const picture = await (${PICTURE})(context);
    context.filter = 'opacity(0.3)'; context.drawImage(picture, 100, 40, 100, 100); context.filter = 'none';
    context.fillStyle = '#000000'; context.font = 'bold 30px Arial'; context.fillText('██████████', 20, 90);
  }`, [[150, 45], [150, 80]]);
  expect(beside).toBe(ground('#ffffff'));
  expect(letter).toBe(ink('#000000', '#ffffff'));
});

test('a cell that is painted again covers the picture that was there', async ({ open }) => {
  const page = await open();
  const [letter] = await paint(page, `async (context) => {
    const picture = await (${PICTURE})(context);
    context.drawImage(picture, 100, 40, 100, 100);
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, 400, 200);
    context.fillStyle = '#000000'; context.font = 'bold 30px Arial'; context.fillText('██████████', 20, 90);
  }`, [[150, 80]]);
  expect(letter).toBe(ink('#000000', '#ffffff'));
});

for (const [bar, text] of [['#1155cc', '#ffffff'], ['#a4c2f4', '#000000'], ['#ffd966', '#000000'], ['#274e13', '#ffffff'], ['#f4cccc', '#000000']]) {
  test(`the number on a ${bar} part of a chart can be read, as a bar and as a slice`, async ({ open }) => {
    const page = await open();
    const [slice, onSlice, rectangle, onRectangle, title] = await paint(page, `(context) => {
      context.clearRect(0, 0, 400, 200); context.fillStyle = '#ffffff'; context.fillRect(0, 0, 400, 200);
      context.fillStyle = '#ea4335'; context.beginPath(); context.moveTo(100, 100); context.arc(100, 100, 80, 1, 5); context.fill();
      context.fillStyle = '${bar}'; context.beginPath(); context.moveTo(100, 100); context.arc(100, 100, 80, -1, 1); context.lineTo(100, 100); context.fill();
      context.fillRect(220, 20, 120, 60);
      context.font = 'bold 20px Arial'; context.fillStyle = '${text}'; context.fillText('██', 130, 107); context.fillText('██', 260, 57);
      context.fillStyle = '#000000'; context.fillText('██', 260, 150);
    }`, [[172, 85], [140, 100], [230, 30], [270, 50], [270, 143]], '.waffle-objwrap-gvizchart');
    const before = contrast(text, bar);
    expect(contrast(onSlice, slice)).toBeGreaterThan(Math.min(before, 4.5) - 0.1);
    expect(contrast(onRectangle, rectangle)).toBeGreaterThan(Math.min(before, 4.5) - 0.1);
    expect(title).toBe(ink('#000000', '#ffffff'));
  });
}

test('the lines between the column letters stay quiet when one column is selected', async ({ open }) => {
  const page = await open();
  const lines = (selected) => paint(page, `(context) => {
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, 400, 24);
    if (${selected}) { context.fillStyle = '#0b57d0'; context.fillRect(100, 0, 50, 24); }
    const path = new Path2D(); for (let x = 50.5; x < 400; x += 50) { path.moveTo(x, 0); path.lineTo(x, 24); }
    context.strokeStyle = '#c4c7c5'; context.stroke(path);
  }`, [[250, 12]]);
  expect(await lines(true)).toEqual(await lines(false));
});

for (const [chip, sign] of [['#bfe1f6', '#0a53a8'], ['#d4edbc', '#11734b'], ['#ffcfc9', '#b10202']]) {
  test(`the arrow ${sign} in a chip ${chip} can be seen`, async ({ open }) => {
    const page = await open();
    const [arrow, background] = await paint(page, `(context) => {
      const box = new Path2D(); box.moveTo(20, 20); box.lineTo(140, 20); box.lineTo(140, 44); box.lineTo(20, 44); context.fillStyle = '${chip}'; context.fill(box);
      const arrow = new Path2D(); arrow.moveTo(120, 28); arrow.lineTo(130, 28); arrow.lineTo(130, 36); arrow.lineTo(120, 36); context.fillStyle = '${sign}'; context.fill(arrow);
    }`, [[125, 32], [60, 32]]);
    expect(contrast(arrow, background)).toBeGreaterThan(3);
  });
}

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

test('Chrome\'s own print menu prints what is on the screen: the cells are painted white for it, and dark again afterwards', async ({ open }) => {
  const page = await open();
  const cell = () => page.evaluate(() => [...document.getElementById('grid').getContext('2d').getImageData(110, 5, 1, 1).data].slice(0, 3).join());
  const dark = await cell();
  expect(dark).not.toBe('255,255,255');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  expect(await cell()).toBe('255,255,255');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect.poll(cell).toBe(dark);
});

test('when Google prints, only the paper is white and the screen stays dark', async ({ open }) => {
  const page = await open();
  const painted = () => page.evaluate(() => window.painted);
  const before = await painted();
  expect(await page.evaluate(() => {
    let color;
    addEventListener('beforeprint', () => { const canvas = document.createElement('canvas'); document.querySelector('.printing-canvas-container').append(canvas); const context = canvas.getContext('2d'); context.fillStyle = '#ffffff'; context.fillRect(0, 0, 9, 9); color = [...context.getImageData(1, 1, 1, 1).data].join(); });
    window.googlePrints();
    return color;
  })).toBe('255,255,255,255');
  expect(await painted()).toBe(before);
});

test('on paper the page has no dark background, also when backgrounds are printed', async ({ open }) => {
  const page = await open();
  await page.emulateMedia({ media: 'print' });
  expect(await page.evaluate(() => (dispatchEvent(new Event('beforeprint')), // Chrome says this and takes what is there then
  [document.documentElement, document.body, document.getElementById('docs-chrome'), document.querySelector('.old-window .title')]).map((one) => { const { backgroundColor, color } = getComputedStyle(one); return [backgroundColor, color]; }))).toEqual([['rgba(0, 0, 0, 0)', 'rgb(0, 0, 0)'], ['rgb(255, 255, 255)', 'rgb(31, 31, 31)'], ['rgb(248, 250, 253)', 'rgb(31, 31, 31)'], ['rgba(0, 0, 0, 0)', 'rgb(51, 51, 51)']]);
});

test('the white field for drawing a sign in Docs keeps its colors', async ({ open }) => {
  const page = await open('https://docs.google.com/document/d/abc/edit');
  expect(await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.className = 'ita-hwt-canvas';
    document.body.append(canvas);
    const context = canvas.getContext('2d');
    context.font = 'bold 30px Arial';
    context.fillStyle = '#000000';
    context.fillText('███', 10, 40);
    return [...context.getImageData(25, 30, 1, 1).data];
  })).toEqual([0, 0, 0, 255]);
});

for (const color of ['#fbbc04', '#4285f4', '#ea4335', '#34a853']) {
  test(`a ${color} line in a chart keeps its color like a bar does, and the grid stays quiet`, async ({ open }) => {
    const page = await open();
    expect(await page.evaluate((one) => {
      const context = document.getElementById('chart').getContext('2d');
      context.clearRect(0, 0, 100, 60);
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, 100, 60);
      for (const [stroke, y] of [[one, 20], ['#cccccc', 40]]) {
        const path = new Path2D();
        path.moveTo(0, y); path.lineTo(50, y); path.lineTo(100, y + 1);
        context.strokeStyle = stroke;
        context.lineWidth = 4;
        context.stroke(path);
      }
      return [20, 40].map((y) => `#${[...context.getImageData(25, y, 1, 1).data].slice(0, 3).map((value) => value.toString(16).padStart(2, '0')).join('')}`);
    }, color)).toEqual([color, line('#cccccc')]);
  });
}

test('the small chart in a side panel changes when somebody switches, like the ones on the cells', async ({ open, set }) => {
  const page = await open();
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<div class="trix-data-prep-insights-chart"><canvas id="panel-chart" width="40" height="40"></canvas></div>');
    const context = document.getElementById('panel-chart').getContext('2d');
    context.clearRect(0, 0, 40, 40);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 40, 40);
  });
  const paper = () => page.evaluate(() => [...document.getElementById('panel-chart').getContext('2d').getImageData(20, 20, 1, 1).data].slice(0, 3).join());
  expect(await paper()).not.toBe('255,255,255');
  await set({ on: false });
  await expect.poll(paper).toBe('255,255,255');
});
