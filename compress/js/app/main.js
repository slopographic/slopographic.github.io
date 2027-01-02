/* Slop Compress: boot. The header (SlopAppBar: Add pictures…, and From Slop Drive… and Clear list in its menu, plus the
 * shell's buttons), the suite's List · View · Panel (shared/frame: the pictures on the left when there are two or more,
 * the before and after in the middle, the settings and the main button on the right; on a phone the pictures are the
 * screen, one opens over them, and the panel is a bottom sheet whose foot always shows), the drop zone of the empty page
 * with its sample (SlopDrop, spec 'compress'), a picture sent from another app (?drive=), settings from the address (the
 * task pages' links), and one redraw a frame for any change. Classic script, after the other parts. Sets SlopCompress.app:
 *   frame() bar() change(patch, key) remove(ids) clear() added() download() paint() */
(function (g) {
  'use strict';
  const S = g.SlopCompress, $ = (id) => S.$(id), t = (k, v) => S.t(k, v);
  let frame = null, bar = null, zone = null, queued = 0;

  const menu = () => [
    { id: 'drive', label: t('compress.bar.drive'), onClick: () => S.io.drive() },
    { id: 'clear', label: t('compress.bar.clear'), disabled: !S.items.count(), onClick: () => clear() },
  ];
  function barText() {
    bar.setSubtitle(t('compress.app.subtitle'));
    bar.setActions([{ id: 'open', label: t('compress.bar.open'), icon: 'open', onClick: () => S.io.pick() }]);
    bar.setMenu(menu());
  }

  /** A setting changed: one undo step, the queue follows, and the choice is kept in this browser. */
  function change(patch, key) {
    const cur = S.queue.settings(), next = S.settings.normalize(Object.assign({}, cur, patch));
    if (JSON.stringify(cur) === JSON.stringify(next)) { S.panel.sync(); return; }
    S.history.push(key);
    S.store.save(next);
    S.queue.set(next);
  }
  function remove(ids) {
    const gone = ids.map((id) => S.items.get(id)).filter(Boolean);
    if (!gone.length) return;
    S.history.push('remove');
    for (const x of gone) { S.items.remove(x.id); S.queue.dropped(x.id); }
    S.items.emit('list');
    g.SlopUI.toast(gone.length === 1 ? t('compress.toast.removed', { name: gone[0].name }) : t('compress.toast.removed_n', { n: gone.length }), 4000,
      { label: t('compress.toast.undo'), run: () => S.history.undo() });
  }
  function clear() {
    const n = S.items.count();
    if (!n) return;
    S.history.push('clear');
    for (const x of S.items.clear()) S.queue.dropped(x.id);
    S.items.emit('list');
    g.SlopUI.toast(t('compress.toast.cleared', { n }), 4000, { label: t('compress.toast.undo'), run: () => S.history.undo() });
  }
  /** After a batch came in: the new pictures follow the settings and are compressed; a phone shows the first one. */
  function added() {
    S.queue.refresh();
    S.items.emit('list');
    S.queue.start();
  }
  async function download() {
    try { await S.output.downloadZip(); } catch (e) { g.SlopUI.toast(t('compress.toast.zip_failed', { msg: e.message })); }
  }

  /** Everything that shows the state, redrawn once a frame however many changes came in. */
  function paint() {
    queued = 0;
    const n = S.items.count();
    frame.setList(n > 1);
    if (zone && zone.empty) zone.empty(!n);
    document.body.classList.toggle('has-items', n > 0);
    S.list.paint(); S.view.paint(); S.panel.sync();
    bar.setMenu(menu());
  }
  const schedule = () => { if (!queued) queued = g.requestAnimationFrame(paint); };

  function wireDrop() {
    S.io.register();
    zone = g.SlopDrop.attach($('cp-drop'), {
      intake: 'compress',
      targets: [$('cp-drop'), $('cp-view'), $('cp-list')],
      label: 'compress.drop.label',
      hint: 'compress.drop.hint',
      preview: { steps: ['compress.drop.step1', 'compress.drop.step2', 'compress.drop.step3'] },
      sample: { label: 'compress.drop.sample', files: () => S.sample() },
    });
  }
  /** Settings from the address, which the task pages link with: ?format=png, ?png=lossless, ?quality=70, ?kb=200 (a
   *  file size), ?resize=long&size=1920, ?meta=keep. They change this visit only, on top of the last settings. */
  function fromAddress(s) {
    const q = new URLSearchParams(g.location.search), p = {};
    for (const k of ['format', 'png', 'resize', 'meta', 'mode']) if (q.has(k)) p[k] = q.get(k);
    if (q.has('quality')) p.quality = Number(q.get('quality'));
    if (q.has('kb')) { p.target = Number(q.get('kb')); p.mode = 'size'; }
    if (q.has('size') && p.resize && p.resize !== 'none') p[p.resize] = Number(q.get('size'));
    return Object.keys(p).length ? S.settings.normalize(Object.assign({}, s, p)) : s;
  }
  function boot() {
    bar = g.SlopAppBar.mount($('cp-bar'), { home: '../', title: 'Slop Compress', subtitle: t('compress.app.subtitle'), actions: [], menu: [] });   // i18n-ignore: the app's name
    frame = g.SlopFrame.mount($('cp-main'), { list: $('cp-list'), view: $('cp-view'), panel: $('cp-panel'), panelLabel: 'compress.panel.title', listLabel: 'compress.list.label',
      storageKey: 'compress', command: false, phone: '(max-width: 860px)', phoneButton: false, width: 330, min: 290, max: 480, listWidth: 300, listMin: 240, listMax: 460 });
    const settings = fromAddress(S.store.load());
    S.queue.set(settings);
    S.panel.mount($('cp-panel'));
    S.view.wire(); S.list.wire();
    wireDrop();
    barText();
    $('cp-settings-open').addEventListener('click', () => frame.openSheet());
    S.items.on(schedule);
    const mq = g.matchMedia('(max-width: 860px)');
    if (mq.addEventListener) mq.addEventListener('change', schedule);
    S.onLang(() => { barText(); S.panel.redraw(); schedule(); });
    paint();
    if (g.SlopHub) g.SlopHub.register('compress');
    g.SlopIntake.launch({ to: 'compress' });
  }
  S.app = { frame: () => frame, bar: () => bar, change, remove, clear, added, download, paint };
  document.addEventListener('DOMContentLoaded', () => {
    try { boot(); } catch (e) { console.error(e); if (g.SlopUI) g.SlopUI.toast(t('compress.app.start_failed', { msg: e.message })); }
    document.body.classList.add('ready');
  });
})(window);
