/* Slop Diagram: boot. The header (SlopAppBar: Open… only, plus the shell's buttons), the suite's View · Panel layout
 * (shared/frame, SlopFrame: the bar, the canvas and the text mode in the middle; the panel on the right with Download at
 * its foot; a bottom sheet on phones whose foot always shows), the canvas's parts (js/render.js, view.js, pointer.js,
 * keys.js, edit.js, menu.js), the text mode, the files in (SlopIntake, spec 'diagram', also ?drive= from another app) and
 * the redraw on every change. Classic script, after the other parts. */
(function (g) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let bar = null, frame = null, lastMode = null;

  const actions = () => [{ id: 'open', label: t('diagram.app.open'), icon: 'open', onClick: () => g.SlopIntake.pick({ to: 'diagram' }) }];
  function barText() { bar.setSubtitle(t('diagram.app.subtitle')); bar.setActions(actions()); }
  /** The middle in the chosen view: Diagram, Split (the text beside the canvas; above it on a phone) or Text. */
  function mode() {
    const DG = g.DG, m = DG.state.ui().mode, work = $('dg-work');
    work.dataset.mode = m;
    $('dg-textpane').hidden = m === 'diagram';
    $('dg-stage').hidden = m === 'text';
    if (lastMode && lastMode !== m && m !== 'text') DG.view.fit();   // the canvas changed size: show it all (reading its size lays the page out)
    if (m === 'text' && lastMode !== 'text' && DG.edit.isOpen()) DG.edit.commit();
    lastMode = m;
    DG.view.apply();
  }
  function boot() {
    const DG = g.DG, S = DG.state;
    bar = g.SlopAppBar.mount($('dg-bar'), { home: '../', title: 'Slop Diagram', subtitle: t('diagram.app.subtitle'), actions: actions(), menu: [] });   // i18n-ignore: the app's name
    frame = g.SlopFrame.mount($('dg-main'), { list: null, view: $('dg-view'), panel: $('dg-panel'), panelLabel: 'ui.settings',
      storageKey: 'diagram', command: false, phone: '(max-width: 900px)', phoneButton: false, width: 300, min: 260, max: 480 });
    const stage = $('dg-stage'), world = DG.render.mount($('dg-svg'));
    DG.view.mount(stage, world);
    DG.pointer.mount(stage);
    DG.keys.mount(stage, $('dg-status'));
    DG.edit.mount(stage, $('dg-inline'));
    DG.menu.mount(stage);
    DG.toolbar.mount($('dg-tools'), $('dg-empty'));
    DG.textmode.mount($('dg-textpane'), $('dg-text'), $('dg-text-errors'));
    DG.panel.mount($('dg-panel'));
    DG.io.register();
    // a drag redraws only the links of what moves when the diagram is big; everything else at once
    S.on('doc', (info) => {
      const doc = S.doc();
      if (info.preview && doc.edges.length > 120) {
        const ids = new Set(S.nodes().map((n) => n.id));
        DG.render.schedule({ only: doc.edges.filter((e) => ids.has(e.from) || ids.has(e.to)).map((e) => e.id) });
      } else DG.render.schedule();
    });
    S.on('sel', () => DG.render.marks());
    S.on('ui', mode);
    DG.view.on(() => { DG.render.overlay(); DG.edit.place(); });
    mode();
    DG.render.draw();
    DG.view.fit();
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => { barText(); DG.render.draw(); });
    if (g.SlopHub) g.SlopHub.register('diagram');
    g.SlopIntake.launch({ to: 'diagram' });
  }
  g.DG.main = { frame: () => frame, mode };
  document.addEventListener('DOMContentLoaded', () => {
    try { boot(); } catch (e) { console.error(e); if (g.SlopUI) g.SlopUI.toast(t('diagram.app.start_failed', { msg: e.message })); }
    document.body.classList.add('ready');
  });
})(window);
