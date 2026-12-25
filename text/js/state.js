/* Slop Text: the page's settings and its draft, kept in this browser (shared/session, SlopSession: IndexedDB with a small
 * localStorage mirror; a blocked store only means the draft lasts this visit). The text itself lives in the text box
 * (js/editor.js); this keeps what goes with it.
 *   opts   { read, speak (words a minute), kwN (1, 2 or 3 words), kwCommon (leave out common words), ignoreCase (duplicate
 *          lines), find: { regex, matchCase, wholeWord } }
 *   name   the name of the file the text came from ('' for typed text): the download's and Slop Drive's name
 * TX.state.get(), set(patch) (merges, find too), on(fn) → off, name(), setName(n), restore() → Promise<draft | null>,
 * touch() (the draft changed: saved a moment later), DEFAULTS. Classic script. */
(function (g) {
  'use strict';
  const TX = (g.TX = g.TX || {});
  const DEFAULTS = Object.freeze({ read: 238, speak: 150, kwN: 1, kwCommon: true, ignoreCase: false, find: Object.freeze({ regex: false, matchCase: false, wholeWord: false }) });
  const fns = new Set();
  let opts = JSON.parse(JSON.stringify(DEFAULTS)), name = '', saver = null;
  const clampN = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };

  function clean(o) {
    const f = Object.assign({}, DEFAULTS.find, o.find || {});
    return { read: clampN(o.read, 50, 1000, DEFAULTS.read), speak: clampN(o.speak, 50, 400, DEFAULTS.speak), kwN: [1, 2, 3].includes(Number(o.kwN)) ? Number(o.kwN) : 1,
      kwCommon: o.kwCommon !== false, ignoreCase: !!o.ignoreCase, find: { regex: !!f.regex, matchCase: !!f.matchCase, wholeWord: !!f.wholeWord } };
  }
  function set(patch) {
    const next = clean(Object.assign({}, opts, patch, { find: Object.assign({}, opts.find, (patch && patch.find) || {}) }));
    if (JSON.stringify(next) === JSON.stringify(opts)) return;
    opts = next;
    touch();
    fns.forEach((fn) => fn(opts));
  }
  /** The draft, as saved: the text, the other text (Compare), the file name and the settings. */
  function draft() {
    const E = TX.editor, K = TX.compare;
    return { text: E ? E.get() : '', other: K ? K.other() : '', name, opts };
  }
  function touch() { if (saver) saver.touch(); }
  /** Loads the saved draft once, at boot: the settings are applied here, the texts by the caller. */
  async function restore() {
    const S = g.SlopSession;
    if (!S) return null;
    let d = null;
    try { d = await S.load('text', 'draft', null); } catch (e) { d = null; }
    saver = S.autosave('text', 'draft', draft, { delay: 600 });
    if (d && typeof d === 'object') {
      opts = clean(d.opts || {});
      name = typeof d.name === 'string' ? d.name.slice(0, 200) : '';
      fns.forEach((fn) => fn(opts));
      return d;
    }
    return null;
  }
  TX.state = {
    DEFAULTS, get: () => opts, set, on: (fn) => { fns.add(fn); return () => fns.delete(fn); }, restore, touch,
    name: () => name, setName: (n) => { name = String(n || '').slice(0, 200); touch(); },
    /** The counts' options for core/count.js stats(). */
    countOpts: () => ({ locale: g.SlopI18n ? g.SlopI18n.get() : undefined, read: opts.read, speak: opts.speak }),
    locale: () => (g.SlopI18n ? g.SlopI18n.get() : undefined),
  };
})(window);
