/* Slop Collage: boot. The header (SlopAppBar: Open… and From Slop Drive…, plus the shell's buttons), the suite's View ·
 * Panel layout (shared/frame, SlopFrame: the collage, its toolbar and the photo strip in the middle; the settings and
 * Download on the right; a bottom sheet on phones whose foot always shows), the drop zone (SlopDrop, spec 'collage': a
 * drop on a cell goes into it), the right-click menu of a cell (SlopCtx), a photo sent from another app (?drive=) and
 * the toolbar (Undo, Redo, Shuffle, Start over) with the line that says what the collage holds. Classic script, after
 * the other parts. */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {}), C = g.SlopCollage;
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let frame = null, zone = null, bar = null;

  const actions = () => [
    { id: 'open', label: t('collage.app.open'), icon: 'open', onClick: () => CL.act.add(null) },
    { id: 'drive', label: t('collage.app.drive'), onClick: () => CL.act.drive(null) },
  ];
  function barText() { bar.setSubtitle(t('collage.app.subtitle')); bar.setActions(actions()); }
  function wireDrop() {
    CL.io.register();
    zone = g.SlopDrop.attach($('cl-drop'), {
      intake: 'collage',
      targets: [$('cl-drop'), $('cl-board')],
      data: (e) => { const i = CL.stage.hitAt(e); return i >= 0 ? { cell: i } : undefined; },
      label: 'collage.drop.label',
      hint: 'collage.drop.hint',
      preview: { steps: ['collage.drop.step1', 'collage.drop.step2', 'collage.drop.step3'] },
      sample: { label: 'collage.drop.sample', files: () => CL.io.sample() },
    });
  }
  /** The toolbar's buttons and the status line: what the collage holds, or what a waiting swap needs. */
  function toolbar() {
    const S = CL.state, d = S.get(), n = C.doc.filled(d), extra = d.extra.length, from = S.swapFrom();
    const und = $('cl-undo'), red = $('cl-redo');
    und.disabled = !S.canUndo(); red.disabled = !S.canRedo();
    und.title = S.canUndo() ? t('collage.bar.undo_what', { what: S.undoLabel() }) : t('collage.bar.undo');
    red.title = S.canRedo() ? t('collage.bar.redo_what', { what: S.redoLabel() }) : t('collage.bar.redo');
    $('cl-shuffle').disabled = n < 2;
    $('cl-clear').disabled = !n && !extra;
    const st = $('cl-status');
    st.textContent = from >= 0 ? t('collage.bar.swap_pick', { i: from + 1 })
      : !n ? t('collage.bar.empty') : t('collage.bar.filled', { n, of: d.cells.length }) + (extra ? ' ' + t('collage.bar.extra', { n: extra }) : '');
    st.classList.toggle('is-swap', from >= 0);
    if (zone && zone.empty) zone.empty(!n && !extra && !CL.photos.count());
    document.body.classList.toggle('cl-has', !!(n || extra));
  }
  function wireBar() {
    $('cl-undo').addEventListener('click', () => CL.act.undo());
    $('cl-redo').addEventListener('click', () => CL.act.redo());
    $('cl-shuffle').addEventListener('click', () => CL.act.shuffle());
    $('cl-clear').addEventListener('click', () => CL.act.clear());
    CL.state.on((k) => { if (k !== 'live') toolbar(); });
  }
  /** Right-click, the Menu key, Shift+F10 or a long press on a cell: its menu. */
  function wireMenu() {
    if (!g.SlopCtx) return;
    g.SlopCtx.bind(CL.stage.layer(), (target, ev) => {
      const b = target && target.closest && target.closest('.cl-cell');
      if (!b) return null;
      const i = Number(b.dataset.i);
      CL.state.select(i);
      return CL.act.menu(i);
    });
  }
  function added() { if (zone && zone.empty) zone.empty(false); }
  /** A link that sets the collage up (a task page's Open): ?size=<page size>&land=1, ?layout=<layout id> or ?n=<photos>. */
  function presets() {
    const q = new URLSearchParams(location.search), size = q.get('size'), layout = q.get('layout'), n = Number(q.get('n'));
    const before = CL.state.get();
    let d = before;
    if (size && C.sizes.PRESETS.some((p) => p.id === size && p.group !== 'custom')) d = C.doc.look(d, { size: { id: size, land: q.get('land') === '1' } }, C.templates, C.sizes, C.sizes.aspect({ id: size }));
    const tpl = layout && C.templates.byId(layout) ? layout : n >= 2 && n <= 9 ? C.templates.first(n).id : null;
    if (tpl) d = C.doc.setTemplate(d, tpl, C.templates, C.sizes.aspect(d.size));
    if (d !== before) CL.state.restore(JSON.stringify(d));
  }
  function boot() {
    bar = g.SlopAppBar.mount($('cl-bar'), { home: '../', title: 'Slop Collage', subtitle: t('collage.app.subtitle'), actions: actions(), menu: [] });
    frame = g.SlopFrame.mount($('cl-main'), { list: null, view: $('cl-view'), panel: $('cl-panel'), panelLabel: 'collage.panel.title',
      storageKey: 'collage', command: false, phone: '(max-width: 860px)', phoneButton: false, width: 320, min: 280, max: 480 });
    presets();
    CL.stage.mount();
    CL.drag.mount(); CL.keys.mount(); CL.tray.mount();
    CL.panel.mount($('cl-panel'));
    wireDrop(); wireBar(); wireMenu();
    toolbar();
    // a language change: the header, the panel's controls and every word drawn from the state, in the new language
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => { barText(); CL.panel.redraw(); CL.stage.paint(); toolbar(); });
    if (g.SlopHub) g.SlopHub.register('collage');
    g.SlopIntake.launch({ to: 'collage' });
  }
  CL.main = { frame: () => frame, zone: () => zone, added, toolbar };
  document.addEventListener('DOMContentLoaded', () => {
    try { boot(); } catch (e) { console.error(e); if (g.SlopUI) g.SlopUI.toast(t('collage.app.start_failed', { msg: e.message })); }
    document.body.classList.add('ready');
  });
})(window);
