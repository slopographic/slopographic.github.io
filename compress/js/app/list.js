/* Slop Compress: the list of pictures (left; the page itself on a phone). A summary line (how many, before → after, the
 * saving), then one row per picture: its thumbnail, name, file size before and after, what it is doing, the saving,
 * and Download and ⋯ (Open in…, Save to Slop Drive…, Remove). A click shows the picture; Up and Down move through the
 * rows, Delete removes one (Ctrl+Z puts it back); a right-click, the Menu key or Shift+F10 opens the row's menu
 * (SlopCtx). Built with SlopUI.el, so file names are never read as HTML. Classic script; sets SlopCompress.list:
 *   wire() paint() summary() -> text   menu(item) -> items */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const $ = (id) => S.$(id), t = (k, v) => S.t(k, v), el = (...a) => S.el(...a);

  function stateOf(x) {
    if (x.status === 'error') return x.err;
    if (x.status === 'working') return x.step || t('compress.step.compressing');
    if (x.status === 'waiting') return S.queue.paused() ? t('compress.list.paused') : t('compress.list.waiting');
    if (x.out && x.out.kept) return t('compress.list.kept');
    return x.out && x.out.notes.length ? x.out.notes[0] : '';
  }
  function row(x, chosen) {
    const o = x.status === 'done' ? x.out : null, saved = o ? S.size.saving(x.size, o.size) : 0;
    const sizes = o ? t('compress.list.sizes', { before: S.fmtBytes(x.size), after: S.fmtBytes(o.size) }) : S.fmtBytes(x.size);
    const badge = o ? el('span', { class: 'cp-badge ' + (saved > 0.005 ? 'is-good' : saved < -0.005 ? 'is-bad' : ''), 'aria-hidden': 'true' }, S.pct(x.size, o.size)) : null;
    const label = o ? t('compress.list.row_done', { name: x.name, sizes, pct: S.pct(x.size, o.size) }) : t('compress.list.row', { name: x.name, state: stateOf(x) || sizes });
    return el('li', { class: 'cp-row' + (chosen ? ' is-chosen' : '') + ' is-' + x.status, 'data-id': x.id },
      el('button', { type: 'button', class: 'cp-pick', 'data-act': 'show', 'aria-current': chosen ? 'true' : null, 'aria-label': label, title: x.name },
        el('img', { class: 'cp-thumb', src: x.thumb, alt: '', draggable: 'false' }),
        el('span', { class: 'cp-meta' },
          el('span', { class: 'cp-rname' }, x.name),
          el('span', { class: 'cp-sizes' }, sizes),
          el('span', { class: 'cp-state' + (x.status === 'error' ? ' is-error' : '') }, stateOf(x))),
        badge,
        x.status === 'working' ? el('span', { class: 'cp-run', 'aria-hidden': 'true' }) : null),
      el('span', { class: 'cp-acts' },
        el('button', { type: 'button', class: 'sui-btn cp-icon', 'data-act': 'dl', disabled: !o, title: t('compress.list.download'), 'aria-label': t('compress.list.download_name', { name: x.name }) }, '↓'),
        el('button', { type: 'button', class: 'sui-btn cp-icon', 'data-act': 'more', 'aria-haspopup': 'menu', title: t('compress.list.more'), 'aria-label': t('compress.list.more_name', { name: x.name }) }, '⋯')));
  }

  /** "6 pictures · 14.2 MB → 3.1 MB · 78% smaller" */
  function summary() {
    const s = S.items.totals();
    if (!s.n) return '';
    const parts = [t('compress.list.count', { n: s.n })];
    if (s.done) {
      parts.push(t('compress.list.sizes', { before: S.fmtBytes(s.before), after: S.fmtBytes(s.after) }));
      const k = S.size.saving(s.before, s.after);
      parts.push(k >= 0 ? t('compress.list.saved', { pct: Math.round(k * 100) }) : t('compress.list.bigger', { pct: Math.round(-k * 100) }));
      if (s.done < s.n) parts.push(t('compress.list.done_of', { done: s.done, n: s.n }));
    }
    return parts.join(' · ');
  }

  let painted = '';
  function paint() {
    const items = S.items.all(), sel = S.items.selected(), box = $('cp-rows');
    const had = box.contains(document.activeElement) ? document.activeElement.closest('.cp-row') : null, focusId = had && had.dataset.id, act = had && document.activeElement.dataset.act;
    box.replaceChildren(...items.map((x) => row(x, sel && sel.id === x.id)));
    $('cp-sum').textContent = summary();
    if (focusId) {   // the focus stays on the same button of the same row across a redraw
      const li = box.querySelector(`[data-id="${focusId}"]`), b = li && (li.querySelector(`[data-act="${act}"]`) || li.querySelector('.cp-pick'));
      if (b) b.focus({ preventScroll: true });
    }
    const chosen = box.querySelector('.is-chosen');
    if (chosen && painted !== (sel && sel.id)) { chosen.scrollIntoView({ block: 'nearest' }); painted = sel && sel.id; }
  }

  /** What a picture's menu holds (the ⋯ button, a right-click, the Menu key). */
  function menu(x) {
    const O = S.output, out = x.status === 'done' && x.out;
    const items = [
      { label: t('compress.list.download'), disabled: !out, act: () => O.downloadOne(x) },
      ...(out ? O.openIn(x) : []),
    ];
    if (x.status === 'error') items.push({ label: t('compress.list.retry'), act: () => { x.status = 'waiting'; x.err = ''; S.queue.start(); S.items.emit('item'); } });
    items.push('-', { label: t('compress.list.remove'), act: () => S.app.remove([x.id]) });
    return items;
  }
  function openMenu(x, at) {
    const r = at.getBoundingClientRect();
    g.SlopUI.menu(menu(x), r.left, r.bottom + 4);
  }
  function show(id) {
    S.items.select(id);
    S.items.emit('select');
    if (S.app.frame().isPhone()) S.app.frame().showView();
  }

  function wire() {
    const box = $('cp-rows');
    box.addEventListener('click', (e) => {
      const li = e.target.closest('.cp-row'), b = e.target.closest('[data-act]');
      if (!li || !b || b.disabled) return;
      const x = S.items.get(li.dataset.id);
      if (!x) return;
      if (b.dataset.act === 'show') show(x.id);
      else if (b.dataset.act === 'dl') S.output.downloadOne(x);
      else if (b.dataset.act === 'more') openMenu(x, b);
    });
    box.addEventListener('keydown', (e) => {
      const li = e.target.closest('.cp-row');
      if (!li || !e.target.classList.contains('cp-pick')) return;
      const rows = [...box.children], i = rows.indexOf(li);
      const go = (j) => { const r = rows[j]; if (r) { e.preventDefault(); S.items.select(r.dataset.id); S.items.emit('select'); r.querySelector('.cp-pick').focus(); } };
      if (e.key === 'ArrowDown') go(i + 1);
      else if (e.key === 'ArrowUp') go(i - 1);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(rows.length - 1);
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); S.app.remove([li.dataset.id]); }
    });
    if (g.SlopCtx) g.SlopCtx.bind(box, (target) => {
      const li = target && target.closest && target.closest('.cp-row'), x = li && S.items.get(li.dataset.id);
      return x ? menu(x) : null;
    });
    $('cp-add').addEventListener('click', () => S.io.pick());
  }

  S.list = { wire, paint, summary, menu };
})(window);
