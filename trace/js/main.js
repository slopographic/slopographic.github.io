/* Slop Trace: boot. The header (SlopAppBar: Open picture, plus the shell's buttons), the suite's View · Panel
 * (shared/frame, SlopFrame: the picture and its trace in the middle, the settings and Download SVG on the right; on a
 * phone the panel is a bottom sheet whose foot always shows; its show/hide button ends the view's toolbar), the drop zone of the empty page (SlopDrop, spec 'trace',
 * with the logo sample; the pen drawing beside it), a picture sent from another app (?drive=), and the redraws on every
 * change. colourful(img): whether a picture is traced in colour when it comes in (js/io.js take). Classic script, after
 * the other parts. */
(function (g) {
  'use strict';
  const A = g.SlopTraceApp, S = A.state, $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let frame = null, bar = null, zone = null;

  function actions() { return [{ id: 'open', label: t('trace.app.open'), icon: 'open', primary: true, onClick: () => A.io.pick() }]; }
  function barText() { bar.setSubtitle(t('trace.app.subtitle')); bar.setActions(actions()); }
  /** True when a good share of the picture has colour in it (not greys, blacks and whites). */
  function colourful(img) {
    const d = img.data, step = Math.max(1, Math.floor(d.length / 4 / 40000)) * 4;
    let n = 0, coloured = 0;
    for (let j = 0; j < d.length; j += step) {
      if (d[j + 3] < 128) continue;
      n++;
      if (Math.max(d[j], d[j + 1], d[j + 2]) - Math.min(d[j], d[j + 1], d[j + 2]) > 40) coloured++;
    }
    return n > 0 && coloured / n > 0.03;
  }
  /** After a picture came in: on a phone the view shows (the preset that suits it is chosen as it comes in, js/io.js). */
  function added() { if (frame && S.pic) frame.showView(); }
  function wireDrop() {
    A.io.register();
    zone = g.SlopDrop.attach($('tr-drop'), {
      intake: 'trace',
      targets: [$('tr-drop'), $('tr-view')],
      label: 'trace.drop.label',
      hint: 'trace.drop.hint',
      preview: { steps: ['trace.drop.step1', 'trace.drop.step2', 'trace.drop.step3'] },
      sample: { label: 'trace.drop.sample', files: () => A.sample('logo') },
    });
    $('tr-sample-drawing').addEventListener('click', () => A.sample('drawing').then((f) => g.SlopIntake.sample(f, { to: 'trace' })));
  }
  function boot() {
    bar = g.SlopAppBar.mount($('tr-bar'), { home: '../', title: 'Slop Trace', subtitle: t('trace.app.subtitle'), actions: actions(), menu: [] });   // i18n-ignore: the app's name
    frame = g.SlopFrame.mount($('tr-main'), { list: null, view: $('tr-view'), panel: $('tr-panel'), panelLabel: 'ui.settings',
      storageKey: 'trace', button: '.tr-tools-end', phone: '(max-width: 860px)', phoneButton: false, width: 320, min: 280, max: 460 });
    const mq = g.matchMedia('(max-width: 860px)');
    if (mq.addEventListener) mq.addEventListener('change', () => A.panel.footer());
    A.panel.mount($('tr-panel'));
    A.view.wire();
    wireDrop();
    A.run.start();
    S.on((kind) => {
      if (kind === 'opts') A.panel.redraw();
      else A.panel.paint();
      if (kind === 'picture' && zone && zone.empty) zone.empty(!S.pic);
    });
    A.panel.redraw(true);
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => { barText(); A.panel.redraw(true); A.view.paint(); });
    if (g.SlopHub) g.SlopHub.register('trace');
    g.SlopIntake.launch({ to: 'trace' });
  }
  A.app = { frame: () => frame, added, bar: () => bar, colourful };
  document.addEventListener('DOMContentLoaded', () => {
    try { boot(); } catch (e) { console.error(e); if (g.SlopUI) g.SlopUI.toast(t('trace.app.start_failed')); }
    document.body.classList.add('ready');
  });
})(window);
