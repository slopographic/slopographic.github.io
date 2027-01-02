/* Slop Text: the panel's Find and replace (core/find.js, run in a worker by js/find-run.js). The count of matches
 * follows the typing; a mistake in a regular expression is said in plain words (the engine's own words in the tooltip);
 * a pattern that takes too long is stopped. Next and Previous select the match in the text box (Enter and Shift+Enter in
 * Find, F3 and Shift+F3 anywhere); Replace changes the selected match and goes on (Enter in Replace); Replace all
 * changes every match in the whole text as one undo step (Ctrl+Alt+Enter).
 * TX.find = { wire, search(term, { replace }), next(dir), replaceOne(), replaceAll(), focus(), status() }. Classic script. */
(function (g) {
  'use strict';
  const TX = (g.TX = g.TX || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const num = (n) => (g.SlopI18n ? g.SlopI18n.num(n) : String(n));
  const $ = (id) => document.getElementById(id);
  const CAP = 20000;
  let scan = null, scanFor = '', timer = 0, ask = 0, last = { kind: 'idle', text: '' };

  const query = () => $('tx-find').value;
  const by = () => $('tx-repl').value;
  const opts = () => TX.state.get().find;
  const key = () => JSON.stringify([query(), opts()]);   // an edit of the text clears the scan (wire)

  function say(kind, text, tip) {
    last = { kind, text };
    const el = $('tx-fstat');
    el.textContent = text; el.dataset.kind = kind; el.title = tip || '';
  }
  function show(r, pos) {
    if (!query()) return say('idle', '');
    if (r.error) return say('error', r.error === 'slow' ? t('text.find.slow') : t('text.find.err_' + r.error), r.detail || '');
    if (!r.n) return say('none', t('text.find.none'));
    const count = r.capped ? t('text.find.capped', { n: num(CAP) }) : t('text.find.count', { n: r.n, count: num(r.n) });
    say('ok', pos ? t('text.find.pos', { i: num(pos), count }) : count);
  }
  /** Counts the matches (again when the text or the query changed). Resolves the scan, or the error. */
  async function count() {
    const k = key();
    if (scan && scanFor === k) return scan;
    if (!query()) { scan = null; show({}); return null; }
    const mine = ++ask;
    if (TX.editor.get().length > 200000) say('busy', t('text.find.busy'));
    const r = await TX.findRun.ask({ op: 'scan', text: TX.editor.get(), query: query(), opts: opts(), cap: CAP });
    if (mine !== ask) return scan;
    scan = r.error || r.empty ? null : r; scanFor = k;
    show(r);
    return r;
  }
  function soon() { clearTimeout(timer); timer = setTimeout(count, 120); }

  /** Selects the next (dir 1) or previous (dir -1) match, from the selection; wraps round the ends. */
  async function next(dir = 1) {
    const r = await count();
    if (!r || !r.spans || !r.spans.length) { if (!query()) focus(); return false; }
    const s = TX.editor.selection(), sp = r.spans;
    let i = dir > 0 ? sp.findIndex(([a, b]) => a > s.start || (a === s.start && b !== s.end && a >= s.end)) : -1;
    if (dir > 0 && i < 0) i = 0;
    if (dir < 0) { for (let k = sp.length - 1; k >= 0; k--) if (sp[k][0] < s.start) { i = k; break; } if (i < 0) i = sp.length - 1; }
    const [a, b] = sp[i];
    TX.editor.select(a, b);
    show(r, i + 1);
    return true;
  }
  /** Replaces the selected match (when the selection is one) and selects the next. */
  async function replaceOne() {
    const r = await count();
    if (!r || !r.n) return false;
    const s = TX.editor.selection();
    const hit = r.spans.find(([a, b]) => a === s.start && b === s.end);
    if (!hit) return next(1);
    const o = await TX.findRun.ask({ op: 'one', text: TX.editor.get(), query: query(), opts: opts(), by: by(), at: s.start });
    if (o.error) { show(o); return false; }
    if (o.start !== s.start) return next(1);
    TX.editor.write(o.start, o.end, o.out, t('text.find.replaced', { n: 1, count: num(1) }), { select: false });
    TX.editor.select(o.start + o.out.length, o.start + o.out.length);
    scan = null;
    await next(1);
    return true;
  }
  /** Every match in the whole text, as one step. Resolves the number replaced. */
  async function replaceAll() {
    if (!query()) { focus(); return 0; }
    const r = await TX.findRun.ask({ op: 'replace', text: TX.editor.get(), query: query(), opts: opts(), by: by() });
    if (r.error) { show(r); return 0; }
    if (!r.n) { show({ n: 0 }); g.SlopUI.toast(t('text.find.none')); return 0; }
    const what = t('text.find.replaced', { n: r.n, count: num(r.n) });
    TX.editor.set(r.text, what);
    g.SlopUndo.toast(what, () => TX.editor.undo());
    scan = null; count();
    return r.n;
  }
  /** Find shown (the panel's section; on a phone the sheet opens) with the cursor in it. */
  function focus(which = 'tx-find') {
    if (TX.panel) TX.panel.reveal('find');
    const el = $(which);
    setTimeout(() => { el.focus(); el.select(); }, 30);
  }
  /** A keyword from the list: found as a whole word, the first one selected. */
  async function search(term, { replace = false } = {}) {
    $('tx-find').value = term;
    TX.state.set({ find: { regex: false, wholeWord: true } });
    paintOpts();
    scan = null;
    await next(1);
    focus(replace ? 'tx-repl' : 'tx-find');
  }
  function paintOpts() {
    const o = opts();
    $('tx-f-re').checked = o.regex; $('tx-f-case').checked = o.matchCase; $('tx-f-word').checked = o.wholeWord;
  }
  function wire() {
    const f = $('tx-find'), rp = $('tx-repl');
    f.addEventListener('input', soon);
    f.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); if (e.altKey && (e.ctrlKey || e.metaKey)) replaceAll(); else next(e.shiftKey ? -1 : 1); }
      else if (e.key === 'Escape' && f.value === '') { e.preventDefault(); TX.editor.el.focus(); }
    });
    rp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (e.altKey && (e.ctrlKey || e.metaKey)) replaceAll(); else replaceOne();
    });
    const opt = (id, k) => $(id).addEventListener('change', (e) => { TX.state.set({ find: { [k]: e.target.checked } }); scan = null; soon(); });
    opt('tx-f-re', 'regex'); opt('tx-f-case', 'matchCase'); opt('tx-f-word', 'wholeWord');
    $('tx-f-next').addEventListener('click', () => next(1));
    $('tx-f-prev').addEventListener('click', () => next(-1));
    $('tx-f-one').addEventListener('click', replaceOne);
    $('tx-f-all').addEventListener('click', replaceAll);
    TX.editor.onChange((why) => { if (why !== 'select' && query()) { scan = null; soon(); } });
    TX.state.on(paintOpts);
    paintOpts();
  }
  TX.find = { wire, search, next, replaceOne, replaceAll, focus, count, status: () => last, query, set: (q, r) => { $('tx-find').value = q || ''; if (r != null) $('tx-repl').value = r; scan = null; return count(); } };
})(window);
