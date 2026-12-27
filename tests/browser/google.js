// Small copies of the pages of Google Sheets and Docs. They paint in the same order and with the same commands as the real ones,
// so the tests need neither the internet nor an account. If Google changes something, `pnpm audit:look` finds it, not these tests.

/** What is painted: position, color, text, color of the text. */
export const CELLS = [
  { name: 'plain', at: [0, 0], cell: '#ffffff', text: '#000000' },
  { name: 'navy header', at: [1, 0], cell: '#1c4587', text: '#ffffff' },
  { name: 'yellow', at: [2, 0], cell: '#ffd966', text: '#000000' },
  { name: 'pale green', at: [0, 1], cell: '#d9ead3', text: '#38761d' },
  { name: 'hidden', at: [1, 1], cell: '#ffffff', text: '#ffffff' },
  { name: 'red text', at: [2, 1], cell: '#ffffff', text: '#ff0000' },
];
export const [WIDTH, HEIGHT] = [120, 40];

/** Small pictures the way Google writes them into its style rules. */
const picture = (colors) => `url("data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20">${colors.map((color, index) => `<path ${color ? `fill="${color}" ` : ''}d="M${10 * index} 0h10v20h-10z"/>`).join('')}</svg>`).toString('base64')}")`;

export const sheet = `<!doctype html><html><head><title>A sheet</title><style>
  body { margin: 0; background: #fff; }
  /* Google's own dark colors, they are in every page but nobody can switch them on */
  .docsDarkMode { --from-google: yes; --gm3-sys-color-surface: #131314; --gm3-sys-color-on-surface: #e3e3e3; --gm3-sys-color-surface-container-low: #1b1b1b; --gm3-sys-color-primary: #a8c7fa; --gm3-sys-color-secondary-container: #004a77; }
  .panel { background: var(--gm3-sys-color-surface, #fff); color: var(--gm3-sys-color-on-surface, #1f1f1f); }
  #docs-chrome { height: 40px; background: var(--gm3-sys-color-surface-container-low, #f8fafd); color: var(--gm3-sys-color-on-surface, #1f1f1f); }
  .cell-input { width: 100px; height: 20px; outline: none; background-color: var(--gm3-sys-color-surface, #fff); }
  #t-formula-bar-input .cell-input { color: var(--gm3-sys-color-on-surface, #1f1f1f); }
  /* fixed colors, like in the older windows of Google */
  .old-window { background: #fff; color: rgba(0, 0, 0, .54); border: 1px solid #dadada; }
  .old-window .title, .old-window .name:not(.is-new, .is-big) { color: #333 !important; }
  .old-window .button { background-color: #1a73e8; color: #fff; }
  .old-window .hover { background-color: rgba(0, 0, 0, .08); }
  .title.stronger { color: rgb(204, 0, 0); }
  .main-button { background-color: var(--gm3-sys-color-tertiary, #146c2e); color: var(--gm3-sys-color-on-primary, #fff); }
  .main-button.under-the-mouse { background-color: rgb(25, 134, 57); color: var(--gm3-sys-color-on-primary, #fff); }
  .main-button.chosen { background-color: rgb(79, 158, 103); color: var(--gm3-sys-color-on-primary, #fff); }
  #docs-spellcheckslidingdialog-button-change { background: var(--gm3-sys-color-tertiary, #146c2e); color: var(--gm3-sys-color-on-primary, #fff); }
  #docs-spellcheckslidingdialog-button-change.jfk-button-hover { background: rgb(25, 134, 57); }
  .ritzImportFileDialog { color: rgb(57, 57, 57); }
  .help-me-write { background: linear-gradient(90deg, rgb(211, 227, 253), rgb(132, 196, 255)); }
  .org-chart { background: -webkit-gradient(linear, 0% 0%, 0% 100%, from(rgb(237, 247, 255)), to(rgb(205, 231, 238))); }
  .shining { background: linear-gradient(90deg, rgb(33, 123, 254), rgb(172, 135, 235)); }
  .color-picker-saturation { background: linear-gradient(90deg, rgb(255, 255, 255), transparent); }
  /* a variable without a value, and the color that counts then */
  .people { background: var(--people-background,#fff); color: var(--people-ink,#5f6368); border: 1px solid var(--people-line,#dadce0); --given: rgb(204, 0, 0); }
  .people .chosen { background-color: var(--people-chosen,#1a73e8); color: var(--people-on-chosen,#fff); }
  .people .given { color: var(--given,#5f6368); }
  .old-window .jfk-textinput { border: 1px solid #d9d9d9; }
  .default-formula-text-color { color: rgb(0, 0, 0); }
  .number { color: rgb(17, 87, 206); }
  .icon { position: absolute; top: 420px; width: 20px; height: 20px; }
  .icon.black { left: 0; background: ${picture([''])} no-repeat; }
  .icon.grey::after { content: ${picture(['#5f6368'])}; }
  .icon.grey { left: 40px; }
  .icon.colorful { left: 80px; background: ${picture(['#1a73e8', '#ffffff'])} no-repeat; }
  .icon.colorswatch { left: 120px; background: ${picture([''])} no-repeat, #fff2cc; }
  .title { color: #111; }
  .cell-input.fixed { color: #000; background-color: #fff; }
  /* the frame around the box for editing a cell */
  .input-box { position: absolute; left: 300px; top: 300px; padding: 4px; border: 2px solid rgb(50, 113, 234); }
  .docs-gm .input-box { border: 2px solid var(--gm3-sys-color-primary, #0b57d0); outline: 2px solid var(--gm3-sys-color-inverse-primary, #a8c7fa); }
  body { color: var(--gm3-sys-color-on-surface, #1f1f1f); }
  a:link { color: #15c; }
  .waffle-rich-text-link, a.waffle-rich-text-link { color: rgb(17, 85, 204); }
  .smart { color: var(--gm3-sys-color-primary, #0b57d0); background: var(--gm3-sys-color-secondary-container, #c2e7ff); border: 1px solid #dadada; }
  .smart::before { content: "x"; color: #444; }
  .colorswatch { background-color: #fff2cc; }
  @media print { .old-window { background: #fefefe; } }
</style></head>
<body class="docs-gm">
  <div id="docs-chrome">File Edit View</div>
  <div id="t-formula-bar-input"><div class="cell-input"><span class="default-formula-text-color" id="formula">=SUM(A1, </span><span class="number" id="formula-number">2</span>)</div></div>
  <div id="waffle-grid-container"><style>.ritz .waffle a { color: inherit; } .ritz .waffle .s0 { background-color: #ffffff; color: #000000; } .ritz .waffle .s1 { background-color: #ffd966; color: #000000; border-bottom: 1px solid #000000; }</style>
    <div class="ritz"><table class="waffle"><tr><td class="s0">A</td><td class="s1">B</td></tr></table></div></div>
  <canvas id="grid" width="400" height="120"></canvas>
  <div class="waffle-objwrap-gvizchart"><canvas id="chart" width="100" height="60"></canvas></div>
  <div class="old-window"><p class="title">Title</p><p class="name">Name</p><p class="button">OK</p><p class="hover">Row</p><p class="jfk-textinput">Field</p></div><p class="panel">Panel</p><p><b class="main-button">Done</b> <b class="main-button under-the-mouse">Done</b> <b class="main-button chosen">Done</b> <b id="docs-spellcheckslidingdialog-button-change" class="jfk-button-hover">Change</b> <i class="ritzImportFileDialog">Import</i> <i class="help-me-write">Help</i> <i class="org-chart">Asha</i> <i class="shining">New</i> <i class="color-picker-saturation">x</i></p><div class="people">Asha <b class="chosen">Ben</b> <i class="given">Chen</i></div><i class="icon black"></i><i class="icon grey"></i><i class="icon colorful"></i><i class="icon colorswatch"></i><p class="title stronger">Late</p><i class="colorswatch">x</i>
  <div class="input-box" id="frame" style="color: rgb(0, 0, 0); background-color: rgb(255, 255, 255)"><div class="cell-input fixed" id="waffle-rich-text-editor" contenteditable style="color: rgb(0, 0, 0)">text <a href="https://example.com" class="waffle-rich-text-link">link</a> <a href="https://example.com" id="plain-link">link</a> <b>bold</b> <span class="smart">chip</span> <span class="default-formula-text-color">=1</span> <span class="number">2</span></div></div>
  <div class="cell-input" id="closed-editor">closed <span class="smart">chip</span></div>
  <p><a href="https://example.com" id="link-in-a-window">link</a></p>
  <script>
    const cells = ${JSON.stringify(CELLS)};
    const context = document.getElementById('grid').getContext('2d');
    window.painted = 0;
    function paint() {
      window.painted += 1;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, 400, 120);
      for (const { at: [x, y], cell } of cells) if (cell !== '#ffffff') { context.fillStyle = cell; context.fillRect(x * ${WIDTH}, y * ${HEIGHT}, ${WIDTH}, ${HEIGHT}); }
      context.strokeStyle = 'rgba(31, 31, 31, 0.133)';
      const lines = new Path2D(); lines.moveTo(0, 100.5); lines.lineTo(400, 100.5); context.stroke(lines);
      context.font = 'bold 30px Arial';
      for (const { at: [x, y], text } of cells) { context.fillStyle = text; context.fillText('███', x * ${WIDTH} + 10, y * ${HEIGHT} + 32); }
      window.stylesAfter = [context.fillStyle, context.strokeStyle];
    }
    function paintChart() {
      const chart = document.getElementById('chart').getContext('2d');
      chart.clearRect(0, 0, 100, 60);
      chart.fillStyle = '#ffffff'; chart.fillRect(0, 0, 100, 60);
      chart.fillStyle = '#4285f4'; chart.fillRect(10, 10, 20, 50);
    }
    paint();
    paintChart();
    window.googlePrints = () => { document.body.insertAdjacentHTML('beforeend', '<div class="printing-canvas-container"></div>'); window.print(); };
    // Google paints again only when the size is really different.
    let height = document.documentElement.clientHeight;
    addEventListener('resize', () => { const now = document.documentElement.clientHeight; if (now !== height) { height = now; paint(); } });
  </script>
</body></html>`;

export const plain = '<!doctype html><html><head><title>Another page</title></head><body class="docs-gm"><canvas id="grid" width="50" height="50"></canvas><script>const c = document.getElementById("grid").getContext("2d"); c.fillStyle = "#ffffff"; c.fillRect(0, 0, 50, 50);</script></body></html>';
