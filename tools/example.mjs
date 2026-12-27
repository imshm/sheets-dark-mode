// The content of our own example files, for the tests on real pages and for the pictures of the store.
// It is pasted into an empty sheet and an empty document, the way a person would paste a table from another program.
const money = (value) => value.toLocaleString('en-US');
const cell = (text, style = '', tag = 'td') => `<${tag} style="padding:2px 6px;font-family:Arial;font-size:10pt;${style}">${text}</${tag}>`;

const HEAD = 'background-color:#1c4587;color:#ffffff;font-weight:bold;';
const STATE = { Done: 'background-color:#b7e1cd;color:#0b5c33;', 'In work': 'background-color:#ffe599;color:#7f6000;', Late: 'background-color:#f4c7c3;color:#990000;font-weight:bold;', Planned: 'background-color:#c9daf8;color:#1c4587;' };
const ROWS = [
  ['Paint the kitchen', 'Asha', 'Jan 12', 320, 298, 'Done'],
  ['New lamps', 'Ben', 'Jan 20', 180, 214, 'Late'],
  ['Repair the roof', 'Chen', 'Feb 3', 1450, 1390, 'Done'],
  ['Garden fence', 'Asha', 'Feb 18', 760, 410, 'In work'],
  ['Bookshelf', 'Dina', 'Mar 2', 240, 0, 'Planned'],
  ['Bathroom tiles', 'Ben', 'Mar 15', 980, 1105, 'Late'],
  ['Solar panels', 'Chen', 'Apr 8', 5200, 2600, 'In work'],
  ['Front door', 'Dina', 'Apr 22', 640, 0, 'Planned'],
  ['Smoke alarms', 'Asha', 'May 4', 90, 72, 'Done'],
  ['New carpet', 'Ben', 'May 18', 1250, 1490, 'Late'],
  ['Attic window', 'Chen', 'Jun 8', 870, 420, 'In work'],
  ['Water pipes', 'Dina', 'Jul 1', 2300, 1900, 'Done'],
  ['Garden shed', 'Asha', 'Aug 15', 1800, 0, 'Planned'],
];
const total = (column) => money(ROWS.reduce((sum, row) => sum + row[column], 0));

const table = (rows) => `<table>${rows.map((cells) => `<tr>${cells.join('')}</tr>`).join('\n')}</table>`;
const PLAN = [
  [cell('House plan 2027', 'font-size:16pt;font-weight:bold;color:#1c4587;')],
  ['Task', 'Who', 'Until', 'Planned', 'Spent', 'State'].map((text) => cell(text, HEAD)),
  ...ROWS.map(([task, who, until, planned, spent, state], index) => {
    const stripe = index % 2 ? 'background-color:#f3f3f3;' : '';
    const spentStyle = spent > planned ? 'color:#cc0000;font-weight:bold;' : spent ? 'color:#38761d;' : 'color:#999999;';
    return [...[task, who, until].map((text) => cell(text, stripe)), cell(money(planned), `text-align:right;${stripe}`), cell(money(spent), `text-align:right;${spentStyle}${stripe}`), cell(state, `text-align:center;${STATE[state]}`)];
  }),
];
const SUM = ['Total', '', '', total(3), total(4), ''].map((text, index) => cell(text, `background-color:#fff2cc;font-weight:bold;${index > 2 ? 'text-align:right;' : ''}`));
export const SHEET_HTML = table([...PLAN, SUM]);
/** The three columns for the chart. */
export const FOR_THE_CHART_HTML = table(PLAN.slice(1).map((cells) => [cells[0], cells[3], cells[4]]));
export const FIRST_TO_LAST = [3, PLAN.length];

export const DOC_HTML = `<h1 style="color:#1c4587">A week in the mountains</h1>
<p>We leave on <b>Friday evening</b> and come back a week later. The hut has six beds, a small kitchen and <a href="https://example.com">a map of all paths</a>.</p>
<h2 style="color:#38761d">What to bring</h2>
<ul><li>Warm clothes, also in summer</li><li><span style="background-color:#ffff00">Rain jackets, the forecast is not good</span></li><li>Something to read</li></ul>
<table style="border-collapse:collapse"><colgroup><col width="120"><col width="300"><col width="90"></colgroup><tr>${['Day', 'Path', 'Hours'].map((text) => cell(text, `border:1px solid #000000;${HEAD}`)).join('')}</tr>
<tr>${cell('Saturday', 'border:1px solid #000000;')}${cell('Around the lake', 'border:1px solid #000000;')}${cell('3', 'border:1px solid #000000;background-color:#d9ead3;')}</tr>
<tr>${cell('Sunday', 'border:1px solid #000000;')}${cell('To the old tower', 'border:1px solid #000000;')}${cell('5', 'border:1px solid #000000;background-color:#fff2cc;')}</tr>
<tr>${cell('Monday', 'border:1px solid #000000;')}${cell('Over the ridge, only when it is dry', 'border:1px solid #000000;')}${cell('8', 'border:1px solid #000000;background-color:#f4cccc;')}</tr></table>
<p style="color:#990000">Please say until Wednesday if you come.</p>`;
