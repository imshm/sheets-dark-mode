// Decides if this file is shown dark, and marks the page for page.css and paint.js. It does not look into the file.
(() => {
  const { complete, darkParts, programOf } = globalThis.darkSheetSettings;
  const MARK = 'data-dark-mode-for-sheets'; // also in page.css, menus.js and paint.js
  const COPYING = `${MARK}-copying`; // stands in for the mark while something is copied, also in paint.js
  const REAL_COLORS = `${MARK}-real-colors`; // paint.js asks for them while a pipette reads the screen
  const AT_ONCE = `${MARK}-at-once`; // in page.css: no color changes slowly
  const COPY = 'dark-mode-for-sheets'; // the settings a second time, in the page: this copy can be read before the first frame
  const GOOGLES_CLASS = 'docsDarkMode'; // Google has dark colors for its menus and keeps them up to date, but does not offer them yet

  const page = document.documentElement;
  const computer = matchMedia('(prefers-color-scheme: dark)');
  let settings = complete(readCopy());
  let isPrinting = false;
  let weAddedTheClass = page.hasAttribute(MARK); // after an update this script starts again in a file that is already dark

  function readCopy() {
    try {
      return JSON.parse(localStorage.getItem(COPY));
    } catch {
      return null; // not allowed to, or not readable: then the usual settings
    }
  }

  function writeCopy() {
    try {
      localStorage.setItem(COPY, JSON.stringify(settings));
    } catch { /* then the page starts with the usual settings and corrects them a moment later */ }
  }

  /** After an update or after switching the extension off, Chrome cuts the connection of the scripts in open files. A new one takes over, the old one has to be quiet. */
  const isCutOff = () => !chrome.runtime?.id;

  /** The address of a deleted file leads to a small page of Google without any color of its own. In the dark nobody could read it. */
  const isEditor = () => document.readyState === 'loading' || document.querySelector('body[class*="docs-"], [id^="docs-"]') !== null;

  function show() {
    if (isCutOff()) {
      watcher.disconnect();
      return;
    }
    if (page.hasAttribute(COPYING)) return; // over in a moment, then this is called again
    const parts = isEditor() && !page.hasAttribute(REAL_COLORS) ? darkParts(settings, programOf(location.pathname), computer.matches) : '';
    if ((page.getAttribute(MARK) ?? '') !== parts) {
      if (parts) page.setAttribute(MARK, parts); else page.removeAttribute(MARK);
    }
    const { body } = document;
    if (!body) return;
    // Asking first is important: adding a class that is there already would wake up the observer again, for ever.
    if (parts && !isPrinting && !body.classList.contains(GOOGLES_CLASS)) {
      weAddedTheClass = true;
      body.classList.add(GOOGLES_CLASS);
    } else if ((!parts || isPrinting) && weAddedTheClass) {
      weAddedTheClass = false;
      body.classList.remove(GOOGLES_CLASS);
    }
  }

  const watcher = new MutationObserver(() => {
    if (document.body) watcher.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    show();
  });
  watcher.observe(page, { childList: true, attributes: true, attributeFilter: [REAL_COLORS] });
  if (document.body) watcher.observe(document.body, { attributes: true, attributeFilter: ['class'] });

  function take(saved) {
    settings = complete(saved);
    writeCopy();
    show();
  }
  show();
  chrome.storage.local.get().then(take);
  chrome.storage.onChanged.addListener(() => chrome.storage.local.get().then(take));
  computer.addEventListener('change', show);
  document.addEventListener('DOMContentLoaded', show);
  // Chrome copies the text of a comment or another window together with the colors that are seen. Pasted into a mail, that would be a black box.
  // So the windows have Google's own colors at that moment. It is over before the next picture is drawn, nobody can see it.
  /** Google copies cells and pages itself, that is not for us. And after an update only the new script may answer: the old one could not switch back. */
  const isForUs = (event) => !isCutOff() && !event.defaultPrevented && getSelection()?.type === 'Range' && page.hasAttribute(MARK);
  function copyInRealColors(event) {
    if (!isForUs(event)) return;
    page.setAttribute(AT_ONCE, '');
    page.setAttribute(COPYING, page.getAttribute(MARK));
    page.removeAttribute(MARK);
    if (weAddedTheClass) document.body.classList.remove(GOOGLES_CLASS);
    requestAnimationFrame(() => {
      page.removeAttribute(COPYING);
      show();
      page.getBoundingClientRect(); // all colors are back before they may change slowly again
      page.removeAttribute(AT_ONCE);
    });
  }
  window.addEventListener('copy', copyInRealColors);
  window.addEventListener('cut', copyInRealColors);
  // When a text is dragged, Chrome has written down its colors already. So it goes without them. We are asked first, what the page adds itself stays.
  // Only a text that nobody can edit: in a field it would lose its links and its looks, and in the box for editing a cell all colors are real anyway.
  window.addEventListener('dragstart', (event) => {
    const { target, dataTransfer } = event;
    const isText = target.nodeType === Node.TEXT_NODE; // a link or a picture is an element
    if (isText && !target.parentElement?.isContentEditable && isForUs(event) && dataTransfer?.types.includes('text/html')) dataTransfer.clearData('text/html');
  }, true);
  // Paper stays white. Our own rules do not count for paper, but Google's class does.
  window.addEventListener('beforeprint', () => { isPrinting = true; show(); }, true);
  window.addEventListener('afterprint', () => { isPrinting = false; show(); }, true);
  window.navigation?.addEventListener('currententrychange', show); // a new file gets its address only after a moment
  chrome.runtime.onMessage.addListener((question, sender, answer) => {
    if (question === 'which program') answer(programOf(location.pathname));
  });
})();
