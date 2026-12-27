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
];

export const SHEET_HTML = `<table>
<tr>${cell('House plan 2027', 'font-size:16pt;font-weight:bold;color:#1c4587;')}</tr>
<tr>${['Task', 'Who', 'Until', 'Planned', 'Spent', 'State'].map((text) => cell(text, HEAD)).join('')}</tr>
${ROWS.map(([task, who, until, planned, spent, state], index) => `<tr>${[task, who, until].map((text) => cell(text, index % 2 ? 'background-color:#f3f3f3;' : '')).join('')}${cell(money(planned), `text-align:right;${index % 2 ? 'background-color:#f3f3f3;' : ''}`)}${cell(money(spent), `text-align:right;${spent > planned ? 'color:#cc0000;font-weight:bold;' : spent ? 'color:#38761d;' : 'color:#999999;'}${index % 2 ? 'background-color:#f3f3f3;' : ''}`)}${cell(state, `text-align:center;${STATE[state]}`)}</tr>`).join('\n')}
<tr>${cell('Total', 'background-color:#fff2cc;font-weight:bold;')}${cell('', 'background-color:#fff2cc;')}${cell('', 'background-color:#fff2cc;')}${cell(money(ROWS.reduce((sum, row) => sum + row[3], 0)), 'background-color:#fff2cc;font-weight:bold;text-align:right;')}${cell(money(ROWS.reduce((sum, row) => sum + row[4], 0)), 'background-color:#fff2cc;font-weight:bold;text-align:right;')}${cell('', 'background-color:#fff2cc;')}</tr>
</table>`;

export const DOC_HTML = `<h1 style="color:#1c4587">A week in the mountains</h1>
<p>We leave on <b>Friday evening</b> and come back a week later. The hut has six beds, a small kitchen and <a href="https://example.com">a map of all paths</a>.</p>
<h2 style="color:#38761d">What to bring</h2>
<ul><li>Warm clothes, also in summer</li><li><span style="background-color:#ffff00">Rain jackets, the forecast is not good</span></li><li>Something to read</li></ul>
<table style="border-collapse:collapse"><tr>${['Day', 'Path', 'Hours'].map((text) => cell(text, `border:1px solid #000000;${HEAD}`)).join('')}</tr>
<tr>${cell('Saturday', 'border:1px solid #000000;')}${cell('Around the lake', 'border:1px solid #000000;')}${cell('3', 'border:1px solid #000000;background-color:#d9ead3;')}</tr>
<tr>${cell('Sunday', 'border:1px solid #000000;')}${cell('To the old tower', 'border:1px solid #000000;')}${cell('5', 'border:1px solid #000000;background-color:#fff2cc;')}</tr>
<tr>${cell('Monday', 'border:1px solid #000000;')}${cell('Over the ridge, only when it is dry', 'border:1px solid #000000;')}${cell('8', 'border:1px solid #000000;background-color:#f4cccc;')}</tr></table>
<p style="color:#990000">Please say until Wednesday if you come.</p>`;
