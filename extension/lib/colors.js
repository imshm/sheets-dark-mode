// Every color decision of the extension, and nothing else: no page, no storage, no settings.
// It is a plain script and leaves one name behind, `darkSheetColors`. paint.js takes that away before the page can see it.
//
// Colors are changed in OKLCH, because it counts the way eyes do: l is how light a color looks (0 black, 1 white),
// c is how strong it is, h is which color it is. The hue stays, so a red cell is still a red cell.
(() => {
  const PAPER = 0.235; // what white becomes
  const BRIGHTEST_CELL = 0.47; // no cell is lighter than this, so light text can be read on all of them
  const TEXT = 0.93; // what black text on white becomes
  const LINE = 0.72; // the same for lines, they would shine too much

  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const toLinear = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const toGamma = (value) => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

  /** `#1a2b3c` or `rgba(26, 43, 60, 0.5)`, the two forms a canvas uses. Anything else gives null and is left alone. */
  function parse(color) {
    if (typeof color !== 'string') return null;
    const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(color);
    if (hex) return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16), 1];
    const numbers = /^rgba?\((\d+), ?(\d+), ?(\d+)(?:, ?([\d.]+))?\)$/.exec(color);
    return numbers ? [Number(numbers[1]), Number(numbers[2]), Number(numbers[3]), numbers[4] === undefined ? 1 : Number(numbers[4])] : null;
  }

  const toHex = (rgb) => `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`;

  function toOklch([red, green, blue]) {
    const [r, g, b] = [red, green, blue].map((value) => toLinear(value / 255));
    const long = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const medium = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const short = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const l = 0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short;
    const a = 1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short;
    const bb = 0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short;
    const c = Math.hypot(a, bb);
    return { l, c: c < 0.0004 ? 0 : c, h: Math.atan2(bb, a) };
  }

  function toLinearRgb(l, c, h) {
    const a = c * Math.cos(h);
    const b = c * Math.sin(h);
    const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
      -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
      -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
    ];
  }

  /** A screen cannot show every strong color at every lightness. Then the color gets weaker, the lightness and the hue stay. */
  function toCss(l, c, h, alpha) {
    const shows = (strength) => toLinearRgb(l, strength, h).every((value) => value > -0.0005 && value < 1.0005);
    let strength = c;
    if (!shows(c)) {
      let low = 0;
      let high = c;
      for (let i = 0; i < 14; i += 1) {
        strength = (low + high) / 2;
        if (shows(strength)) low = strength; else high = strength;
      }
      strength = low;
    }
    const rgb = toLinearRgb(l, strength, h).map((value) => Math.round(clamp(toGamma(Math.max(0, value))) * 255));
    return alpha < 1 ? `rgba(${rgb.join(', ')}, ${alpha})` : toHex(rgb);
  }

  /** 1 for yellow, 0 for everything that is far from it. Dark yellow looks brown, so yellow has to stay lighter than the rest. */
  const yellow = (h) => Math.max(0, Math.cos(h - 1.68)) ** 3;

  /**
   * How light a cell gets. Light cells turn dark, and the stronger their color, the more of it stays visible.
   * Dark cells stay as they are. In between it goes over smoothly, so a color scale stays in order.
   */
  function cellLightness({ l, c, h }) {
    const colored = clamp((c - 0.012) / 0.04);
    const kept = Math.max(l, 0.31 * colored); // the darkest reds and blues would disappear on dark paper
    const turned = PAPER + 0.022 * clamp((1 - l) / 0.035) + (1 - l) * 0.56 + c * (0.42 + 0.9 * yellow(h)); // the first step is for pale stripes, they would disappear
    const step = clamp((l - 0.42) / 0.26);
    return Math.min(BRIGHTEST_CELL + 0.035 * yellow(h) * colored, kept + (turned - kept) * step * step * (3 - 2 * step));
  }

  /** Pale colors need more strength to be seen on dark paper, strong ones would shine. What is almost grey becomes grey: Google's white is a little green in some places. */
  const cellStrength = (c) => c * Math.max(0.85, 1.5 - 3.6 * c) * clamp((c - 0.004) / 0.006);

  /** How different two colors look: 0 is the same, 1 is black and white. Yellow on white is different, although both are light. */
  const distance = (one, two) => clamp(Math.hypot(one.l - two.l, 1.6 * (one.c * Math.cos(one.h) - two.c * Math.cos(two.h)), 1.6 * (one.c * Math.sin(one.h) - two.c * Math.sin(two.h))));

  /** How light a text or a line gets on a cell. It keeps its distance to the cell, so hidden text stays hidden. */
  function inkLightness(ink, cell, after, most) {
    const apart = distance(ink, cell);
    if (ink.l > cell.l) return after + (Math.max(ink.l, after) - after) * clamp(apart / 0.24);
    return after + (most - after) * (1 - (1 - apart) ** 2.4) - ink.c * 0.4 * clamp(apart * 3);
  }

  const memory = new Map();
  function remember(key, make) {
    let value = memory.get(key);
    if (value === undefined) {
      if (memory.size >= 6000) memory.clear();
      value = make();
      memory.set(key, value);
    }
    return value;
  }

  const cellOf = (color) => remember(`cell ${color}`, () => {
    const rgba = parse(color);
    if (!rgba) return null;
    const before = toOklch(rgba);
    const after = cellLightness(before);
    return { before, after, css: rgba[3] === 0 ? color : toCss(after, cellStrength(before.c), before.h, rgba[3]) };
  });

  /** The color of a cell, a page or another area. */
  const ground = (color) => (typeof color === 'string' ? cellOf(color)?.css ?? color : color);

  /** The brightness that contrast is counted with, and the contrast itself: 1 is no difference, 21 is black on white. */
  const brightness = (color) => remember(`brightness ${color}`, () => {
    const [r, g, b] = (parse(color) ?? [255, 255, 255]).map((value) => toLinear(value / 255));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  });
  const contrast = (one, two) => {
    const [first, second] = [brightness(one), brightness(two)];
    return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
  };

  function onCell(kind, most) {
    return (color, under = '#ffffff') => {
      if (typeof color !== 'string') return color;
      return remember(`${kind} ${color} ${under}`, () => {
        const rgba = parse(color);
        if (!rgba || rgba[3] === 0) return color;
        const before = toOklch(rgba);
        const cell = cellOf(under) ?? cellOf('#ffffff');
        let l = clamp(inkLightness(before, cell.before, cell.after, most));
        // Dark red on yellow was easy to read, so it has to stay that way.
        const enough = Math.min(contrast(color, under), 4.6);
        let after = toCss(l, before.c, before.h, rgba[3]);
        while (kind === 'text' && l < 0.96 && contrast(after, cell.css) < enough) after = toCss(l += 0.02, before.c, before.h, rgba[3]);
        return after;
      });
    };
  }

  /** The color of a text on a cell that had the color `under`. */
  const ink = onCell('text', TEXT);
  /** The same for a line. */
  const line = onCell('line', LINE);

  const isStrong = ({ l, c }) => c >= 0.06 && l >= 0.45 && l <= 0.9;

  /** The color of a part of a chart: strong colors are fine on dark paper, only dark and pale ones change. */
  const mark = (color) => {
    const cell = typeof color === 'string' ? cellOf(color) : null;
    if (!cell || isStrong(cell.before)) return color;
    return cell.before.l < (cell.before.c < 0.06 ? 0.7 : 0.45) ? ink(color) : cell.css;
  };

  /** The color of a line in a chart: the grid is grey and gets quiet, a line with a color says something, like a bar. But it is thin, so a dark blue one gets lighter. */
  const chartLine = (color) => {
    const cell = typeof color === 'string' ? cellOf(color) : null;
    if (!cell || cell.before.c < 0.06) return line(color);
    return remember(`chart line ${color}`, () => {
      let after = mark(color);
      for (let { l } = look(after); contrast(after, ground('#ffffff')) < 3 && l < 0.9; l += 0.02) after = as(color, l);
      return after;
    });
  };

  /** The color of a small sign on a cell, like a checkbox. */
  const sign = (color, under) => {
    const cell = typeof color === 'string' ? cellOf(color) : null;
    if (!cell) return color;
    const canBeSeen = isStrong(cell.before) && cell.before.l - (cellOf(under) ?? cellOf('#ffffff')).after > 0.2;
    return canBeSeen ? color : ink(color, under);
  };

  /** How different two colors look, from 0 to 1. */
  const apart = (one, two) => remember(`apart ${one} ${two}`, () => {
    const [first, second] = [cellOf(one), cellOf(two)];
    return first && second ? distance(first.before, second.before) : 0;
  });

  /** What the filter in page.css makes out of a color: invert(0.88) hue-rotate(180deg). */
  const turned = (color) => {
    const [r, g, b] = (parse(color) ?? [255, 255, 255]).map((value) => 224.4 - 0.76 * value);
    return toHex([-0.574 * r + 1.43 * g + 0.144 * b, 0.426 * r + 0.43 * g + 0.144 * b, 0.426 * r + 1.43 * g - 0.856 * b].map((value) => Math.round(clamp(value, 0, 255))));
  };

  /**
   * The box for editing a cell can only be turned around as a whole, by that filter. Does this look more like the cell in the dark than
   * the real colors do, and can the text be read? For a dark cell the answer is no, it would get light.
   */
  const canBeTurned = (cell, text) => remember(`turn ${cell} ${text}`, () => {
    const far = (change) => apart(change(cell), ground(cell)) + apart(change(text), ink(text, cell));
    return far(turned) < far((color) => color) && contrast(turned(text), turned(cell)) >= Math.min(3, contrast(text, cell));
  });

  /** The same color, as light as this: 0 is black, 1 is white. */
  const as = (color, lightness) => {
    const rgba = parse(color);
    if (!rgba) return color;
    const { c, h } = toOklch(rgba);
    return toCss(lightness, c, h, rgba[3]);
  };

  /** What a color looks like, with the hue in degrees. */
  const look = (color) => {
    const rgba = parse(color);
    const { l, c, h } = toOklch(rgba);
    return { l, c, h: ((h * 180) / Math.PI + 360) % 360, a: c * Math.cos(h), b: c * Math.sin(h), y: brightness(color) };
  };

  globalThis.darkSheetColors = { ground, ink, line, mark, chartLine, sign, apart, contrast, turned, canBeTurned, as, look, remembered: () => memory.size };
})();
