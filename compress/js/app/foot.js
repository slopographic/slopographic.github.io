/* Slop Compress: the panel's foot and its Results. The main button is always the next step: Add pictures… on an empty
 * page, Cancel while pictures are being made (Esc), Compress N pictures after a cancel (Ctrl+Enter), and Download all
 * (ZIP) or Download once everything is done (Ctrl+S). Beside it (on a phone, under More): Download each, Save to Slop
 * Drive… and Open in… for the picture on show. Results: how many, the size before and after and the saving, and Clear
 * list. Classic script; sets SlopCompress.foot: paint() main() */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const t = (k, v) => S.t(k, v), el = (...a) => S.el(...a);

  /** What the main button does now: 'add' | 'cancel' | 'run' | 'download'. */
  function state() {
    const items = S.items.all();
    if (!items.length) return 'add';
    if (S.queue.busy() && items.some((x) => x.status === 'working' || x.status === 'waiting')) return 'cancel';
    if (items.some((x) => x.status === 'waiting' || (x.status === 'error' && !x.err))) return 'run';
    return S.output.done().length ? 'download' : 'run';
  }
  function main() {
    const st = state();
    if (st === 'add') return S.io.pick();
    if (st === 'cancel') return S.queue.cancel();
    if (st === 'run') return S.queue.start();
    return S.app.download();
  }
  function results() {
    const box = S.panel.parts() && S.panel.parts().results;
    if (!box) return;
    const s = S.items.totals(), k = S.size.saving(s.before, s.after);
    const row = (a, b, cls) => el('div', { class: 'cp-res-row' + (cls ? ' ' + cls : '') }, el('span', {}, a), el('strong', {}, b));
    box.replaceChildren(
      ...(s.n ? [row(t('compress.res.pictures'), s.done < s.n ? t('compress.list.done_of', { done: s.done, n: s.n }) : String(s.n))] : [el('p', { class: 'sf-note' }, t('compress.res.none'))]),
      ...(s.done ? [row(t('compress.res.before'), S.fmtBytes(s.before)), row(t('compress.res.after'), S.fmtBytes(s.after)),
        row(t('compress.res.saved'), k >= 0 ? t('compress.res.saved_value', { pct: Math.round(k * 100), size: S.fmtBytes(s.before - s.after) }) : t('compress.list.bigger', { pct: Math.round(-k * 100) }), k >= 0 ? 'is-good' : 'is-bad')] : []),
      ...(s.n ? [el('button', { type: 'button', class: 'sui-btn cp-clear', id: 'cp-clear', onclick: () => S.app.clear() }, t('compress.res.clear'))] : []));
  }
  function paint() {
    const side = S.panel.side();
    if (!side) return;
    results();
    const st = state(), n = S.items.count(), out = S.output.done(), sel = S.items.selected(), fr = S.app && S.app.frame(), phone = !!(fr && fr.isPhone());
    const waiting = S.queue.waiting();
    const label = st === 'add' ? t('compress.foot.add') : st === 'cancel' ? t('compress.foot.cancel') : st === 'run' ? t('compress.foot.run', { n: waiting || n })
      : out.length > 1 ? t('compress.foot.zip', { n: out.length }) : t('compress.foot.download');
    const keys = { add: 'Ctrl+O', cancel: 'Esc', run: 'Ctrl+Enter', download: 'Ctrl+S' }[st];   // i18n-ignore: keyboard keys
    const primary = { id: 'cp-go', label, primary: true, title: keys, run: main };
    const each = { id: 'cp-each', label: t('compress.foot.each'), disabled: out.length < 2, run: () => S.output.downloadEach() };
    const drive = { id: 'cp-drive', label: t('compress.foot.drive'), disabled: !out.length, run: () => S.output.saveDrive().catch((e) => g.SlopUI.toast(t('compress.toast.save_failed', { msg: e.message }))) };
    const openIn = { id: 'cp-openin', label: t('compress.foot.open_in'), disabled: !(sel && sel.out && sel.status === 'done'), menu: () => S.output.openIn(S.items.selected()) };
    const noteText = st === 'cancel' ? t('compress.foot.working', { done: S.items.totals().done, n }) : n ? S.list.summary() : t('compress.foot.empty');
    if (phone) {
      side.footer([primary, { id: 'cp-more', label: t('compress.foot.more'), disabled: !out.length,
        menu: () => [{ label: each.label, disabled: each.disabled, act: each.run }, { label: drive.label, act: drive.run }, ...S.output.openIn(S.items.selected())] }],
      { more: t('compress.panel.settings'), note: noteText });
    } else side.footer([primary, ...(st === 'download' || out.length ? [each, drive, openIn] : [])], { stack: true, more: t('compress.panel.settings'), note: noteText });
  }

  S.foot = { paint, main, state };
})(window);
