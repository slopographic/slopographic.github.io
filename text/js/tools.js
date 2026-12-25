/* Slop Text: the panel's tools as functions, the one place the buttons, the commands (Ctrl+K) and the assistant change the
 * text: the case converter (core/case.js) on the selection or the whole text, and the line tools and the space clean-up
 * (core/lines.js) on the selected lines or every line. Each is one undo step (js/editor.js), says what it did in a toast
 * with Undo, and resolves { ok, n, message }.
 *   TX.tools.caseTo(id)   upper, lower, title, sentence, camel, pascal, snake, kebab, constant
 *   TX.tools.line(id)     sort, sortDesc, reverse, shuffle, dedupe, number, trim, empty, join, spaces
 *   TX.tools.lang(text)   the text's language when it has a list of common words (en, sv, de, fr, es), else null
 * Classic script. */
(function (g) {
  'use strict';
  const TX = (g.TX = g.TX || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const num = (n) => (g.SlopI18n ? g.SlopI18n.num(n) : String(n));
  const X = () => g.SlopText;
  const key = (id) => id.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());   // sortDesc → the key text.done.sort_desc
  // the message for no change, per tool (the others say "Nothing to change")
  const NONE = { dedupe: 'text.done.no_dupes', empty: 'text.done.no_empty', spaces: 'text.done.no_spaces', join: 'text.done.no_breaks', trim: 'text.done.no_trim' };

  function lang(text) {
    const C = X().count, K = X().keywords, loc = TX.state.locale();
    const words = C.words(String(text).slice(0, 20000), loc).map((w) => K.norm(w.w, { locale: loc }));
    return X().stopwords.detect(words);
  }
  /** A message said and returned: a toast with Undo when the text changed. */
  function done(ok, n, message, quiet) {
    if (!quiet && g.SlopUI) { if (ok) g.SlopUndo.toast(message, () => TX.editor.undo()); else g.SlopUI.toast(message); }
    return { ok, n, message };
  }
  function nothing(quiet) {
    return done(false, 0, t('text.done.no_text'), quiet);
  }

  function caseTo(id, { quiet = false } = {}) {
    if (!X().cases.CASES.includes(id)) throw new Error(t('text.done.unknown', { id }));
    const E = TX.editor, sc = E.scope(false);
    if (!sc.text) return nothing(quiet);
    const out = X().cases.convert(id, sc.text, { locale: TX.state.locale(), lang: lang(E.get()) });
    const name = t('text.case.' + id);
    if (out === sc.text) return done(false, 0, t('text.done.same_case', { name }), quiet);
    const message = sc.whole ? t('text.done.case', { name }) : t('text.done.case_sel', { name });
    E.write(sc.start, sc.end, out, message, { select: !sc.whole });
    return done(true, 1, message, quiet);
  }

  function line(id, { quiet = false, random } = {}) {
    if (!X().lines.TOOLS.includes(id)) throw new Error(t('text.done.unknown', { id }));
    const E = TX.editor, sc = E.scope(true);
    if (!sc.text.trim()) return nothing(quiet);
    const r = X().lines.run(id, sc.text, { locale: TX.state.locale(), ignoreCase: TX.state.get().ignoreCase, random });
    if (!r.n || r.text === sc.text) return done(false, 0, t(NONE[id] || 'text.done.same'), quiet);
    const message = t('text.done.' + key(id), { n: r.n, count: num(r.n) });
    E.write(sc.start, sc.end, r.text, message, { select: !sc.whole });
    return done(true, r.n, message, quiet);
  }

  TX.tools = { caseTo, line, lang, key };
})(window);
