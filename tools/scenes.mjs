// Everything that can be opened in the three programs, for audit.mjs. A scene opens one menu, window or panel. It is closed again with Escape.
import { DOC_HTML, SHEET_HTML } from './example.mjs';

const wait = (page, time) => page.waitForTimeout(time);
export const all = (...steps) => async (page) => { for (const step of steps) await step(page); };
export const click = (selector) => async (page) => { await page.locator(selector).locator('visible=true').first().click({ force: true }); await wait(page, 700); };
export const words = (text) => async (page) => { await page.getByText(text, { exact: true }).locator('visible=true').first().click(); await wait(page, 700); };
export const press = (keys) => async (page) => { await page.keyboard.press(keys); await wait(page, 700); };
export const type = (text) => async (page) => { await page.keyboard.type(text); await wait(page, 900); };
export const point = (x, y, button = 'left', clickCount = 1) => async (page) => { await page.mouse.click(x, y, { button, clickCount }); await wait(page, 600); };
const over = (x, y) => async (page) => { await page.mouse.move(x - 3, y); await page.mouse.move(x, y, { steps: 4 }); await wait(page, 1100); };
export const tab = async (page) => { await page.locator('.docs-sheet-active-tab').click({ button: 'right' }); await wait(page, 500); };

const menu = (name) => async (page) => { await page.locator('#docs-menubar .menu-button', { hasText: new RegExp(`^${name}$`) }).click({ force: true }); await wait(page, 350); };
const item = (text) => async (page) => { await page.locator('.goog-menuitem:visible', { hasText: text }).last().click({ force: true }); await wait(page, 700); };
/** An entry of a menu, or of a menu in a menu. */
export const entry = (name, ...texts) => all(menu(name), ...texts.map(item), (page) => wait(page, 1300));
const menus = (...names) => Object.fromEntries(names.map((name) => [`menu ${name}`, menu(name)]));

