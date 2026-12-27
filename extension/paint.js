// Sheets and Docs paint cells, pages and text on a canvas. This script runs in the page itself, before Google's own scripts,
// and changes the color of each paint command just before it is carried out.
// What a file says is not read: Chrome is only asked how wide a text is, to find the cell it stands on. Nothing is stored or sent. Only the paint
// commands of a chart stay in the memory of the page while the chart is on it, because Google paints it just once.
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
  let isPainted = false; // has Google painted anything yet?

  // ---------------------------------------------------------------- which color lies where

  /**
   * Remembers the colors of cells and pages as they were before the change. That is how a text knows on which cell it stands.
   * Also remembers where a text or a picture lies. A box is [left, top, right, bottom] in pixels of the canvas.
   */
  const SQUARE = 4; // pixels
  class Ground {
    constructor(canvas) {
      this.width = canvas.width;
      this.height = canvas.height;
      this.columns = Math.ceil(this.width / SQUARE);
      this.rows = Math.ceil(this.height / SQUARE);
      this.squares = new Uint16Array(this.columns * this.rows);
      this.occupied = new Uint8Array(this.columns * this.rows);
      this.forget();
    }

    forget() {
      this.squares.fill(0);
      this.occupied.fill(0);
      this.pictures = [];
      this.names = ['#ffffff'];
      this.numbers = new Map([['#ffffff', 0]]);
    }

    /** Calls `action` with the first and the last square of every row that belongs to the box. */
    eachRow([left, top, right, bottom], action) {
      const from = Math.max(0, Math.round(left / SQUARE));
      const to = Math.min(this.columns, Math.round(right / SQUARE));
      const end = Math.min(this.rows, Math.round(bottom / SQUARE));
      if (to > from) for (let row = Math.max(0, Math.round(top / SQUARE)); row < end; row += 1) action(row * this.columns + from, row * this.columns + to);
    }

    put(color, box) {
      let number = this.numbers.get(color);
      if (number === undefined) {
        if (this.names.length > 60_000) this.forget();
        number = this.names.push(color) - 1;
        this.numbers.set(color, number);
      }
      this.eachRow(box, (from, to) => {
        this.squares.fill(number, from, to);
        this.occupied.fill(0, from, to);
      });
      // What is painted over is gone.
      if (this.pictures.length) this.pictures = this.pictures.filter(([left, top, right, bottom]) => left < box[0] - 1 || top < box[1] - 1 || right > box[2] + 1 || bottom > box[3] + 1);
    }

    occupy(box) {
      this.eachRow(box, (from, to) => this.occupied.fill(1, from, to));
    }

    isOccupied(box) {
      let found = false;
      this.eachRow(box, (from, to) => { found ||= this.occupied.subarray(from, to).includes(1); });
      return found;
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

  function boxOnCanvas(context, x, y, width, height) {
    const at = context.getTransform();
    const xs = [x, x + width, x, x + width].map((one, i) => one * at.a + (i < 2 ? y : y + height) * at.c + at.e);
    const ys = [x, x + width, x, x + width].map((one, i) => one * at.b + (i < 2 ? y : y + height) * at.d + at.f);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  const putGround = (context, color, ...place) => groundOf(context).put(color, boxOnCanvas(context, ...place));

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

  /** The color that most of these places have. */
  function usualGroundAt(context, places) {
    const count = new Map();
    for (const place of places) {
      const color = groundAt(context, '#000000', place);
      count.set(color, (count.get(color) ?? 0) + 1);
    }
    return [...count].reduce((most, one) => (one[1] > most[1] ? one : most))[0];
  }

  // ---------------------------------------------------------------- which canvas it is

  const CHART = ':is(.waffle-objwrap-gvizchart, .trix-data-prep-insights-chart)'; // on the cells, and the small one in a panel
  const PAPER = '.waffle-printing-preview-pane, .printing-canvas, .printing-canvas-container, .docs-page, .ita-hwt-canvas'; // the last one is for drawing a sign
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
  const realPath = Object.fromEntries([...Object.keys(STEPS), 'closePath'].map((name) => [name, Path2D.prototype[name]]));

  // ---------------------------------------------------------------- charts

  /** The parts of a chart from back to front: bars, slices, the background. A number stands on one of them. */
  const chartParts = new WeakMap(); // of a canvas
  const finger = document.createElement('canvas').getContext('2d');

  function chartPart(context, color, outline) {
    const { canvas } = context;
    if (!chartParts.has(canvas)) chartParts.set(canvas, []);
    const parts = chartParts.get(canvas);
    if (outline && parts.length < 600) parts.push({ color, outline, at: context.getTransform() });
    return colors.mark(color); // here a strong color is a bar, not the background of a text
  }

  function rectangle(...place) {
    const outline = new Path2D();
    Reflect.apply(realPath.rect, outline, place);
    return outline;
  }

  /** Google has chosen black or white numbers for its own colors. That stays right on a bar that keeps its color. */
  function numberColor(context, color, x, y, isHalo) {
    const at = context.getTransform();
    const part = (chartParts.get(context.canvas) ?? []).findLast((one) => {
      finger.setTransform(one.at);
      return finger.isPointInPath(one.outline, x * at.a + y * at.c + at.e, x * at.b + y * at.d + at.f);
    });
    const turned = colors.ink(color);
    if (!part) return turned;
    const after = colors.mark(part.color);
    if (after === part.color) return color;
    // The light line around a number belongs to the bar, so it takes the color that is seen less.
    return (colors.contrast(color, after) >= colors.contrast(turned, after)) !== isHalo ? color : turned;
  }

  // ---------------------------------------------------------------- charts a second time

  /**
   * Google paints a chart only once, not again when somebody switches. So the commands for it are kept, and carried out again in the other colors.
   * Only that brings back the real colors exactly, and they have to be exact: on paper, and under the pipette for an own color.
   */
  const STATE = ['fillStyle', 'strokeStyle', 'globalAlpha', 'globalCompositeOperation', 'filter', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'lineDashOffset', 'font', 'textAlign', 'textBaseline', 'direction', 'letterSpacing', 'wordSpacing', 'fontKerning', 'fontStretch', 'fontVariantCaps', 'textRendering', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'imageSmoothingEnabled'];
  const MOST = 5000; // commands. A chart with more of them is only turned around with a filter.
  const charts = new WeakMap(); // of a canvas
  let isRepeating = false;

  function keepForChart(context, name, given) {
    const { canvas } = context;
    if (isRepeating || kindOf(canvas) !== 'chart') return;
    let chart = charts.get(canvas);
    const clearsAll = () => { const [left, top, right, bottom] = boxOnCanvas(context, ...given); return left <= 0 && top <= 0 && right >= canvas.width && bottom >= canvas.height; };
    if (!chart || chart.width !== canvas.width || chart.height !== canvas.height || name === 'reset' || (name === 'clearRect' && given.length >= 4 && clearsAll())) {
      charts.set(canvas, chart = { width: canvas.width, height: canvas.height, commands: [] });
    }
    if (!chart.commands || name === 'reset') return;
    let all = given;
    if (['fill', 'stroke', 'clip'].includes(name) && !(given[0] instanceof Path2D)) {
      const trace = traces.get(context);
      if (!trace?.copy) return; // an empty path
      if (trace.at !== String(context.getTransform())) chart.commands = null; // the path was begun somewhere else, a copy would lie at the wrong place
      all = [new Path2D(trace.copy), ...given];
    }
    // What another canvas or a list of pixels shows now, nobody knows later.
    const isGone = name === 'putImageData' || (name === 'drawImage' && !(given[0] instanceof HTMLImageElement || given[0] instanceof ImageBitmap));
    if (isGone || chart.commands?.length >= MOST) chart.commands = null;
    chart.commands?.push({ name, given: all, state: Object.fromEntries(STATE.map((one) => [one, context[one]])), dash: context.getLineDash(), at: context.getTransform() });
  }

  /** Paints a chart again from its commands, in the colors that count now. Says if that was possible. */
  function repeatChart(canvas) {
    const chart = charts.get(canvas);
    if (!chart?.commands || chart.width !== canvas.width || chart.height !== canvas.height) return false;
    const context = canvas.getContext('2d');
    let open = 0;
    isRepeating = true;
    try {
      context.save();
      context.resetTransform();
      context.clearRect(0, 0, canvas.width, canvas.height);
      for (const { name, given, state, dash, at } of chart.commands) {
        if (name === 'save') {
          context.save();
          open += 1;
        } else if (name === 'restore') {
          if (open > 0) { context.restore(); open -= 1; }
        } else {
          Object.assign(context, state);
          context.setLineDash(dash);
          context.setTransform(at);
          context[name](...given); // our own functions, they know the right colors
        }
      }
    } finally {
      for (; open >= 0; open -= 1) context.restore();
      isRepeating = false;
    }
    return true;
  }

  // ---------------------------------------------------------------- the new colors

  const LINE = 3; // a rectangle this thin is a line, not a cell
  const isTransparent = (color) => color.startsWith('rgba') && Number(color.slice(color.lastIndexOf(',') + 1, -1)) <= 0.5;

  function areaColor(context, color, x, y, width, height) {
    if (kindOf(context.canvas) === 'chart') return chartPart(context, color, rectangle(x, y, width, height));
    if (Math.abs(width) <= LINE || Math.abs(height) <= LINE) return colors.line(color, groundAt(context, color, [x + width / 2, y + height / 2]));
    if (!isTransparent(color)) putGround(context, color, x, y, width, height);
    return colors.ground(color);
  }

  function shapeColor(context, color, path) {
    const trace = traces.get(path instanceof Path2D ? path : context);
    if (kindOf(context.canvas) === 'chart') return chartPart(context, color, path instanceof Path2D ? path : trace?.copy);
    if (!trace || trace.right === -Infinity) return colors.mark(color);
    // A chip or another box with a text on it, or a small sign like a checkbox
    if (trace.width >= 20 && trace.height >= 12) return areaColor(context, color, trace.left, trace.top, trace.width, trace.height);
    return colors.sign(color, groundAt(context, color, trace.middle));
  }

  function lineColor(context, color, path) {
    const trace = traces.get(path instanceof Path2D ? path : context);
    if (kindOf(context.canvas) === 'chart') return colors.chartLine(color);
    if (!trace || !trace.places.length || isTransparent(color)) return colors.line(color);
    const { pictures } = groundOf(context);
    if (pictures.length) {
      const [x, y] = boxOnCanvas(context, ...trace.places[0], 0, 0);
      if (pictures.some(([left, top, right, bottom]) => x > left && x < right && y > top && y < bottom)) return color; // a line on a picture
    }
    const around = trace.places.flatMap(([x, y]) => [[x, y - 3], [x, y + 3], [x - 3, y], [x + 3, y]]);
    // Many lines in one path go through many cells, one of them must not decide for all.
    const under = trace.parts > 1 ? usualGroundAt(context, around) : groundAt(context, color, ...around);
    // One flat line alone belongs to a text: it is under a link, or it crosses something out. It gets the color of the text.
    return trace.parts === 1 && trace.height < 1 ? colors.ink(color, under) : colors.line(color, under);
  }

  /** Where a text lies: its left side, its width, and a line that goes through its letters. */
  function placeOf(context, width, x, y) {
    const { textAlign, textBaseline } = context;
    const left = textAlign === 'center' ? x - width / 2 : textAlign === 'right' || textAlign === (context.direction === 'rtl' ? 'start' : 'end') ? x - width : x;
    return [left, y - (textBaseline === 'middle' ? 0 : textBaseline === 'top' || textBaseline === 'hanging' ? -3 : 3)];
  }

  function textColor(context, color, width, left, middle) {
    const inside = Math.min(2, width / 2);
    // Google sometimes begins a long text in the cell next to it and cuts that part off. So the beginning alone does not say enough.
    return colors.ink(color, groundAt(context, color, [left + inside, middle], [left + width / 2, middle], [left + width - inside, middle]));
  }

  // ---------------------------------------------------------------- in front of the real functions

  /** Puts a new function in front of an old one, with the same name and the same arguments. `make` gets the old one and its name. */
  function replace(prototype, name, make) {
    const real = prototype[name];
    if (typeof real !== 'function') return;
    const value = make(real, name);
    Object.defineProperties(value, { name: { value: name }, length: { value: real.length } });
    Object.defineProperty(prototype, name, { configurable: true, enumerable: true, writable: true, value });
  }

  /** The real function paints, only with another color. After that the page finds its own color again. */
  const recolor = (property, newColor) => (real, name) => function (...given) {
    isPainted = true;
    keepForChart(this, name, given);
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

  /** Writes twice: beside the pictures in the new color, and on the pictures in the color that was made for them. */
  function writeOnPictures(context, write, property, after, before, pictures) {
    const at = context.getTransform();
    const all = [0, 0, context.canvas.width, context.canvas.height];
    const boxes = pictures.map(([left, top, right, bottom]) => [left, top, right - left, bottom - top]);
    context.save();
    context.resetTransform();
    for (const box of boxes) {
      const beside = rectangle(...all);
      Reflect.apply(realPath.rect, beside, box);
      context.clip(beside, 'evenodd');
    }
    context.setTransform(at);
    context[property] = after;
    write();
    context.restore();
    context.save();
    context.resetTransform();
    const on = new Path2D();
    for (const box of boxes) Reflect.apply(realPath.rect, on, box);
    context.clip(on);
    context.setTransform(at);
    context[property] = before;
    write();
    context.restore();
  }

  const writer = (property) => (real, name) => function (...given) {
    keepForChart(this, name, given);
    const before = this[property];
    if (!on || typeof before !== 'string' || given.length < 3 || !isChanged(this.canvas)) return Reflect.apply(real, this, given);
    const [text, x, y] = given;
    const { width, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = this.measureText(text);
    const [left, middle] = placeOf(this, width, x, y);
    const write = () => Reflect.apply(real, this, given);
    try {
      if (kindOf(this.canvas) === 'chart') {
        this[property] = numberColor(this, before, left + width / 2, middle, property === 'strokeStyle');
        return write();
      }
      const after = textColor(this, before, width, left, middle);
      const ground = groundOf(this);
      const box = boxOnCanvas(this, left, y - up, width, up + down);
      ground.occupy(box);
      const under = ground.pictures.filter((one) => one[0] < box[2] && one[2] > box[0] && one[1] < box[3] && one[3] > box[1]);
      if (under.length) return writeOnPictures(this, write, property, after, before, under);
      this[property] = after;
      return write();
    } finally {
      this[property] = before;
    }
  };
  replace(context2d, 'fillText', writer('fillStyle'));
  replace(context2d, 'strokeText', writer('strokeStyle'));
  replace(context2d, 'fill', recolor('fillStyle', shapeColor));
  replace(context2d, 'stroke', recolor('strokeStyle', lineColor));
  replace(context2d, 'strokeRect', recolor('strokeStyle', (context, color) => (kindOf(context.canvas) === 'chart' ? colors.chartLine(color) : colors.line(color))));

  replace(context2d, 'clearRect', (real, name) => function clearRect(...given) {
    keepForChart(this, name, given);
    const kind = kindOf(this.canvas);
    if (kind === 'chart') chartIsPainted(this.canvas);
    else if (on && kind === 'cells' && given.length >= 4) putGround(this, '#ffffff', ...given);
    return Reflect.apply(real, this, given);
  });

  // Drawings and pictures without a background are made for white paper, black lines would disappear. So they get the paper under them.
  // Not when a text or another picture is there already, that would be hidden. And not when Google fades a picture, like a watermark.
  const SMALLEST_PICTURE = 32; // smaller ones are signs, a white box would look odd
  replace(context2d, 'drawImage', (real, name) => function drawImage(picture, ...place) {
    keepForChart(this, name, [picture, ...place]);
    const isPicture = picture instanceof HTMLImageElement || picture instanceof ImageBitmap;
    if (on && isPicture && this.globalAlpha === 1 && this.filter === 'none' && kindOf(this.canvas) === 'cells') {
      const [x, y, width = picture.width, height = picture.height] = place.length === 8 ? place.slice(4) : place;
      if (width >= SMALLEST_PICTURE && height >= SMALLEST_PICTURE) {
        const ground = groundOf(this);
        const box = boxOnCanvas(this, x, y, width, height);
        if (!ground.isOccupied(box)) {
          const before = this.fillStyle;
          this.fillStyle = groundAt(this, '#000000', [x + width / 2, y + height / 2]);
          Reflect.apply(fillPlainly, this, [x, y, width, height]);
          this.fillStyle = before;
          ground.pictures.push(box);
        }
        ground.occupy(box);
      }
    }
    return Reflect.apply(real, this, [picture, ...place]);
  });

  for (const [name, step] of Object.entries(STEPS)) {
    for (const prototype of [Path2D.prototype, context2d]) {
      replace(prototype, name, (real) => function (...given) {
        const isOfChart = prototype === context2d && kindOf(this.canvas) === 'chart';
        if (on || isOfChart) {
          let trace = traces.get(this);
          if (!trace) traces.set(this, trace = new Trace());
          step(trace, ...given);
          // The own path of a context cannot be asked later, so a chart gets a copy of it.
          if (isOfChart) {
            trace.at ??= String(this.getTransform());
            Reflect.apply(realPath[name], trace.copy ??= new Path2D(), given);
          }
        }
        return Reflect.apply(real, this, given);
      });
    }
  }
  replace(context2d, 'beginPath', (real) => function beginPath(...given) {
    traces.delete(this);
    return Reflect.apply(real, this, given);
  });
  replace(context2d, 'closePath', (real) => function closePath(...given) {
    const copy = traces.get(this)?.copy;
    if (copy) Reflect.apply(realPath.closePath, copy, given);
    return Reflect.apply(real, this, given);
  });
  for (const command of ['save', 'restore', 'clip', 'putImageData', 'reset']) {
    replace(context2d, command, (real, name) => function (...given) {
      keepForChart(this, name, given);
      return Reflect.apply(real, this, given);
    });
  }

  // ---------------------------------------------------------------- the box for editing a cell

  /**
   * It is no canvas, and Sheets reads the colors in it, so page.css only turns the finished picture around. A dark cell would get light that way.
   * So its frame gets a mark. Nothing inside of the frame is touched.
   */
  const STAYS = `${MARK}-stays`;
  const frames = new WeakSet();
  function watchFrame({ target }) {
    const frame = target?.closest?.('.input-box');
    if (!frame || frames.has(frame)) return;
    frames.add(frame);
    const look = () => {
      const { backgroundColor, color } = frame.style;
      const stays = Boolean(backgroundColor && color) && !colors.canBeTurned(backgroundColor, color);
      if (frame.hasAttribute(STAYS) !== stays) frame.toggleAttribute(STAYS, stays);
    };
    new MutationObserver(look).observe(frame, { attributes: true, attributeFilter: ['style'] });
    look();
  }
  document.addEventListener('focusin', watchFrame, true);
  watchFrame({ target: document.activeElement });

  // ---------------------------------------------------------------- the first moment, and when somebody switches

  const darkCharts = new WeakSet();
  function chartIsPainted(canvas) {
    if (on) darkCharts.add(canvas); else darkCharts.delete(canvas);
    canvas.style.filter = '';
    chartParts.delete(canvas);
  }
  /** When the commands of a chart are not known, because it is older than this script for example, a filter turns it around until Google paints it the next time. */
  function turnCharts() {
    const turned = on ? 'invert(0.88) hue-rotate(180deg)' : 'invert(1) hue-rotate(180deg) brightness(1.14)';
    for (const canvas of document.querySelectorAll(`${CHART} canvas`)) {
      if (darkCharts.has(canvas) !== on) repeatChart(canvas);
      canvas.style.filter = darkCharts.has(canvas) === on ? '' : turned;
    }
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
        const letters = style.color || 'rgb(0, 0, 0)';
        const borders = ['top', 'right', 'bottom', 'left'].map((side) => [`border-${side}-color`, style.getPropertyValue(`border-${side}-color`)]).filter(([, color]) => color);
        dark += `html[${MARK}~="cells"] ${selectorText} { background-color: ${colors.ground(cell)}; color: ${colors.ink(letters, cell)}; ${borders.map(([side, color]) => `${side}: ${colors.line(color)};`).join(' ')} }\n`;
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
  let lower = 0;
  function paintAgain() {
    if (!isPainted && document.readyState === 'loading') return; // nothing is there yet
    clearTimeout(backToNormal);
    lower = lower === 1 ? 2 : 1; // another height than the last time, or Google would not notice a second signal
    Object.defineProperty(page, 'clientHeight', { configurable: true, get: () => realHeight.call(page) - lower });
    window.dispatchEvent(new Event('resize'));
    backToNormal = setTimeout(() => {
      lower = 0;
      delete page.clientHeight;
      window.dispatchEvent(new Event('resize'));
    }, 300);
    turnCharts();
  }

  const isMarked = () => (page.getAttribute(MARK) ?? page.getAttribute(`${MARK}-copying`) ?? '').split(' ').includes('cells');
  function follow() {
    if (isMarked() === on) return;
    on = isMarked();
    paintAgain();
  }
  new MutationObserver(follow).observe(page, { attributes: true, attributeFilter: [MARK] });
  follow();

  // The pipette for a color of one's own reads the screen, and the color goes into the file. So the real colors are on the screen until it is chosen.
  if (window.EyeDropper) {
    const REAL_COLORS = `${MARK}-real-colors`; // page.js switches everything off while this is there
    const wait = (time) => new Promise((done) => { setTimeout(done, time); });
    let calls = 0;
    let ourOwn = null;
    replace(EyeDropper.prototype, 'open', (real) => async function open(...given) {
      if (!on && !calls) return Reflect.apply(real, this, given);
      calls += 1; // two clicks are two calls, Chrome refuses the second one
      page.setAttribute(REAL_COLORS, '');
      try {
        await wait(50);
        if (page.hasAttribute(MARK)) { // nobody has answered: somebody has removed the extension while this file was open
          ourOwn = page.getAttribute(MARK);
          page.removeAttribute(MARK);
        }
        await wait(650); // Chrome takes its picture of the screen at the start, all has to be painted by then
        return await Reflect.apply(real, this, given);
      } finally {
        calls -= 1;
        if (!calls) {
          page.removeAttribute(REAL_COLORS);
          if (ourOwn) page.setAttribute(MARK, ourOwn);
          ourOwn = null;
        }
      }
    });
  }

  // Paper stays white. Google paints extra pages for the printer after this signal, then the screen can stay as it is.
  // Chrome's own menu prints what is on the screen. Then the cells are painted in their real colors for that moment.
  let googlePrints = false;
  replace(window, 'print', (real) => function print(...given) {
    googlePrints = true;
    try {
      return Reflect.apply(real, this ?? window, given);
    } finally {
      googlePrints = false;
    }
  });
  window.addEventListener('beforeprint', () => {
    on = false;
    if (!googlePrints) paintAgain();
  }, true);
  window.addEventListener('afterprint', () => {
    on = isMarked();
    if (!googlePrints) paintAgain();
  }, true);
})();
