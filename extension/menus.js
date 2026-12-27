// Most colors of Google's menus are variables, page.css gives those dark values. But some rules have a color written directly in them.
// This script puts a dark copy right behind each of these rules. There it counts exactly when the original counts, and only in dark mode.
(() => {
  const { as, ground, ink, line, look } = globalThis.darkSheetColors;
  const MARK = 'data-dark-mode-for-sheets'; // set by page.js, also used in page.css and paint.js
  const DONE = Symbol.for('dark-mode-for-sheets menus');
  if (window[DONE]) return;
  Object.defineProperty(window, DONE, { value: true });

  const page = document.documentElement;
  const IN_THE_DARK = `:where(html[${MARK}])`; // :where adds no weight, so no rule gets stronger than before
  // Sheets reads the colors in the box for editing a cell and saves them, so nothing in it may change. The bar above the cells looks the same
  // from inside, but Sheets does not read its colors.
  const NOT_IN_A_CELL = ':where(:not(.input-box, .input-box *, .cell-input:not(#t-formula-bar-input *), .cell-input:not(#t-formula-bar-input *) *))';
  // Color palettes, the slide show, paper, the first simple table (paint.js does that), what Google already made dark, and signs that lie on the cells
  const LEAVE_ALONE = /cell-input|rich-text|palette(?!-label)|swatch|punch-viewer|printing-canvas|sketchy|cursor-caret|column-menu-button|overflow-menu-material|\.ritz(?![\w-])|dark|^html|^:root|::selection/i;
  const FIELD = /input|textarea|select|radio|checkbox|button/i;
  const OTHER_MEDIA = /print|prefers-color-scheme|forced-colors|high-contrast/;
  const LINES = ['border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color'];
  // `var(--of-a-field, #5f6368)`: often Google gives such a variable no value, then the color behind it counts. page.css has only the main variables.
  const RESERVE = /var\((--(?!gm3-sys-color|ws-sys-color)[\w-]+), ?(#[\da-f]{3,8}|rgba?\([^()]+\)|white|black)\)/i;
  /** With a variable in `border: 1px solid var(…)`, Chrome says nothing about `border-top-color`. The color stands in the short form then. */
  const shortFormsOf = (property) => (property.startsWith('border-') ? [property.replace('-color', ''), 'border-color', 'border'] : [property.replace('-color', '')]);

  const pen = document.createElement('canvas').getContext('2d');
  /** `white`, `rgb(0, 0, 0)` and all other ways to write a color become the two that colors.js knows. */
  const plain = (value) => {
    if (!value || /var\(|currentcolor|inherit|initial|unset|transparent|color-mix|^canvas|text$|^highlight/i.test(value)) return null;
    pen.fillStyle = '#010203';
    pen.fillStyle = value;
    return pen.fillStyle === '#010203' ? null : pen.fillStyle;
  };
  const alphaOf = (color) => (color.startsWith('rgba') ? Number(color.slice(color.lastIndexOf(',') + 1, -1)) : 1);

  const darkArea = (color) => {
    const { l } = look(color);
    if (l >= 0.6) return ground(color);
    return l < 0.35 && alphaOf(color) <= 0.3 ? color.replace(/\d+, \d+, \d+/, '255, 255, 255') : color; // a shadow on a button becomes a shine
  };
  const darkInk = (color) => (look(color).l < 0.62 ? ink(color) : color);
  const darkLine = (color) => { const { l, c } = look(color); return l >= 0.6 || c < 0.04 ? line(color) : color; };
  /** The main button of a window is dark with white text in Google's colors, page.css makes it light with dark text. Under the mouse and when it is chosen, it gets a little lighter in both. */
  const mainButton = (color) => as(color, Math.min(0.93, 0.79 + 0.5 * (look(color).l - 0.46)));
  /** The edge of an input field says where one can write. It has to be seen also in a window, and windows are a little lighter than the page. */
  const darkEdge = (color) => { const { l, c } = look(color); return l > 0.7 && l < 0.95 && c < 0.04 && alphaOf(color) === 1 ? '#5f6368' : darkLine(color); };

  /** A small picture that stands in the rule itself. A black or grey one gets light, one with several colors stays as it is. */
  function lightPicture(value) {
    const data = /^url\("data:image\/svg\+xml;base64,([\w+/=]+)"\)/.exec(value)?.[1];
    if (!data) return value;
    const svg = atob(data);
    const colors = [...svg.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map(([, color]) => color).filter((color) => color !== 'none');
    if (colors.some((color) => !plain(color) || look(plain(color)).l > 0.65)) return value;
    const complete = colors.length ? svg : svg.replace('<svg', '<svg fill="#000"'); // nothing written means black
    return value.replace(data, btoa(complete.replace(/(fill|stroke)="([^"]+)"/g, (all, kind, color) => (color === 'none' ? all : `${kind}="${ink(plain(color))}"`))));
  }

  /** Google's picture files with all icons: beside the grey and the blue one lies a light one for Google's own dark mode, with every icon at the same place. */
  const lightIcons = (value) => value.replace(/(material_common_sprite\d+)_(?:(?:gm3_)?grey_(?:medium|dark)|blue)\.svg/, '$1_dark_osv.svg');
  const DARK_ICON = /goog-toolbar-button-checked|listpreset/; // a chosen button is light blue in the dark, and the samples of lists are turned around by Google itself
  /** Picture files that have no light version. A filter turns them around. */
  const TURN_AROUND = /dimension-(?:un)?highlighted\.png/;

  /** A light gradient behind a text gets dark. A strong one has white text, that stays. The fields of a color picker and progress bars are no background. */
  const NO_BACKGROUND = /picker|hue|saturation|opacity|progress/i;
  function darkGradient(value) {
    if (!value.includes('gradient(') || value.includes('var(')) return value;
    const COLOR = /rgba?\([^()]+\)|#[\da-f]{3,8}\b|\bwhite\b/gi;
    const all = (value.match(COLOR) ?? []).map(plain);
    return all.length && all.every((color) => color && look(color).l >= 0.75) ? value.replace(COLOR, (color) => ground(plain(color))) : value;
  }

  /** Splits `a, b:is(c, d)` into `a` and `b:is(c, d)`. */
  function selectorsOf(text) {
    const all = [''];
    let depth = 0;
    for (const letter of text) {
      if (letter === '(' || letter === '[') depth += 1;
      if (letter === ')' || letter === ']') depth -= 1;
      if (letter === ',' && depth === 0) all.push(''); else all[all.length - 1] += letter;
    }
    return all.map((one) => one.trim());
  }

  /** `a::before` becomes `html… a:not(…)::before`. */
  function onlyInTheDark(selector) {
    const part = /::|:(?:before|after|first-line|first-letter)\b/.exec(selector.replace(/\([^()]*\)/g, (inside) => '_'.repeat(inside.length)));
    const end = part ? part.index : selector.length;
    return `${IN_THE_DARK} ${selector.slice(0, end) || '*'}${NOT_IN_A_CELL}${selector.slice(end)}`;
  }

  function darkCopyOf({ selectorText, style }) {
    const changes = [];
    const write = (property, value, from = property) => changes.push(`${property}: ${value}${style.getPropertyPriority(from) ? ' !important' : ''}`);
    const change = (property, newColor) => {
      const from = [property, ...shortFormsOf(property)].find((one) => style.getPropertyValue(one)) ?? property;
      const value = style.getPropertyValue(from);
      const [, name, reserve] = (!/color-mix|gradient/.test(value) && RESERVE.exec(value)) || [];
      const before = plain(reserve ?? (from === property ? value : ''));
      if (!before || alphaOf(before) === 0) return before;
      const after = newColor(before);
      if (after !== before) write(property, name ? `var(${name}, ${after})` : after, from);
      return before;
    };
    // In the spelling window, the rules for the mouse and the focus say nothing about the text.
    const isMainButton = /--gm3-sys-color-on-primary\b/.test(style.getPropertyValue('color')) || selectorText.includes('spellcheckslidingdialog-button-change');
    const area = change('background-color', isMainButton ? mainButton : darkArea);
    // A dark or strong button keeps its color, so the text on it stays as well.
    const staysAsItIs = area && alphaOf(area) > 0.5 && look(area).l < 0.6;
    if (!staysAsItIs) {
      for (const property of ['color', 'fill', 'stroke']) change(property, darkInk);
      for (const property of ['background-image', 'content']) {
        const before = style.getPropertyValue(property);
        if (TURN_AROUND.test(before)) write('filter', 'invert(0.72) hue-rotate(180deg) saturate(2)', property);
        let after = DARK_ICON.test(selectorText) ? before : lightIcons(lightPicture(before));
        if (!NO_BACKGROUND.test(selectorText)) after = darkGradient(after);
        if (after !== before) write(property, after);
      }
    }
    for (const property of LINES) change(property, FIELD.test(selectorText) ? darkEdge : darkLine);
    if (!changes.length) return null;
    const selectors = selectorsOf(selectorText).filter((one) => !LEAVE_ALONE.test(one));
    return selectors.length ? `@media screen { ${selectors.map(onlyInTheDark).join(', ')} { ${changes.join('; ')} } }` : null; // paper stays white
  }

  /** From the end to the beginning, so the places of the rules that are still to come do not move. */
  function darken(holder) {
    for (let i = holder.cssRules.length - 1; i >= 0; i -= 1) {
      const rule = holder.cssRules[i];
      try {
        if (rule instanceof CSSStyleRule) {
          const copy = darkCopyOf(rule);
          if (copy) holder.insertRule(copy, i + 1);
        } else if (rule instanceof CSSMediaRule && !OTHER_MEDIA.test(rule.conditionText)) darken(rule);
      } catch { /* a way to write colors or selectors that is new to us: this one rule stays light */ }
    }
  }

  const known = new WeakSet();
  function darkenAll() {
    if (!page.hasAttribute(MARK)) return; // nobody asked for it, so nothing is touched
    for (const sheet of document.styleSheets) {
      if (known.has(sheet) || sheet.ownerNode?.parentElement === page) continue; // the last ones are our own
      known.add(sheet);
      let isReadable = true;
      try {
        isReadable = sheet.cssRules.length > 0;
      } catch {
        isReadable = false; // a style file from another address, Chrome does not let us read it
      }
      if (isReadable) darken(sheet);
    }
  }

  // Style files that come later send the same signal as the first ones.
  document.addEventListener('load', ({ target }) => { if (target instanceof HTMLLinkElement || target instanceof HTMLStyleElement) darkenAll(); }, true);
  new MutationObserver(darkenAll).observe(page, { attributes: true, attributeFilter: [MARK] });
  darkenAll();
})();
