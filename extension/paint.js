// Sheets and Docs paint cells, pages and text on a canvas. This script runs in the page itself, before Google's own scripts,
// and changes the color of each paint command just before it is carried out.
// What a file says is not read or kept: Chrome is only asked how wide a text is, to find the cell it stands on.
// Only canvases that are on the page are changed. Google prepares pictures and drawings on others, those could end up in a file.
(() => {
  const colors = globalThis.darkSheetColors;
  delete globalThis.darkSheetColors;
  const DONE = Symbol.for('dark-mode-for-sheets');
  if (!colors || window[DONE]) return;
  Object.defineProperty(window, DONE, { value: true });

  const MARK = 'data-dark-mode-for-sheets'; // set by page.js, also used in page.css
  const page = document.documentElement;
  let on = false;

  // ---------------------------------------------------------------- which color lies where

  /** Remembers the colors of cells and pages as they were before the change. That is how a text knows on which cell it stands. */
  const SQUARE = 4; // pixels
  class Ground {
    constructor(canvas) {
      this.width = canvas.width;
      this.height = canvas.height;
      this.columns = Math.ceil(this.width / SQUARE);
      this.rows = Math.ceil(this.height / SQUARE);
      this.squares = new Uint16Array(this.columns * this.rows);
      this.forget();
    }

    forget() {
      this.squares.fill(0);
      this.names = ['#ffffff'];
      this.numbers = new Map([['#ffffff', 0]]);
    }

    put(color, left, top, right, bottom) {
      let number = this.numbers.get(color);
      if (number === undefined) {
        if (this.names.length > 60_000) this.forget();
        number = this.names.push(color) - 1;
        this.numbers.set(color, number);
      }
      const from = Math.max(0, Math.round(left / SQUARE));
      const to = Math.min(this.columns, Math.round(right / SQUARE));
      const end = Math.min(this.rows, Math.round(bottom / SQUARE));
      if (to <= from) return;
      for (let row = Math.max(0, Math.round(top / SQUARE)); row < end; row += 1) this.squares.fill(number, row * this.columns + from, row * this.columns + to);
    }

    /** A place outside of the canvas counts as the nearest one inside: a text can begin on a part of its cell that is scrolled away. */
    at(x, y) {
      const column = Math.min(this.columns - 1, Math.max(0, Math.floor(x / SQUARE)));
      const row = Math.min(this.rows - 1, Math.max(0, Math.floor(y / SQUARE)));
      return this.names[this.squares[row * this.columns + column]] ?? '#ffffff';
    }
  }

  const grounds = new WeakMap();
  function groundOf(context) {
    const { canvas } = context;
    let ground = grounds.get(canvas);
    if (!ground || ground.width !== canvas.width || ground.height !== canvas.height) {
      ground = new Ground(canvas);
      grounds.set(canvas, ground);
    }
    return ground;
  }

  function putGround(context, color, x, y, width, height) {
    const at = context.getTransform();
    const xs = [x, x + width, x, x + width].map((one, i) => one * at.a + (i < 2 ? y : y + height) * at.c + at.e);
    const ys = [x, x + width, x, x + width].map((one, i) => one * at.b + (i < 2 ? y : y + height) * at.d + at.f);
    groundOf(context).put(color, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
  }

  /** The color of the cell at these places. When they lie on different cells, the one that the ink was made for: the most different one. */
  function groundAt(context, ink, ...places) {
    const at = context.getTransform();
    const ground = groundOf(context);
    let found = null;
    for (const [x, y] of places) {
      const color = ground.at(x * at.a + y * at.c + at.e, x * at.b + y * at.d + at.f);
      if (found === null || (color !== found && colors.apart(ink, color) > colors.apart(ink, found))) found = color;
    }
    return found ?? '#ffffff';
  }

  // ---------------------------------------------------------------- which canvas it is

  const CHART = '.waffle-objwrap-gvizchart';
  const PAPER = '.waffle-printing-preview-pane, .printing-canvas, .printing-canvas-container, .docs-page';
  const kinds = new WeakMap();
  function kindOf(canvas) {
    if (!canvas.isConnected) return 'not on the page';
    let kind = kinds.get(canvas);
    if (!kind) {
      kind = canvas.closest(PAPER) ? 'paper' : canvas.closest(CHART) ? 'chart' : 'cells';
      kinds.set(canvas, kind);
    }
    return kind;
  }
  const isChanged = (canvas) => { const kind = kindOf(canvas); return kind === 'cells' || kind === 'chart'; };

  // ---------------------------------------------------------------- where a path goes

  /** The box around a path, how many parts it has, and some places on its lines. */
  class Trace {
    left = Infinity; top = Infinity; right = -Infinity; bottom = -Infinity;
    parts = 0;
    places = [];
    last = null;

    add(...numbers) {
      for (let i = 0; i + 1 < numbers.length; i += 2) {
        this.left = Math.min(this.left, numbers[i]);
        this.right = Math.max(this.right, numbers[i]);
        this.top = Math.min(this.top, numbers[i + 1]);
        this.bottom = Math.max(this.bottom, numbers[i + 1]);
      }
      this.last = numbers.slice(-2);
    }

    get width() { return this.right - this.left; }
    get height() { return this.bottom - this.top; }
    get middle() { return [(this.left + this.right) / 2, (this.top + this.bottom) / 2]; }
  }

  const STEPS = {
    moveTo(trace, x, y) { trace.parts += 1; trace.add(x, y); },
    lineTo(trace, x, y) {
      if (trace.last && trace.places.length < 8) trace.places.push([(trace.last[0] + x) / 2, (trace.last[1] + y) / 2]);
      trace.add(x, y);
    },
    bezierCurveTo(trace, ...numbers) { trace.add(...numbers.slice(0, 6)); },
    quadraticCurveTo(trace, ...numbers) { trace.add(...numbers.slice(0, 4)); },
    arcTo(trace, x1, y1, x2, y2) { trace.add(x1, y1, x2, y2); },
    arc(trace, x, y, radius) { trace.add(x - radius, y - radius, x + radius, y + radius); },
    ellipse(trace, x, y, radiusX, radiusY) { const most = Math.max(radiusX, radiusY); trace.add(x - most, y - most, x + most, y + most); },
    rect(trace, x, y, width, height) { trace.parts += 1; trace.add(x, y, x + width, y + height); },
    roundRect(trace, x, y, width, height) { trace.parts += 1; trace.add(x, y, x + width, y + height); },
  };
  const traces = new WeakMap(); // of a Path2D, or of a context for its own path

  // ---------------------------------------------------------------- the new colors

  const LINE = 3; // a rectangle this thin is a line, not a cell
  const isTransparent = (color) => color.startsWith('rgba') && Number(color.slice(color.lastIndexOf(',') + 1, -1)) <= 0.5;

  function areaColor(context, color, x, y, width, height) {
    if (kindOf(context.canvas) === 'chart') return colors.mark(color); // here a strong color is a bar, not the background of a text
    if (Math.abs(width) <= LINE || Math.abs(height) <= LINE) return colors.line(color, groundAt(context, color, [x + width / 2, y + height / 2]));
    if (!isTransparent(color)) putGround(context, color, x, y, width, height);
    return colors.ground(color);
  }

  function shapeColor(context, color, path) {
    const trace = traces.get(path instanceof Path2D ? path : context);
    if (!trace || trace.right === -Infinity || kindOf(context.canvas) === 'chart') return colors.mark(color);
    // A chip or another box with a text on it, or a small sign like a checkbox
    if (trace.width >= 20 && trace.height >= 12) return areaColor(context, color, trace.left, trace.top, trace.width, trace.height);
    return colors.sign(color, groundAt(context, color, trace.middle));
  }

  function lineColor(context, color, path) {
    const trace = traces.get(path instanceof Path2D ? path : context);
    if (!trace || !trace.places.length || isTransparent(color) || kindOf(context.canvas) === 'chart') return colors.line(color);
    const under = groundAt(context, color, ...trace.places.flatMap(([x, y]) => [[x, y - 3], [x, y + 3], [x - 3, y], [x + 3, y]]));
    // One flat line alone belongs to a text: it is under a link, or it crosses something out. It gets the color of the text.
    return trace.parts === 1 && trace.height < 1 ? colors.ink(color, under) : colors.line(color, under);
  }

  function textColor(context, color, width, x, y) {
    const { textAlign, textBaseline } = context;
    const left = textAlign === 'center' ? x - width / 2 : textAlign === 'right' || textAlign === (context.direction === 'rtl' ? 'start' : 'end') ? x - width : x;
    const middle = y - (textBaseline === 'middle' ? 0 : textBaseline === 'top' || textBaseline === 'hanging' ? -3 : 3);
    const inside = Math.min(2, width / 2);
    // Google sometimes begins a long text in the cell next to it and cuts that part off. So the beginning alone does not say enough.
    return colors.ink(color, groundAt(context, color, [left + inside, middle], [left + width / 2, middle], [left + width - inside, middle]));
  }

  // ---------------------------------------------------------------- in front of the real functions

  /** Puts a new function in front of an old one, with the same name and the same arguments. */
  function replace(prototype, name, make) {
    const real = prototype[name];
    if (typeof real !== 'function') return;
    const value = make(real);
    Object.defineProperties(value, { name: { value: name }, length: { value: real.length } });
    Object.defineProperty(prototype, name, { configurable: true, enumerable: true, writable: true, value });
  }

  /** The real function paints, only with another color. After that the page finds its own color again. */
  const recolor = (property, newColor) => (real) => function (...given) {
    if (!on || !isChanged(this.canvas)) return Reflect.apply(real, this, given);
    const before = this[property];
    const after = typeof before === 'string' ? newColor(this, before, ...given) : before;
    if (after === before) return Reflect.apply(real, this, given);
    this[property] = after;
    try {
      return Reflect.apply(real, this, given);
    } finally {
      this[property] = before;
    }
  };

  const context2d = CanvasRenderingContext2D.prototype;
  const fillPlainly = context2d.fillRect;
  replace(context2d, 'fillRect', recolor('fillStyle', areaColor));
  replace(context2d, 'fillText', recolor('fillStyle', (context, color, text, x, y) => textColor(context, color, context.measureText(text).width, x, y)));
  replace(context2d, 'strokeText', recolor('strokeStyle', (context, color, text, x, y) => textColor(context, color, context.measureText(text).width, x, y)));
  replace(context2d, 'fill', recolor('fillStyle', shapeColor));
  replace(context2d, 'stroke', recolor('strokeStyle', lineColor));
  replace(context2d, 'strokeRect', recolor('strokeStyle', (context, color) => colors.line(color)));

  replace(context2d, 'clearRect', (real) => function clearRect(...given) {
    const kind = kindOf(this.canvas);
    if (kind === 'chart') chartIsPainted(this.canvas);
    else if (on && kind === 'cells' && given.length >= 4) putGround(this, '#ffffff', ...given);
    return Reflect.apply(real, this, given);
  });

  // Drawings and pictures without a background are made for white paper, black lines would disappear. So they get the paper under them.
  const SMALLEST_PICTURE = 32; // smaller ones are signs, a white box would look odd
  replace(context2d, 'drawImage', (real) => function drawImage(picture, ...place) {
    const isPicture = picture instanceof HTMLImageElement || picture instanceof ImageBitmap;
    if (on && isPicture && this.globalAlpha === 1 && kindOf(this.canvas) === 'cells') {
      const [x, y, width = picture.width, height = picture.height] = place.length === 8 ? place.slice(4) : place;
      if (width >= SMALLEST_PICTURE && height >= SMALLEST_PICTURE) {
        const before = this.fillStyle;
        this.fillStyle = groundAt(this, '#000000', [x + width / 2, y + height / 2]);
        Reflect.apply(fillPlainly, this, [x, y, width, height]);
        this.fillStyle = before;
      }
    }
    return Reflect.apply(real, this, [picture, ...place]);
  });

  for (const [name, step] of Object.entries(STEPS)) {
    for (const prototype of [Path2D.prototype, context2d]) {
      replace(prototype, name, (real) => function (...given) {
        if (on) {
          let trace = traces.get(this);
          if (!trace) traces.set(this, trace = new Trace());
          step(trace, ...given);
        }
        return Reflect.apply(real, this, given);
      });
    }
  }
  replace(context2d, 'beginPath', (real) => function beginPath(...given) {
    traces.delete(this);
    return Reflect.apply(real, this, given);
  });

  // ---------------------------------------------------------------- the first moment, and when somebody switches

  /** Charts are painted once and not again when somebody switches. Until Google paints them the next time, a filter turns them around. */
  const darkCharts = new WeakSet();
  function chartIsPainted(canvas) {
    if (on) darkCharts.add(canvas); else darkCharts.delete(canvas);
    canvas.style.filter = '';
  }
  function turnCharts() {
    const turned = on ? 'invert(0.88) hue-rotate(180deg)' : 'invert(1) hue-rotate(180deg) brightness(1.14)';
    for (const canvas of document.querySelectorAll(`${CHART} canvas`)) canvas.style.filter = darkCharts.has(canvas) === on ? '' : turned;
  }

  /** Until the cells are painted, Sheets shows a simple table instead. Its colors stand in a style element, they get the same change. */
  const done = new WeakMap();
  function darkPreview() {
    for (const { sheet } of document.querySelectorAll('style')) {
      const rules = sheet?.cssRules ?? [];
      if (rules.length === 0 || rules.length === done.get(sheet)) continue;
      done.set(sheet, rules.length);
      let dark = '';
      for (const { selectorText, style } of rules) {
        if (!selectorText?.startsWith('.ritz .waffle .s')) continue;
        const cell = style.backgroundColor || 'rgb(255, 255, 255)';
        const text = style.color || 'rgb(0, 0, 0)';
        const borders = ['top', 'right', 'bottom', 'left'].map((side) => [`border-${side}-color`, style.getPropertyValue(`border-${side}-color`)]).filter(([, color]) => color);
        dark += `html[${MARK}~="cells"] ${selectorText} { background-color: ${colors.ground(cell)}; color: ${colors.ink(text, cell)}; ${borders.map(([side, color]) => `${side}: ${colors.line(color)};`).join(' ')} }\n`;
      }
      if (!dark) continue;
      const own = document.createElement('style');
      own.textContent = dark;
      page.append(own);
      done.set(own.sheet, own.sheet?.cssRules.length);
    }
  }
  if (document.readyState === 'loading' && location.pathname.includes('/spreadsheets/')) {
    const early = new MutationObserver(darkPreview);
    early.observe(page, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', () => early.disconnect(), { once: true });
  }

  /** Google paints everything again when the page gets another size. So it seems to be one pixel lower for a moment, nothing moves on the screen. */
  const realHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight').get;
  let backToNormal = 0;
  function paintAgain() {
    clearTimeout(backToNormal);
    Object.defineProperty(page, 'clientHeight', { configurable: true, get: () => realHeight.call(page) - 1 });
    window.dispatchEvent(new Event('resize'));
    backToNormal = setTimeout(() => {
      delete page.clientHeight;
      window.dispatchEvent(new Event('resize'));
    }, 300);
    turnCharts();
  }

  const isMarked = () => (page.getAttribute(MARK) ?? '').split(' ').includes('cells');
  function follow() {
    if (isMarked() === on) return;
    on = isMarked();
    paintAgain();
  }
  new MutationObserver(follow).observe(page, { attributes: true, attributeFilter: [MARK] });
  follow();

  // Paper stays white. Google paints the pages for the printer after this signal.
  window.addEventListener('beforeprint', () => { on = false; }, true);
  window.addEventListener('afterprint', () => { on = isMarked(); }, true);
})();
