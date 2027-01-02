/* Slop Translate: the page's state, the settings kept on this device, and the undo steps. Classic script.
 * Exposes SlopTranslate.state (S) and SlopTranslate.history (the SlopUndo steps of the page's own edits: Clear, Swap,
 * an opened file or example replacing the text, Translate replacing a translation).
 *   S.from ('auto' or a code), S.to, S.pref ('auto' | 'builtin' | 'model'), S.live, S.view ('boxes' | 'lines'),
 *   S.gloss (the glossary's text)                        kept in localStorage 'slop-translate.settings'
 *   S.file { name, kind, type } | null                  the file the text came from (Download keeps its kind)
 *   S.kind                                              'text' | 'md' | 'srt' | 'vtt' of the text now
 *   S.detected { lang, confidence } | null              the language From: Detect found
 *   S.model, S.outs, S.flags                            the last run: the source's units, their translations, the
 *                                                        lines whose marks the engine dropped
 *   S.stale                                             the translation is of an older text (or languages)
 *   S.edited                                            the translation was changed by hand in the box
 *   S.busy, S.ctl                                       a run (or a download) is going; its AbortController
 *   save(), snapshot() / restore(snap)                  the settings stored; the texts and the run for an undo step */
(function (g) {
  'use strict';
  const T = (g.SlopTranslate = g.SlopTranslate || {});
  const KEY = 'slop-translate.settings';
  const KEPT = ['from', 'to', 'pref', 'live', 'view', 'gloss'];
  const S = {
    from: 'auto', to: '', pref: 'auto', live: true, view: 'boxes', gloss: '',
    file: null, kind: 'text', detected: null, model: null, outs: [], flags: {}, stale: false, edited: false, busy: false, ctl: null,
  };
  try {
    const got = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (got) for (const k of KEPT) if (k in got) S[k] = got[k];
  } catch (e) { /* storage blocked: the defaults */ }
  if (T.engines && T.engines.PREFS.indexOf(S.pref) < 0) S.pref = 'auto';
  if (S.view !== 'lines') S.view = 'boxes';
  S.save = () => {
    const o = {};
    for (const k of KEPT) o[k] = S[k];
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* this visit only */ }
  };
  const $ = (id) => document.getElementById(id);
  /** Everything an undo step puts back: both texts, the languages, the file and the last run. */
  S.snapshot = () => ({ src: $('tl-src').value, out: $('tl-out').value, from: S.from, to: S.to, file: S.file, kind: S.kind, detected: S.detected,
    model: S.model, outs: S.outs.slice(), flags: Object.assign({}, S.flags), stale: S.stale, edited: S.edited });
  S.restore = (snap) => {
    $('tl-src').value = snap.src; $('tl-out').value = snap.out;
    Object.assign(S, { from: snap.from, to: snap.to, file: snap.file, kind: snap.kind, detected: snap.detected, model: snap.model,
      outs: snap.outs, flags: snap.flags, stale: snap.stale, edited: snap.edited });
    S.save();
  };
  T.state = S;
  T.history = g.SlopUndo ? g.SlopUndo.create({ limit: 30 }) : { push() {}, undo: async () => ({ ok: false }), size: 0, next: '', clear() {} };
})(window);
