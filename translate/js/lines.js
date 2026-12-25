/* Slop Translate: the Line by line view. Each line (or subtitle cue, with its start time) of the original beside its
 * translation, to read them together and correct one line at a time: an edit here changes that line of the
 * translation (the box and the download follow). A line whose marks (a tag, a link, a kept term) the engine dropped and
 * that were put back at its end is marked "Check". Right-click (or the Menu key) on a line: Copy, Copy the original,
 * Translate again, Use the original. Classic script. Exposes SlopTranslate.lines = { render(), outsFromBox() }. */
(function (g) {
  'use strict';
  const T = g.SlopTranslate, U = T.util, S = T.state, $ = U.$, t = U.t;
  const MAX = 2000;

  /** After a hand edit in the box: the translation's lines read back, when it still has the source's shape. */
  function outsFromBox() {
    if (!S.model) return false;
    const text = $('tl-out').value;
    const back = T.units.build(text, S.model.kind);
    const src = S.model.units.filter((u) => !u.skip), got = back.units.filter((u) => !u.skip);
    if (src.length !== got.length) return false;
    const outs = new Array(S.model.units.length).fill(null);
    src.forEach((u, k) => { outs[u.i] = got[k].body; });
    S.outs = outs;
    return true;
  }
  /** One line of the translation changed here: the box gets the whole text again. */
  function edit(i, value) {
    S.outs[i] = value;
    delete S.flags[i];
    $('tl-out').value = T.units.rebuild(S.model, S.outs, { lang: S.to });
    S.edited = false;
    T.view.paint();
  }
  const fit = (ta) => { ta.rows = Math.min(8, Math.max(1, Math.ceil(ta.value.length / 52) + (ta.value.match(/\n/g) || []).length)); };

  function row(p) {
    const out = U.el('textarea', { class: 'tl-line-out', rows: 1, spellcheck: 'true', lang: S.to || null, dir: 'auto',
      'aria-label': t('translate.lines.out_aria', { n: p.label }), 'data-i': p.i });
    out.value = p.out == null ? '' : p.out;
    if (p.out == null) out.placeholder = S.busy ? t('translate.lines.waiting') : t('translate.lines.none');
    out.readOnly = S.busy;
    out.addEventListener('input', () => { fit(out); edit(p.i, out.value); });
    fit(out);
    const flag = S.flags[p.i] ? U.el('span', { class: 'tl-flag', title: t('translate.lines.check_tip') }, t('translate.lines.check')) : null;
    return U.el('div', { class: 'tl-line' + (flag ? ' tl-line-flag' : ''), role: 'listitem', 'data-i': p.i },
      U.el('span', { class: 'tl-line-n' }, p.label, flag),
      U.el('p', { class: 'tl-line-src', lang: S.from === 'auto' ? (S.detected ? S.detected.lang : null) : S.from, dir: 'auto' }, p.src), out);
  }
  let shown = '';
  function render() {
    const box = $('tl-lines');
    if (!S.model || (!S.outs.some((x) => x != null) && !S.busy)) {
      box.replaceChildren(U.el('p', { class: 'tl-lines-note' }, t('translate.lines.empty')));
      shown = '';
      return;
    }
    if (S.edited && !outsFromBox()) {
      box.replaceChildren(U.el('p', { class: 'tl-lines-note' }, t('translate.lines.mismatch')));
      shown = '';
      return;
    }
    const pairs = T.units.pairs(S.model, S.outs);
    // the same rows already on screen: only their texts change (the focus and the caret stay where they are)
    const key = S.model.units.length + '|' + pairs.length + '|' + S.busy;
    if (key === shown) {
      for (const ta of box.querySelectorAll('.tl-line-out')) {
        if (ta === document.activeElement) continue;
        const i = +ta.dataset.i, v = S.outs[i] == null ? '' : S.outs[i];
        if (ta.value !== v) { ta.value = v; fit(ta); }
      }
      return;
    }
    shown = key;
    const rows = pairs.slice(0, MAX).map(row);
    if (pairs.length > MAX) rows.push(U.el('p', { class: 'tl-lines-note' }, t('translate.lines.capped', { n: MAX, total: pairs.length })));
    box.replaceChildren(...rows);
  }

  /* the right-click menu of a line (shared/ctxmenu.js); the Menu key and Shift+F10 open it on the focused line */
  function menu(target) {
    const r = target && target.closest && target.closest('.tl-line');
    if (!r || S.busy) return null;
    const i = +r.dataset.i, u = S.model && S.model.units[i];
    if (!u) return null;
    const copy = (s) => { if (navigator.clipboard) navigator.clipboard.writeText(s).then(() => U.toast(t('ui.copied')), () => {}); };
    return [
      { label: t('translate.lines.copy'), act: () => copy(S.outs[i] || ''), disabled: S.outs[i] == null },
      { label: t('translate.lines.copy_src'), act: () => copy(u.body) },
      '-',
      { label: t('translate.lines.again'), act: () => T.go.again(i) },
      { label: t('translate.lines.use_src'), act: () => { edit(i, u.body); shown = ''; render(); } },
    ];
  }
  if (g.SlopCtx) g.SlopCtx.bind($('tl-lines'), menu);
  T.lines = { render, outsFromBox, edit, reset: () => { shown = ''; } };
})(window);
