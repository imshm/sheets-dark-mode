// Sheets and Docs paint cells, pages and text on a canvas. This script runs in the page itself, before Google's own scripts,
// and changes the color of each paint command just before it is carried out.
// It never reads or keeps what a file says: a text is only asked where it goes and which color it has.
// Pictures are not touched, and nothing in the file is changed.
(() => {
  const colors = globalThis.darkSheetColors;
  delete globalThis.darkSheetColors;
  const DONE = Symbol.for('dark-mode-for-sheets');
  if (!colors || window[DONE]) return;
  Object.defineProperty(window, DONE, { value: true });

  const MARK = 'data-dark-mode-for-sheets'; // set by page.js, also used in page.css
  const page = document.documentElement;
  let on = false;

  /** Remembers which color lies where, before it was changed. That is how a text knows on which cell it stands. */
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

    at(x, y) {
      const column = Math.floor(x / SQUARE);
      const row = Math.floor(y / SQUARE);
      return column >= 0 && row >= 0 && column < this.columns && row < this.rows ? this.names[this.squares[row * this.columns + column]] : '#ffffff';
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

  /** In a chart a strong color is a bar or a line, not the background of a text. */
  const CHART = '.waffle-objwrap-gvizchart';
  const isChart = (canvas) => typeof canvas.closest === 'function' && canvas.closest(CHART) !== null;

  function putGround(context, color, x, y, width, height) {
    const at = context.getTransform();
    const xs = [x, x + width, x, x + width].map((one, i) => one * at.a + (i < 2 ? y : y + height) * at.c + at.e);
    const ys = [x, x + width, x, x + width].map((one, i) => one * at.b + (i < 2 ? y : y + height) * at.d + at.f);
    groundOf(context).put(color, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
  }

  function groundAt(context, x, y) {
    const at = context.getTransform();
    return groundOf(context).at(x * at.a + y * at.c + at.e, x * at.b + y * at.d + at.f);
  }

  const LINE = 3; // a rectangle this thin is a line, not a cell
  const isTransparent = (color) => color.startsWith('rgba') && Number(color.slice(color.lastIndexOf(',') + 1, -1)) < 0.5;

  function areaColor(context, color, x, y, width, height) {
    if (Math.abs(width) <= LINE || Math.abs(height) <= LINE) return colors.line(color, groundAt(context, x + width / 2, y + height / 2));
    if (isChart(context.canvas)) return colors.mark(color);
    if (!isTransparent(color)) putGround(context, color, x, y, width, height);
    return colors.ground(color);
  }

  function textColor(context, color, x, y) {
    const { textAlign, textBaseline } = context;
    const back = textAlign === 'right' || textAlign === (context.direction === 'rtl' ? 'start' : 'end');
    const right = textAlign === 'center' ? 0 : back ? -2 : 2; // a place inside of the first letter, or of the last one
    const up = textBaseline === 'middle' ? 0 : textBaseline === 'top' || textBaseline === 'hanging' ? -3 : 3;
    return colors.ink(color, groundAt(context, x + right, y - up));
  }

  /** Puts a new function in front of an old one. The old one gets the same arguments, only the color is different. */
  function change(prototype, name, property, newColor) {
    const paint = prototype[name];
    if (typeof paint !== 'function') return;
    Object.defineProperty(prototype, name, {
      configurable: true,
      enumerable: true,
      writable: true,
      value: { [name](...given) {
        if (!on) return Reflect.apply(paint, this, given);
        const before = this[property];
        const after = typeof before === 'string' ? newColor(this, before, ...given) : before;
        if (after === before) return Reflect.apply(paint, this, given);
        this[property] = after;
        try {
          return Reflect.apply(paint, this, given);
        } finally {
          this[property] = before;
        }
      } }[name],
    });
  }

  for (const kind of ['CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D']) {
    const prototype = globalThis[kind]?.prototype;
    if (!prototype) continue;
    change(prototype, 'fillRect', 'fillStyle', areaColor);
    change(prototype, 'fillText', 'fillStyle', (context, color, text, x, y) => textColor(context, color, x, y));
    change(prototype, 'strokeText', 'strokeStyle', (context, color, text, x, y) => textColor(context, color, x, y));
    change(prototype, 'stroke', 'strokeStyle', (context, color) => colors.line(color));
    change(prototype, 'strokeRect', 'strokeStyle', (context, color) => colors.line(color));
    change(prototype, 'fill', 'fillStyle', (context, color) => colors.mark(color));

    const { clearRect } = prototype;
    prototype.clearRect = { clearRect(...given) {
      if (isChart(this.canvas)) chartIsPainted(this.canvas);
      else if (on) putGround(this, '#ffffff', ...given);
      return Reflect.apply(clearRect, this, given);
    } }.clearRect;
  }

  /** Charts are painted once and not again when somebody switches. Until Google paints them the next time, a filter turns them around. */
  const darkCharts = new WeakSet();
  function chartIsPainted(canvas) {
    if (on) darkCharts.add(canvas); else darkCharts.delete(canvas);
    canvas.style.filter = '';
  }
  function turnCharts() {
    for (const canvas of document.querySelectorAll(`${CHART} canvas`)) canvas.style.filter = darkCharts.has(canvas) === on ? '' : 'invert(0.88) hue-rotate(180deg)';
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
  if (document.readyState === 'loading' && location.pathname.startsWith('/spreadsheets/')) {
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

  function follow() {
    const now = (page.getAttribute(MARK) ?? '').split(' ').includes('cells');
    if (now === on) return;
    on = now;
    paintAgain();
  }
  new MutationObserver(follow).observe(page, { attributes: true, attributeFilter: [MARK] });
  follow();
})();
