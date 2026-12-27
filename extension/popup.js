const { complete, darkParts, programOf } = globalThis.darkSheetSettings;
const text = (name, ...values) => chrome.i18n.getMessage(name, values);
const computer = matchMedia('(prefers-color-scheme: dark)');
const hint = document.getElementById('hint');
const on = document.getElementById('on');
const form = document.querySelector('form');
let settings;

document.documentElement.lang = text('language'); // the one of the texts: in Italian, Chrome shows the English ones
for (const element of document.querySelectorAll('[data-text]')) element.textContent = text(element.dataset.text);
// The website speaks the same languages: /support is English, /de/support is German.
const [code] = text('language').split('-');
const help = document.getElementById('help');
if (code !== 'en') help.pathname = `/${code}${help.pathname}`;

/** What stands in the tab behind the popup: a file that is dark or could be, one that needs to be loaded again, or something else. */
let behind = { program: null, ready: true };
async function lookBehind() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  // Chrome tells the address only for the pages this extension works on.
  const program = tab?.url ? programOf(new URL(tab.url).pathname) : null;
  if (!program) return;
  behind = { program, ready: true };
  show();
  // A big file can be busy and answer late. Nothing waits for it, only one hint can come later.
  const answer = await chrome.tabs.sendMessage(tab.id, 'which program').catch(() => null);
  behind = { program, ready: answer === program };
  show();
}
lookBehind();

function show() {
  if (!settings) return;
  const { program, ready } = behind;
  document.body.classList.remove('is-loading');
  on.checked = settings.on;
  for (const input of form.elements) {
    if (input.type === 'radio') input.checked = String(settings[input.name]) === input.value;
    if (input.type === 'checkbox') input.checked = settings[input.name];
  }
  // The small sheet shows the file that is open, or a file in Sheets.
  const parts = darkParts(settings, program ?? 'spreadsheets', computer.matches);
  document.body.classList.toggle('is-off', !settings.on);
  document.body.classList.toggle('menus-dark', parts.includes('menus'));
  document.body.classList.toggle('cells-dark', parts.includes('cells'));

  let say = '';
  if (!ready) say = text('loadAgain');
  else if (settings.on && settings.when === 'computer' && !computer.matches) say = text('computerIsLight');
  else if (settings.on && program && !settings[program]) say = text('notHere');
  hint.textContent = say;
  hint.hidden = !say;
}

async function change(name, value) {
  settings = { ...settings, [name]: value };
  await chrome.storage.local.set({ [name]: value });
  show();
}

on.addEventListener('change', () => change('on', on.checked));
form.addEventListener('change', ({ target }) => change(target.name, target.type === 'checkbox' ? target.checked : target.name === 'cells' ? target.value === 'true' : target.value));
computer.addEventListener('change', show);
chrome.storage.onChanged.addListener(async () => { settings = complete(await chrome.storage.local.get()); show(); });

const shortcut = document.getElementById('shortcut');
chrome.commands.getAll().then((all) => {
  const keys = all.find(({ name }) => name === 'toggle')?.shortcut;
  shortcut.textContent = keys || text('noShortcut');
  shortcut.title = text('changeShortcut');
  shortcut.setAttribute('aria-label', `${keys || text('noShortcut')}, ${text('changeShortcut')}`);
});
shortcut.addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));

chrome.storage.local.get().catch(() => ({})).then((saved) => { settings = complete(saved); show(); });
