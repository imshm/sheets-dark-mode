// What can be set, and what is set when nobody changed anything. Used by the pages, the popup and the background script.
(() => {
  const DEFAULTS = {
    on: true,
    when: 'always', // or 'computer': only while the computer itself is dark
    cells: true, // false: only the menus get dark, the cells and pages stay white
    spreadsheets: true,
    document: true,
    presentation: true,
  };

  /** Takes over only what has the right type, so an old or broken value cannot break a page. */
  const complete = (saved) => Object.fromEntries(Object.entries(DEFAULTS).map(([name, usual]) => [name, typeof saved?.[name] === typeof usual ? saved[name] : usual]));

  /** Which of the three programs an address belongs to. Only files that are open for reading or editing count, no slide show, no published page. Old addresses of companies begin with /a/company.com. */
  const programOf = (path) => /^\/(?:a\/[^/]+\/)?(spreadsheets|document|presentation)\/(?:u\/\d+\/)?d\/[\w-]+(?:\/(?:edit|view|comment)?)?$/.exec(path)?.[1] ?? null;

  /** What gets dark: nothing, 'menus', or 'menus cells'. */
  function darkParts(settings, program, computerIsDark) {
    if (!program || !settings.on || !settings[program] || (settings.when === 'computer' && !computerIsDark)) return '';
    return settings.cells ? 'menus cells' : 'menus';
  }

  globalThis.darkSheetSettings = { DEFAULTS, complete, programOf, darkParts };
})();
