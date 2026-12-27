// Starts the test browser in one language. On a Mac, Chromium takes its language only from the system or from this setting, not from --lang.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';

export const extension = path.join(import.meta.dirname, '../extension');

/** The browser has small extensions of its own, so the first one is not always ours. */
async function findOurs(context) {
  for (let i = 0; i < 50; i += 1) {
    for (const worker of context.serviceWorkers()) if (await worker.evaluate(() => chrome.runtime.getManifest().short_name === 'Dark Mode').catch(() => false)) return worker;
    await new Promise((done) => { setTimeout(done, 100); });
  }
  throw new Error('The extension did not start.');
}

/** Gives back the browser with the extension in it, and what is needed to close it. */
export async function startIn(language) {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'dark-mode-browser-'));
  const child = spawn(chromium.executablePath(), ['--headless=new', '--no-first-run', '--no-default-browser-check', '--use-mock-keychain', '--remote-debugging-port=0', `--user-data-dir=${folder}`, `--disable-extensions-except=${extension}`, `--load-extension=${extension}`, `--lang=${language}`, '-AppleLanguages', `(${language})`], { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((found, failed) => {
    let said = '';
    child.stderr.on('data', (data) => { said += data; const match = /ws:\/\/\S+/.exec(said); if (match) found(match[0]); });
    child.on('exit', () => failed(new Error(`The browser did not start: ${said.slice(0, 300)}`)));
  });
  const browser = await chromium.connectOverCDP(address);
  const [context] = browser.contexts();
  const worker = await findOurs(context);
  const close = async () => {
    await browser.close();
    await new Promise((done) => { child.once('exit', done); child.kill(); });
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  };
  return { context, worker, id: new URL(worker.url()).host, close };
}
