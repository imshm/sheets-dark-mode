// Decides if this file is shown dark, and marks the page for page.css and paint.js. It does not look into the file.
(() => {
  const { complete, darkParts, programOf } = globalThis.darkSheetSettings;
  const MARK = 'data-dark-mode-for-sheets'; // also in page.css and paint.js
  const COPY = 'dark-mode-for-sheets'; // the settings a second time, in the page: this copy can be read before the first frame
  const GOOGLES_CLASS = 'docsDarkMode'; // Google has dark colors for its menus and keeps them up to date, but does not offer them yet

  const page = document.documentElement;
  const program = programOf(location.pathname);
  const computer = matchMedia('(prefers-color-scheme: dark)');
  let settings = complete(readCopy());
  let weAddedTheClass = false;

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

  function show() {
    const parts = darkParts(settings, program, computer.matches);
    if ((page.getAttribute(MARK) ?? '') !== parts) {
      if (parts) page.setAttribute(MARK, parts); else page.removeAttribute(MARK);
    }
    const { body } = document;
    if (!body) return;
    // Asking first is important: adding a class that is there already would wake up the observer again, for ever.
    if (parts && !body.classList.contains(GOOGLES_CLASS)) {
      weAddedTheClass = true;
      body.classList.add(GOOGLES_CLASS);
    } else if (!parts && weAddedTheClass) {
      weAddedTheClass = false;
      body.classList.remove(GOOGLES_CLASS);
    }
  }

  const watcher = new MutationObserver(() => {
    if (document.body) watcher.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    show();
  });
  watcher.observe(page, { childList: true });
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
  chrome.runtime.onMessage.addListener((question, sender, answer) => {
    if (question === 'which program') answer(program);
  });
})();
