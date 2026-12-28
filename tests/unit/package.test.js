// What the Chrome Web Store and our promises ask of the files.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const dir = path.join(import.meta.dirname, '../../extension');
const read = (file) => readFileSync(path.join(dir, file), 'utf8');
const manifest = JSON.parse(read('manifest.json'));
const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && entry.name !== '.DS_Store').map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)));
const code = files.filter((file) => /\.(js|html|css)$/.test(file));
const messagesOf = (language) => JSON.parse(read(`_locales/${language}/messages.json`));
const languages = readdirSync(path.join(dir, '_locales')).filter((one) => one !== '.DS_Store');

test('the version is the same everywhere', () => {
  assert.equal(manifest.version, JSON.parse(read('../package.json')).version);
});

test('only the permissions that are explained, and only the three programs', () => {
  const programs = ['spreadsheets', 'document', 'presentation'];
  const pages = [...programs.map((one) => `https://docs.google.com/${one}/*`), ...programs.map((one) => `https://docs.google.com/a/*/${one}/*`)];
  assert.deepEqual(manifest.permissions, ['scripting', 'storage']);
  assert.deepEqual(manifest.host_permissions, pages);
  for (const { matches } of manifest.content_scripts) assert.deepEqual(matches, pages);
  for (const key of ['optional_permissions', 'optional_host_permissions', 'web_accessible_resources', 'externally_connectable']) assert.equal(manifest[key], undefined, key);
});

test('Chrome loads a file only once per page, so no file stands in both groups of scripts', () => {
  const [one, two] = manifest.content_scripts.map(({ js }) => js);
  assert.deepEqual(one.filter((file) => two.includes(file)), []);
});

test('nothing can be sent anywhere', () => {
  const rules = manifest.content_security_policy.extension_pages;
  assert.match(rules, /default-src 'none'/);
  assert.match(rules, /connect-src 'none'/);
  for (const file of code) assert.doesNotMatch(read(file), /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|new Image\b|importScripts\((?!'lib\/settings\.js'\))/, file);
});

test('the only addresses in the code are links for people', () => {
  const allowed = ['https://imshyam.in', 'https://darkmode.imshyam.in', 'https://darkmode.imshyam.in/support', ...manifest.host_permissions];
  for (const file of code.concat('manifest.json')) for (const [address] of read(file).matchAll(/https?:\/\/[^\s"'`)]+/g)) assert.ok(allowed.includes(address), `${file}: ${address}`);
});

test('people find the website, and not the code', () => {
  assert.equal(manifest.homepage_url, 'https://darkmode.imshyam.in');
  for (const file of [...code, 'manifest.json', '../store/listing.md', '../store/languages.md', '../store/edge.md']) assert.doesNotMatch(read(file), /github\.com/i, file);
});

test('no text becomes HTML or code', () => {
  for (const file of code) assert.doesNotMatch(read(file), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/, file);
});

test('the painting script does not keep or read what is written', () => {
  const paint = read('paint.js');
  // fillText and strokeText get what is written as their first argument. Chrome is asked how wide it is, nothing else happens with it.
  assert.deepEqual(paint.match(/.*\btext\b(?=[,)]).*/g).map((line) => line.trim()), ['const [text, x, y] = given;', 'const { width, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = this.measureText(text);']);
  assert.doesNotMatch(paint, /getImageData|toDataURL|toBlob|localStorage|postMessage|chrome\./);
});

test('every language has every text, short enough for the store', () => {
  const english = messagesOf('en');
  for (const language of languages) {
    const messages = messagesOf(language);
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(english).sort(), language);
    for (const [key, { message }] of Object.entries(messages)) assert.ok(message.trim(), `${language}: ${key} is empty`);
    assert.ok([...messages.name.message].length <= 75, `${language}: the name has ${[...messages.name.message].length} letters`);
    assert.ok([...messages.summary.message].length <= 132, `${language}: the summary has ${[...messages.summary.message].length} letters`);
    for (const { message } of Object.values(messages)) assert.doesNotMatch(message, /[—–!]/, `${language}: ${message}`);
    assert.equal(messages.language.message, language.replace('_', '-')); // for screen readers
  }
  for (const [, key] of (JSON.stringify(manifest) + read('popup.html').replace(/data-text="(\w+)"/g, '__MSG_$1__')).matchAll(/__MSG_(\w+?)__/g)) assert.ok(english[key], key);
  for (const [, key] of read('popup.js').matchAll(/\btext\('(\w+)'/g)) assert.ok(english[key], key);
});

test('in Brazil Google Sheets is called Google Planilhas, everywhere', () => {
  const { name, sheets } = messagesOf('pt_BR');
  assert.match(name.message, /Google Planilhas™/);
  assert.equal(sheets.message, 'Planilhas');
  for (const language of languages) assert.ok(messagesOf(language).name.message.includes(`Google ${messagesOf(language).sheets.message}™`), language);
});

test('Google is named the way its rules ask for', () => {
  // https://developer.chrome.com/docs/webstore/branding: only after "for", and with the sign
  for (const language of languages) {
    const { name } = messagesOf(language);
    assert.doesNotMatch(name.message, /^Google/, language);
    assert.ok([...name.message.matchAll(/Google (Sheets|Docs|Slides)(?!™)/g)].length === 0, `${language}: ${name.message}`);
  }
});

test('every file that is named exists, and every file is used', () => {
  const all = code.concat('manifest.json').map(read).join('\n');
  const named = new Set([...all.matchAll(/["'(]\.?\/?([\w./-]+\.(?:js|css|html|png))["')]/g)].map(([, file]) => file));
  for (const file of named) assert.ok(existsSync(path.join(dir, file)), `${file} is missing`);
  for (const file of files) if (file !== 'manifest.json' && !file.startsWith('_locales')) assert.ok([...named].some((name) => file.endsWith(name)), `${file} is not used`);
});

test('the private notes stay out of the public repository', () => {
  const ignored = read('../.gitignore').split('\n');
  for (const file of ['CLAUDE.local.md', '.claude/settings.local.json', '.env']) assert.ok(ignored.includes(file), file);
});

test('the texts for Microsoft are the ones for Google, only with the other browser', () => {
  // Microsoft: an extension and its texts "must not reference other browsers"
  const blocks = (file) => [...read(`../store/${file}`).matchAll(/```text\n([\s\S]*?)\n```/g)].map(([, text]) => text).filter((text) => text.includes('Google LLC'));
  const [google, microsoft] = [[...blocks('listing.md'), ...blocks('languages.md')], blocks('edge.md')];
  assert.equal(microsoft.length, languages.length);
  microsoft.forEach((text, index) => {
    assert.doesNotMatch(text, /chrome/i);
    assert.match(text, /Microsoft Edge/);
    assert.match(text, /\/privacy\/edge\n/);
    const other = google[index].split('\n');
    const changed = text.split('\n').filter((line, at) => line !== other[at]);
    assert.equal(changed.length, 1, changed.join('\n'));
  });
  // and nothing that people see in the extension names a browser
  for (const language of languages) assert.doesNotMatch(read(`_locales/${language}/messages.json`), /chrome|browser/i, language);
  assert.doesNotMatch(read('popup.html').replaceAll('chrome-extension', ''), /chrome/i);
});
