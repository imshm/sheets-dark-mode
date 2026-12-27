// The content of our own example files in every language, for the tests on real pages and for the pictures of the store.
// It is pasted into an empty sheet and an empty document, the way a person would paste a table from another program.
// The words are in texts/<language>.json. In them *…* is bold or yellow, and […] is a link.
import { readFileSync } from 'node:fs';

/** Like the names of the folders in _locales, only Portuguese is shorter. */
export const LANGUAGES = ['en', 'hi', 'es', 'pt', 'de', 'fr'];
export const textsOf = (language) => JSON.parse(readFileSync(new URL(`texts/${language}.json`, import.meta.url), 'utf8'));

const cell = (text, style = '') => `<td style="padding:2px 6px;font-family:Arial;font-size:10pt;${style}">${text}</td>`;
const table = (rows) => `<table>${rows.map((cells) => `<tr>${cells.join('')}</tr>`).join('\n')}</table>`;

const HEAD = 'background-color:#1c4587;color:#ffffff;font-weight:bold;';
const STATE = { done: 'background-color:#b7e1cd;color:#0b5c33;', work: 'background-color:#ffe599;color:#7f6000;', late: 'background-color:#f4c7c3;color:#990000;font-weight:bold;', planned: 'background-color:#c9daf8;color:#1c4587;' };
/** Who does it, what was planned, what was spent, and how far it is. The names of the tasks are in the texts. */
const ROWS = [
  [0, 320, 298, 'done'], [1, 180, 214, 'late'], [2, 1450, 1390, 'done'], [0, 760, 410, 'work'], [3, 240, 0, 'planned'], [1, 980, 1105, 'late'], [2, 5200, 2600, 'work'],
  [3, 640, 0, 'planned'], [0, 90, 72, 'done'], [1, 1250, 1490, 'late'], [2, 870, 420, 'work'], [3, 2300, 1900, 'done'], [0, 1800, 0, 'planned'],
];
/** The rows of the first and the last task. */
export const FIRST_TO_LAST = [3, 2 + ROWS.length];
/** How wide the columns are. Together they are always the same, the chart stands beside them. */
export const WIDTHS = { en: [140, 70, 70, 80, 80, 90, 50], hi: [140, 65, 75, 75, 75, 80, 70], es: [135, 65, 65, 80, 80, 90, 65], pt: [145, 60, 60, 75, 75, 110, 55], de: [125, 60, 70, 75, 95, 90, 65], fr: [140, 60, 70, 75, 85, 90, 60] };

export function exampleOf(language) {
  const { sheet, doc } = textsOf(language);
  // Our files count like in the USA and read 1.450 as a small number. The other languages write 1450, that is right everywhere.
  const money = (value) => (['en', 'hi'].includes(language) ? value.toLocaleString('en-US') : String(value));
  const total = (column) => money(ROWS.reduce((sum, row) => sum + row[column], 0));
  const plan = [
    [cell(sheet.title, 'font-size:16pt;font-weight:bold;color:#1c4587;')],
    sheet.columns.map((text) => cell(text, HEAD)),
    ...ROWS.map(([who, planned, spent, state], index) => {
      const stripe = index % 2 ? 'background-color:#f3f3f3;' : '';
      const spentStyle = spent > planned ? 'color:#cc0000;font-weight:bold;' : spent ? 'color:#38761d;' : 'color:#999999;';
      // A day in another language has to stay a text, or "12 jan" becomes "12 Jan". For that people type ' in front of it.
      const day = cell(`${language === 'en' ? '' : "'"}${sheet.dates[index]}`, `text-align:right;${stripe}`);
      return [cell(sheet.tasks[index], stripe), cell(sheet.people[who], stripe), day, cell(money(planned), `text-align:right;${stripe}`), cell(money(spent), `text-align:right;${spentStyle}${stripe}`), cell(sheet.states[state], `text-align:center;${STATE[state]}`)];
    }),
  ];
  const sum = [sheet.total, '', '', total(1), total(2), ''].map((text, index) => cell(text, `background-color:#fff2cc;font-weight:bold;${index > 2 ? 'text-align:right;' : ''}`));
  const marked = (text) => text.replace(/\*([^*]+)\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]/g, '<a href="https://example.com">$1</a>');
  const framed = (text, style = '') => cell(text, `border:1px solid #000000;${style}`);
  return {
    sheet: table([...plan, sum]),
    /** The three columns for the chart. */
    forTheChart: table(plan.slice(1).map((cells) => [cells[0], cells[3], cells[4]])),
    paid: `<b style="background-color:#1c4587;color:#ffffff;font-family:Arial;font-size:10pt">${sheet.paid}</b>`,
    doc: `<h1 style="color:#1c4587">${doc.title}</h1>
<p>${marked(doc.intro)}</p>
<h2 style="color:#38761d">${doc.bringTitle}</h2>
<ul>${doc.bring.map((text, index) => `<li>${index === 1 ? `<span style="background-color:#ffff00">${text}</span>` : text}</li>`).join('')}</ul>
<table style="border-collapse:collapse"><colgroup><col width="120"><col width="300"><col width="90"></colgroup><tr>${doc.columns.map((text) => framed(text, HEAD)).join('')}</tr>
${doc.days.map(([day, path], index) => `<tr>${framed(day)}${framed(path)}${framed([3, 5, 8][index], `background-color:${['#d9ead3', '#fff2cc', '#f4cccc'][index]};`)}</tr>`).join('\n')}</table>
<p style="color:#990000">${doc.end}</p>`,
  };
}

/** The English one is also what the tests on real pages work with. */
export const { sheet: SHEET_HTML, doc: DOC_HTML } = exampleOf('en');
