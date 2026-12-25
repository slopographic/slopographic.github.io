/* Slop Text: SlopCmd commands (Ctrl+K and the shortcut editor) for every button of the page, the same functions:
 *   text.copy (Ctrl+Enter), text.open, text.download, text.drive, text.sample, text.clear, text.undo, text.copy-counts,
 *   text.find (Ctrl+F), text.find-next (F3), text.find-prev (Shift+F3), text.replace (Ctrl+Alt+Enter: Replace all),
 *   text.compare, text.case.<id> for each case, text.line.<id> for each line tool;
 * and what the assistant reads (state: the counts, the selection, the keywords, the settings), its "Undo all AI changes"
 * (checkpoint: both texts as they were) and its commands with arguments (ai-commands.js), loaded by SlopCmd.prepare() when
 * the AI panel (or WebMCP, a macro) first asks. Classic script, after main.js. */
(function (g) {
  'use strict';
  const HERE = (document.currentScript && document.currentScript.src) || location.href;
  const load = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src: new URL(src, HERE).href });
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);
  });
  function init() {
    const C = g.SlopCmd, TX = g.TX;
    if (!C || !TX || !TX.editor) return;
    C.init({ app: 'text' });
    const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
    const has = () => !!TX.editor.get();
    const X = g.SlopText, dash = (id) => TX.tools.key(id).replace(/_/g, '-');
    const G = { file: () => t('menu.file'), edit: () => t('menu.edit'), cases: () => t('text.panel.case'), lines: () => t('text.panel.lines'), find: () => t('text.panel.find') };
    const CLEAN = ['trim', 'empty', 'join', 'spaces'];
    // titles and groups in the current language: built again on a language change
    const list = () => [
      { id: 'text.copy', title: t('text.out.copy'), group: G.file(), keys: ['Mod+Enter'], keywords: ['clipboard', 'copy all'], when: has, run: () => TX.io.copy() }, // i18n-ignore: search words for the palette, in English as typed
      { id: 'text.open', title: t('text.cmd.open'), group: G.file(), keywords: ['txt', 'markdown', 'import', 'file'], run: () => g.SlopIntake.pick({ to: 'text' }) },
      { id: 'text.download', title: t('text.out.download'), group: G.file(), keywords: ['save', 'txt', 'export'], when: has, run: () => TX.io.download() },
      { id: 'text.drive', title: t('text.out.drive'), group: G.file(), when: has, run: () => TX.io.saveToDrive() },
      { id: 'text.sample', title: t('text.app.sample'), group: G.file(), keywords: ['example', 'demo'], run: () => TX.io.sample() },
      { id: 'text.clear', title: t('text.app.clear'), group: G.edit(), keywords: ['empty', 'new', 'delete all'], when: has, run: () => TX.main.clear() }, // i18n-ignore: search words for the palette, in English as typed
      { id: 'text.undo', title: t('text.app.undo'), group: G.edit(), when: () => !!TX.editor.history.size, run: () => TX.editor.undo() },
      { id: 'text.copy-counts', title: t('text.stat.copy'), group: G.edit(), keywords: ['word count', 'statistics', 'characters'], when: has, run: () => TX.stats.copy() },
      { id: 'text.compare', title: t('text.cmd.compare'), group: G.edit(), keywords: ['diff', 'difference', 'versions'], run: () => TX.compare.open(document.getElementById('tx-cmp-body').hidden) },
      { id: 'text.find', title: t('text.cmd.find'), group: G.find(), keys: ['Mod+F'], keywords: ['search', 'replace', 'regex', 'regular expression'], run: () => TX.find.focus() }, // i18n-ignore: search words for the palette, in English as typed
      { id: 'text.find-next', title: t('text.cmd.find_next'), group: G.find(), keys: ['F3'], when: () => !!TX.find.query(), run: () => TX.find.next(1) },
      { id: 'text.find-prev', title: t('text.cmd.find_prev'), group: G.find(), keys: ['Shift+F3'], when: () => !!TX.find.query(), run: () => TX.find.next(-1) },
      { id: 'text.replace', title: t('text.cmd.replace_all'), group: G.find(), keys: ['Mod+Alt+Enter'], when: () => !!TX.find.query(), run: () => TX.find.replaceAll() },
      ...X.cases.CASES.map((id) => ({ id: 'text.case.' + id, title: t('text.cmd.case', { name: t('text.case.' + id) }), group: G.cases(), keywords: ['case', 'convert', id],
        when: has, run: () => TX.tools.caseTo(id) })),
      ...X.lines.TOOLS.map((id) => ({ id: 'text.line.' + dash(id), title: t('text.line.' + TX.tools.key(id)), group: CLEAN.includes(id) ? t('text.panel.clean') : G.lines(),
        keywords: ['lines', id], when: has, run: () => TX.tools.line(id) })),
    ];
    C.register(list());
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => C.register(list()));
    C.provide({
      prepare: () => (C.get('text.ai.new-text') ? Promise.resolve() : load('ai-commands.js')),
      state: () => {
        const an = TX.stats.last(), s = TX.editor.selection(), kw = TX.kw.result();
        return { app: 'Slop Text', name: TX.state.name() || null, counts: Object.assign({}, an.stats, { readTime: TX.stats.time(an.stats.readSec), speakTime: TX.stats.time(an.stats.speakSec) }), // i18n-ignore: the app's name for the assistant
          selection: s.start === s.end ? null : { start: s.start, end: s.end, text: TX.editor.get().slice(s.start, Math.min(s.end, s.start + 2000)) },
          keywords: kw ? { language: kw.lang, unique: kw.unique, top: kw.rows.slice(0, 15).map((r) => ({ term: r.term, count: r.count, pct: Math.round(r.pct * 10) / 10 })) } : null,
          settings: TX.state.get(), find: { query: TX.find.query(), status: TX.find.status().text }, compare: TX.compare.result() ? TX.compare.result().summary : null,
          text: TX.editor.get().slice(0, 4000), textLength: TX.editor.get().length };
      },
      checkpoint: () => {
        const a = TX.editor.get(), b = TX.compare.other();
        return () => { TX.editor.set(a, t('text.app.ai_undo')); if (b !== TX.compare.other()) TX.compare.setOther(b); return true; };
      },
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
