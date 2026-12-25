/* Slop Docs — ui/announce: what a screen reader hears while the caret moves. The text is drawn as placed spans and typing
 * goes to a hidden input that is emptied after every key, so nothing in the focused control describes the caret. After a
 * move this writes #live (aria-live polite, docs/index.html): the character at the caret for Left and Right, the word for
 * Ctrl+Left and Right, the line for Up, Down, Home and End, and how many characters are selected while Shift extends.
 * Bold, italic and underline toggles say on or off. Classic script, after ui/geom.js and ui/actions.js; wraps
 * SlopDocs.A.move and A.toggle and exposes SlopDocs.say(msg). */
(function () {
  'use strict';
  const S = window.SlopDocs, A = S.A, R = S.R;
  const E = () => window.SlopDocEngine;
  const O = () => E().O;
  const WAIT = 150;   // a held arrow key says only where it stops
  const MARKS = { b: 'docs.tb.bold', i: 'docs.tb.italic', u: 'docs.tb.underline' };
  let timer = 0, flip = false;

  /** Puts msg in the live region. The same words twice in a row still count as a change (a trailing no-break space). */
  S.say = function (msg) {
    const live = document.getElementById('live');
    if (!live || !msg) return;
    flip = !flip;
    live.textContent = msg + (flip ? '\u00a0' : '');
  };
  const later = (fn) => { clearTimeout(timer); timer = setTimeout(() => S.say(fn()), WAIT); };

  const textOf = (b) => { const p = S.doc.blocks[b]; return p && p.type === 'p' ? E().M.paraText(p) : ''; };
  /** One character (a surrogate pair stays whole); a space or the end of the paragraph is named. */
  function charAt(pos) {
    const txt = textOf(pos.b), c = txt.codePointAt(pos.o);
    if (c === undefined) return S.t('docs.sr.blank');
    const ch = String.fromCodePoint(c);
    return /\s/.test(ch) ? S.t('docs.sr.space') : ch;
  }
  function wordAt(pos) {
    const txt = textOf(pos.b), w = txt.slice(pos.o, O().wordRight(txt, pos.o)).trim();
    return w || charAt(pos);
  }
  /** The laid-out line that shows the caret (the whole paragraph when it has no line yet). */
  function lineAt(pos) {
    const L = R.lineAt && R.lineAt(R.lineIndex(pos)), txt = textOf(pos.b);
    const s = (L ? txt.slice(L.line.start, L.line.end) : txt).trim();
    return s || S.t('docs.sr.blank');
  }
  function afterMove(key, word) {
    if (!O().collapsed(S.sel)) return S.t('docs.sr.selected', { n: [...A.copyText()].length });
    if (key === 'left' || key === 'right') return word ? wordAt(S.sel.f) : charAt(S.sel.f);
    return lineAt(S.sel.f);
  }

  const move = A.move, toggle = A.toggle;
  A.move = function (key, opts) {
    const r = move.apply(this, arguments);
    later(() => afterMove(key, !!(opts && opts.word)));
    return r;
  };
  A.toggle = function (key) {
    const r = toggle.apply(this, arguments);
    if (MARKS[key]) later(() => S.t(A.state()[key] ? 'docs.sr.mark_on' : 'docs.sr.mark_off', { name: S.t(MARKS[key]) }));
    return r;
  };
})();
