// Most colors of Google's menus are variables, page.css gives those dark values. But some rules have a color written directly in them.
// This script puts a dark copy right behind each of these rules. There it counts exactly when the original counts, and only in dark mode.
(() => {
  const { ground, ink, line, look } = globalThis.darkSheetColors;
  const MARK = 'data-dark-mode-for-sheets'; // set by page.js, also used in page.css and paint.js
  const DONE = Symbol.for('dark-mode-for-sheets menus');
  if (window[DONE]) return;
  Object.defineProperty(window, DONE, { value: true });

  const page = document.documentElement;
  const IN_THE_DARK = `:where(html[${MARK}])`; // :where adds no weight, so no rule gets stronger than before
  // Sheets reads the colors in the box for editing a cell and saves them, so nothing in it may change.
  const NOT_IN_A_CELL = ':where(:not(.cell-input, .cell-input *))';
  // Color palettes, the slide show, paper, the first simple table (paint.js does that), and what Google already made dark
  const LEAVE_ALONE = /cell-input|rich-text|palette|swatch|punch-viewer|printing-canvas|sketchy|cursor-caret|\.ritz|dark|^html|^:root|::selection/i;
  const OTHER_MEDIA = /print|prefers-color-scheme|forced-colors|high-contrast/;
  const LINES = ['border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color'];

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
    const change = (property, newColor) => {
      const before = plain(style.getPropertyValue(property));
      if (!before || alphaOf(before) === 0) return before;
      const after = newColor(before);
      if (after !== before) changes.push(`${property}: ${after}${style.getPropertyPriority(property) ? ' !important' : ''}`);
      return before;
    };
    const area = change('background-color', darkArea);
    // A dark or strong button keeps its color, so the text on it stays as well.
    const staysAsItIs = area && alphaOf(area) > 0.5 && look(area).l < 0.6;
    if (!staysAsItIs) for (const property of ['color', 'fill', 'stroke']) change(property, darkInk);
    for (const property of LINES) change(property, darkLine);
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