/** Sheets: jumps to a cell. */
export const cell = (name) => async (page) => { await page.click('#t-name-box'); await page.keyboard.type(name); await page.keyboard.press('Enter'); await wait(page, 250); };
/** Copying and pasting happens only inside of the page. The clipboard of this computer belongs to the person who sits in front of it. */
export const paste = (html) => async (page) => {
  await page.evaluate((given) => {
    // In Docs everything is written into a small frame that nobody sees.
    const { contentWindow: inside = window } = document.activeElement;
    const data = new inside.DataTransfer();
    data.setData('text/html', given);
    data.setData('text/plain', 'x');
    inside.document.activeElement.dispatchEvent(new inside.ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
  }, html);
  await wait(page, 1200);
};

const openFilter = async (page) => {
  await page.getByText('Dismiss').first().click({ timeout: 1200 }).catch(() => {});
  const [left, top] = await page.evaluate(() => { const box = [...document.querySelectorAll('canvas')].find((one) => one.width > 600).getBoundingClientRect(); return [box.left, box.top]; });
  await page.mouse.click(left + 46 + 121 * 5 - 14, top + 50); // the sign in the cell "Major"
};

/** Files that everybody can read, see google.mjs. */
export const READING = {
  spreadsheets: {
    'nothing open': async () => {}, ...menus('File', 'Edit', 'View', 'Data', 'Tools', 'Help'),
    'column stats': entry('Data', 'Column stats'), 'protected ranges': entry('Data', 'Protect sheets'), 'named ranges': entry('Data', 'Named ranges'), 'filter view': all(entry('Data', 'Create filter view'), openFilter),
    'print': all(click('#t-print'), (page) => wait(page, 3000)), 'accessibility': entry('Tools', 'Accessibility'), 'find and replace': entry('Edit', 'Find and replace'),
    'right click on a cell': point(420, 420, 'right'), 'zoom list': click('#t-zoom'), 'list of sheets': click('.docs-sheet-all-button'), 'find': press('ControlOrMeta+f'), 'shortcuts': press('ControlOrMeta+/'),
  },
  document: {
    'nothing open': async () => {}, ...menus('File', 'Edit', 'View', 'Tools', 'Help'),
    'details': entry('File', 'Details'), 'right click on the page': point(640, 300, 'right'), 'find': press('ControlOrMeta+f'), 'word count': press('ControlOrMeta+Shift+c'), 'shortcuts': press('ControlOrMeta+/'),
  },
  presentation: {
    'nothing open': async () => {}, ...menus('File', 'Edit', 'View', 'Help'),
    'right click on the slide': point(700, 420, 'right'), 'right click in the list': point(120, 200, 'right'), 'grid view': click('#filmstrip-controls [aria-label*="Grid"], #grid-view-toggle'), 'shortcuts': press('ControlOrMeta+/'),
  },
};

/** Our own test files, where everything may be changed. The names of the menus are British English there. */
export const EDITING = {
  spreadsheets: {
    'text colour': all(cell('B3'), click('#t-text-color')), 'fill colour': all(cell('F3'), click('#t-cell-color')), 'custom colour': all(cell('F3'), click('#t-cell-color'), click('.docs-customcolorpalette-add-custom-color-button')),
    'borders': all(cell('B3'), click('#t-border')), 'borders, under the mouse': all(cell('B3'), click('#t-border'), over(870, 126)), 'align': all(cell('B3'), click('#t-align')), 'wrapping': all(cell('B3'), click('#t-textwrap')), 'rotation': all(cell('B3'), click('#t-text-rotation')), 'fonts': click('#docs-font-family'), 'font sizes': click('#fontSizeSelect'), 'more formats': click('#t-num-fmt-other'), 'more buttons': click('#docs-toolbar-overflow-button, [aria-label="More"]'),
    'insert link': all(cell('A3'), press('ControlOrMeta+k')), 'insert comment': all(cell('B4'), press('ControlOrMeta+Alt+m')), ...menus('Insert', 'Format', 'Data', 'Extensions'), 'functions': entry('Insert', 'Function'), 'number formats': entry('Format', 'Number'), 'smart chips': entry('Insert', 'Smart chips'),
    'right click on a cell': point(200, 249, 'right'), 'right click on a column': point(200, 153, 'right'), 'right click on a row': point(20, 249, 'right'), 'right click on a tab': tab, 'tab colour': all(tab, item('Change colour')),
    'find and replace': press('ControlOrMeta+Shift+h'), 'conditional formatting': all(cell('E3'), entry('Format', 'Conditional formatting')), 'colour scale': all(cell('D3'), entry('Format', 'Conditional formatting'), words('Colour scale')), 'styles for formatting': all(cell('E4'), entry('Format', 'Conditional formatting'), click('#waffle-conditionalformat-boolean-format-button')), 'styles for scales': all(cell('D4'), entry('Format', 'Conditional formatting'), words('Colour scale'), click('#waffle-conditionalformat-gradient-format-button')),
    'data validation': all(cell('H3'), entry('Data', 'Data validation'), words('Add rule')), 'chip colour': all(cell('H4'), entry('Insert', 'Drop-down'), click('.waffle-datavalidation-dropdown-item-color-picker, [aria-label*="olour"][role="button"]')), 'drop-down': all(cell('H5'), entry('Insert', 'Drop-down')), 'named ranges': all(cell('A3'), entry('Data', 'Named ranges'), words('Add a range')), 'protected ranges': all(cell('A3'), entry('Data', 'Protect sheets'), words('Add a sheet or range')), 'alternating colours': all(cell('A3'), entry('Format', 'Alternating colours')),
    'pivot table': all(cell('A3'), entry('Insert', 'Pivot table')), 'chart, setup': all(cell('A2'), entry('Insert', 'Chart')), 'chart, customise': all(cell('D3'), entry('Insert', 'Chart'), words('Customise'), words('Chart style')), 'chart types': all(cell('D3'), entry('Insert', 'Chart'), click('.docs-charts-editor-charttype-select-icon')), 'chart, series': all(cell('D3'), entry('Insert', 'Chart'), words('Customise'), words('Series')),
    'rating': all(cell('H7'), entry('Insert', 'Smart chips', 'Rating')), 'tick box': all(cell('H8'), entry('Insert', 'Tick box')), 'note': all(cell('B6'), entry('Insert', 'Note')), 'formula, help': all(cell('H9'), type('=SUM(D3:D10, E3:E10')), 'formula, list': all(cell('H9'), type('=VL')), 'formula in the bar': all(cell('H9'), type('=IF(A3="x", 1, TRUE)')), 'error': all(cell('H10'), type('=1/0'), press('Enter'), over(800, 376)),
    'table': all(cell('A3'), entry('Format', 'Convert to table')), 'slicer': all(cell('A3'), entry('Data', 'Add a slicer')), 'filter': all(cell('A2'), entry('Data', 'Create a filter'), point(638, 208)), 'remove duplicates': all(cell('A3'), entry('Data', 'Data clean-up', 'Remove duplicates')), 'column stats': all(cell('D3'), entry('Data', 'Column stats')),
    'spelling': entry('Tools', 'Spelling', 'Spell check'), 'settings': entry('File', 'Settings'), 'date picker': point(300, 249, 'left', 2), 'group by': all(cell('A3'), entry('Data', 'Create group by view')), 'split text': all(cell('A3'), entry('Data', 'Split text')), 'a cell in work': all(cell('F4'), press('F2')), 'theme': entry('Format', 'Theme'), 'after pasting': all(cell('H12'), paste('<b style="color:red">x</b>'), click('.waffle-paste-control, [aria-label*="aste"][role="button"]')),
  },
};

/** Places in our example document. */
const WORD = [545, 335];
const LINK = [478, 355];
const IN_THE_TABLE = [620, 544];
const word = point(...WORD, 'left', 2);
EDITING.document = {
  'styles': click('#headingStyleSelect'), 'fonts': click('#docs-font-family'), 'text colour': all(word, click('#textColorButton')), 'highlight colour': all(word, click('#bgColorButton')), 'align': click('#alignButton'), 'line spacing': click('#lineSpacingMenuButton'), 'zoom': click('#zoomSelect'), 'mode': click('#docs-toolbar-mode-switcher'),
  'bullets': click('#bulletedListPresetMenuButton'), 'numbers': click('#numberedListPresetMenuButton'), 'checklists': click('#checklistPresetMenuButton'), 'more buttons': click('#moreButton, #docs-toolbar-overflow-button, [aria-label="More"]'),
  ...menus('Edit', 'Insert', 'Format', 'Tools', 'Extensions'), 'insert table': entry('Insert', 'Table'), 'building blocks': entry('Insert', 'Building blocks'), 'smart chips': entry('Insert', 'Smart chips'), 'page elements': entry('Insert', 'Page elements'), 'paragraph styles': entry('Format', 'Paragraph styles'),
  'special characters': entry('Insert', 'Symbols', 'Special characters'), 'emoji': entry('Insert', 'Symbols', 'Emoji'), 'equation': entry('Insert', 'Equation'),
  'link': all(point(...LINK), over(LINK[0] + 4, LINK[1])), 'insert link': all(word, press('ControlOrMeta+k')), 'insert comment': all(word, press('ControlOrMeta+Alt+m')), 'a comment': all(word, press('ControlOrMeta+Alt+m'), type('Is this right?'), press('ControlOrMeta+Enter')),
  'right click on a word': all(word, point(...WORD, 'right')), 'right click in the table': point(...IN_THE_TABLE, 'right'), 'table options': all(point(...IN_THE_TABLE, 'right'), item('Table options'), (page) => wait(page, 1300)),
  'page setup': entry('File', 'Page setup'), 'columns': entry('Format', 'Columns', 'More options'), 'headers and footers': entry('Format', 'Headers and footers'), 'page numbers': entry('Format', 'Page numbers'), 'borders and shading': entry('Format', 'Paragraph styles', 'Borders and shading'), 'preferences': entry('Tools', 'Preferences'), 'line numbers': entry('Tools', 'Line numbers'),
  'find and replace': press('ControlOrMeta+Shift+h'), 'spelling': entry('Tools', 'Spelling and grammar', 'Spelling and grammar check'), 'dictionary': all(word, entry('Tools', 'Dictionary')), 'citations': entry('Tools', 'Citations'), 'linked objects': entry('Tools', 'Linked objects'), 'accessibility': entry('Tools', 'Accessibility'),
  'the @ menu': all(press('ControlOrMeta+End'), press('Enter'), type('@')), 'a suggestion': all(press('ControlOrMeta+Alt+Shift+x'), press('ControlOrMeta+End'), type(' Or later?')), 'a footnote': all(word, press('ControlOrMeta+Alt+f'), type('See the map.')), 'menu of a document tab': click('.chapter-item-label-and-buttons-container-selected [aria-label="Tab options"]'),
};

/** The box with the title is chosen, or somebody writes in it. */
const TITLE = [747, 380];
const chosen = all(point(...TITLE), press('Escape'));
const written = point(...TITLE, 'left', 2);
EDITING.presentation = {
  'nothing open': async () => {}, ...menus('File', 'Edit', 'View', 'Insert', 'Format', 'Slide', 'Arrange', 'Tools', 'Extensions'), 'menu Format with a text': all(chosen, menu('Format')), 'menu Arrange with a box': all(chosen, menu('Arrange')),
  'new slide with layout': click('#newSlideMenuButton'), 'zoom': click('#zoomSelect'), 'shapes': all(click('#shapeButton'), item('Shapes')), 'lines': click('#lineMenuButton'), 'background': click('#slideBackgroundButton'), 'background colour': all(click('#slideBackgroundButton'), press('Enter')), 'layout': click('#slideLayoutMenuButton'),
  'themes': all(click('#slideThemeButton'), (page) => wait(page, 2500)), 'motion': all(click('#slideTransitionButton'), (page) => wait(page, 1500)), 'transitions': all(click('#slideTransitionButton'), (page) => wait(page, 1500), words('None')), 'animation': all(chosen, entry('Insert', 'Animation')),
  'fill colour': all(chosen, click('#fillColorMenuButton')), 'border colour': all(chosen, click('#lineColorMenuButton')), 'border weight': all(chosen, click('#lineWidthMenuButton')), 'border dash': all(chosen, click('#lineDashingMenuButton')), 'fonts': all(chosen, click('#docs-font-family')), 'text colour': all(written, click('#textColorButton')), 'highlight colour': all(written, click('#bgColorButton')), 'more buttons': all(chosen, click('#moreButton')),
  'format options': all(chosen, entry('Format', 'Format options')), 'size and rotation': all(chosen, entry('Format', 'Format options'), words('Size and rotation')), 'drop shadow': all(chosen, entry('Format', 'Format options'), words('Drop shadow')),
  'insert link': all(written, press('ControlOrMeta+k')), 'insert comment': all(chosen, press('ControlOrMeta+Alt+m')), 'a comment': all(chosen, press('ControlOrMeta+Alt+m'), type('Is this right?'), press('ControlOrMeta+Enter')),
  'right click on a box': all(chosen, point(...TITLE, 'right')), 'right click on the slide': point(747, 640, 'right'), 'right click in the list': point(127, 175, 'right'), 'insert shape': entry('Insert', 'Shape'), 'insert table': entry('Insert', 'Table'), 'diagrams': all(entry('Insert', 'Diagram'), item('Grid'), (page) => wait(page, 2000)), 'word art': entry('Insert', 'Word art'), 'slide numbers': entry('Insert', 'Slide numbers'),
  'guides': entry('View', 'Guides'), 'edit guides': entry('View', 'Guides', 'Edit guides'), 'live pointers': click('#livePointerDropdownMenuButton'), 'start of the slide show': click('#punch-start-presentation-container [aria-haspopup="true"], [aria-label*="tart slideshow"][aria-haspopup="true"]'), 'theme builder': entry('View', 'Theme builder'), 'grid view': entry('View', 'Grid view'),
  'page setup': entry('File', 'Page setup'), 'find and replace': press('ControlOrMeta+Shift+h'), 'spelling': entry('Tools', 'Spelling', 'Spell check'), 'dictionary': entry('Tools', 'Dictionary'), 'linked objects': entry('Tools', 'Linked objects'), 'questions': entry('Tools', 'Q&A history'), 'preferences': entry('Tools', 'Preferences'), 'accessibility': entry('Tools', 'Accessibility'), 'shortcuts': press('ControlOrMeta+/'),
  'media': all(words('Media'), (page) => wait(page, 2000)), 'uploads': all(words('Uploads'), (page) => wait(page, 2000)), 'transform': all(words('Transform'), (page) => wait(page, 2000)),
};

/** Before the scenes, and after them. Every browser works in a tab of its own, so they do not disturb each other, and the tab is deleted at the end. */
const OWN_TAB = {
  spreadsheets: async (page) => { await page.locator('.docs-sheet-add-button').click(); await wait(page, 1500); },
  document: entry('Insert', /^Tab/),
  presentation: entry('Slide', 'Duplicate slide'),
};
const EXAMPLE = {
  spreadsheets: all(cell('A1'), paste(SHEET_HTML)),
  document: all(paste(DOC_HTML), (page) => wait(page, 1500)),
  presentation: all(written, press('ControlOrMeta+a'), type('A week in the mountains'), press('Escape'), press('Escape')),
};
/** Only one browser at a time makes a tab. When two do that in the same moment, Google makes copies with "conflict" in their names. */
let last = Promise.resolve();
export async function prepare(page, program) {
  const mine = last.then(() => OWN_TAB[program](page));
  last = mine.catch(() => {});
  await mine;
  await EXAMPLE[program](page);
}
export const CLEAN_UP = {
  spreadsheets: async (page) => {
    // The first click sometimes only closes what the last scene has left open.
    for (let i = 0; i < 3 && !(await page.locator('.goog-menuitem:visible', { hasText: /^Delete$/ }).count()); i += 1) await tab(page);
    await page.locator('.goog-menuitem:visible', { hasText: /^Delete$/ }).first().click();
    await wait(page, 600);
    await page.locator('button, [role=button]', { hasText: /^OK$/ }).locator('visible=true').last().click();
    await wait(page, 1800);
  },
  document: async (page) => {
    await press('ControlOrMeta+Alt+Shift+z')(page); // back from suggesting to editing, only then a tab can be deleted
    const deleting = page.locator('.goog-menuitem:visible', { hasText: /^Delete/ });
    for (let i = 0; i < 3 && !(await deleting.count()); i += 1) await click('.chapter-item-label-and-buttons-container-selected [aria-label="Tab options"]')(page);
    await deleting.first().click();
    await wait(page, 800);
    await page.locator('button, [role=button]', { hasText: /^(Delete|OK)$/ }).locator('visible=true').last().click({ timeout: 1500 }).catch(() => {}); // an empty tab goes without a question
    await wait(page, 1800);
  },
  presentation: async (page) => {
    await all(press('Escape'), entry('Slide', 'Delete slide'))(page);
    await wait(page, 1500);
  },
};
