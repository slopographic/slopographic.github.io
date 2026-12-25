/* Slop Text: the counts above the text box (core/count.js), live: a short text at the next frame, a long one a moment
 * after the last key (the longer the text, the longer the wait, so typing never stutters). The selection's own counts
 * show under them while part of the text is selected. Copy counts puts them all on the clipboard as lines of text.
 * TX.stats = { wire, paint(now), last() → { text, stats, list }, summary() → text, time(sec) → '2 min 5 s', onPaint(fn) }.
 * Classic script. */
(function (g) {
  'use strict';
  const TX = (g.TX = g.TX || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const num = (n) => (g.SlopI18n ? g.SlopI18n.num(n) : String(n));
  const $ = (id) => document.getElementById(id);
  const C = () => g.SlopText.count;
  const TILES = ['words', 'chars', 'nospace', 'sentences', 'paragraphs', 'lines', 'read', 'speak'];
  const fns = new Set();
  let last = { text: null, stats: null, list: [] }, timer = 0, raf = 0, rafSel = 0;

  /** A duration in the page's language: 45 s, 2 min 5 s, 1 h 4 min. */
  function time(sec) {
    const d = C().duration(sec);
    if (d.m >= 60) return t('text.stat.hours', { h: num(Math.floor(d.m / 60)), m: num(d.m % 60) });
    return d.m ? t('text.stat.min_sec', { m: num(d.m), s: num(d.s) }) : t('text.stat.sec', { s: num(d.s) });
  }
  function compute() {
    const text = TX.editor.get();
    if (last.text === text && last.opts === JSON.stringify(TX.state.countOpts())) return last;
    const o = TX.state.countOpts(), c = C();
    const list = c.words(text, o.locale);
    const s = c.stats(text, Object.assign({ list }, o));
    last = { text, stats: s, list, opts: JSON.stringify(o) };
    return last;
  }
  function value(id, s) {
    if (id === 'read') return time(s.readSec);
    if (id === 'speak') return time(s.speakSec);
    return num({ words: s.words, chars: s.chars, nospace: s.charsNoSpace, sentences: s.sentences, paragraphs: s.paragraphs, lines: s.lines }[id]);
  }
  /** The tiles and the selection's line, now. */
  function paint() {
    clearTimeout(timer); timer = 0;
    const { stats } = compute();
    for (const id of TILES) { const el = $('tx-n-' + id); if (el) el.textContent = value(id, stats); }
    paintSel();
    fns.forEach((fn) => fn(last));
  }
  function paintSel() {
    const el = $('tx-sel'), E = TX.editor, s = E.selection();
    if (s.start === s.end) { el.textContent = ''; el.hidden = true; return; }
    const part = E.get().slice(s.start, s.end), c = C(), loc = TX.state.locale();
    const w = c.words(part, loc).length, ch = c.graphemes(part, loc);
    el.textContent = t('text.stat.sel', { n: w, words: num(w), chars: num(ch) });
    el.hidden = false;
  }
  /** Again soon: at once for a short text, later for a long one. */
  function soon(why) {
    if (why === 'select') { if (!rafSel) rafSel = requestAnimationFrame(() => { rafSel = 0; paintSel(); if (TX.panel) TX.panel.scope(); }); return; }
    const n = TX.editor.get().length, wait = n < 20000 ? 0 : n < 200000 ? 150 : 450;
    clearTimeout(timer);
    if (!wait) { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); return; }
    timer = setTimeout(paint, wait);
  }
  /** The counts as lines of text, in the page's language. */
  function summary() {
    const { stats } = compute();
    return TILES.map((id) => `${t('text.stat.' + id + '_long')}: ${value(id, stats)}`).join('\n');
  }
  async function copy() {
    const text = summary();
    try { await navigator.clipboard.writeText(text); g.SlopUI.toast(t('text.stat.copied')); } catch (e) { g.SlopUI.toast(t('text.out.copy_failed')); }
    return text;
  }
  function wire() {
    TX.editor.onChange(soon);
    TX.state.on(() => paint());
    $('tx-copy-counts').addEventListener('click', copy);
    // a right-click (or the Menu key) on a count: copy it, or all of them
    if (g.SlopCtx) g.SlopCtx.bind($('tx-tiles'), (target) => {
      const tile = target.closest && target.closest('.tx-tile');
      if (!tile) return null;
      const id = tile.dataset.stat, v = value(id, compute().stats);
      return [{ label: t('text.stat.copy_one', { what: t('text.stat.' + id + '_long') }), act: () => navigator.clipboard.writeText(v).then(() => g.SlopUI.toast(t('text.stat.copied_one', { v })), () => g.SlopUI.toast(t('text.out.copy_failed'))) },
        { label: t('text.stat.copy'), act: copy }];
    });
    paint();
  }
  TX.stats = { wire, paint, soon, last: compute, summary, copy, time, onPaint: (fn) => { fns.add(fn); return () => fns.delete(fn); } };
})(window);
