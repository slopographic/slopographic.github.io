/* Slop Text: boot. The header (SlopAppBar: Open… only, plus the shell's buttons; its ⋯ menu has the sample, Clear and
 * Undo), the suite's View · Panel layout (shared/frame, SlopFrame: the counts, the text, the keywords and Compare in the
 * middle; the tools on the right with Copy text at their foot; a bottom sheet on phones whose foot always shows), the
 * saved draft (js/state.js), the one way in (js/io.js: spec 'text') and a file sent from another app (?drive=).
 * Runs at once: the page's elements are above it. Classic script, after the other parts. */
(function (g) {
  'use strict';
  const TX = (g.TX = g.TX || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const $ = (id) => document.getElementById(id);
  let bar = null, frame = null;

  const open = () => g.SlopIntake.pick({ to: 'text' });
  /** The header's words and the ⋯ menu (Undo names the step it would take back). */
  function barText() {
    const E = TX.editor, next = E.history ? E.history.next : '', has = !!E.get();
    bar.setSubtitle(t('text.app.subtitle'));
    bar.setActions([{ id: 'open', label: t('text.app.open'), icon: 'open', onClick: open }]);
    bar.setMenu([
      { id: 'sample', label: t('text.app.sample'), onClick: () => TX.io.sample() },
      { id: 'clear', label: t('text.app.clear'), disabled: !has, onClick: clear },
      { separator: true },
      { id: 'undo', label: next ? t('text.app.undo_what', { what: next }) : t('text.app.undo'), icon: 'undo', disabled: !next, onClick: () => TX.editor.undo() },
    ]);
  }
  function clear() {
    if (!TX.editor.get()) return;
    TX.editor.set('', t('text.app.cleared'));
    TX.state.setName('');
    g.SlopUndo.toast(t('text.app.cleared'), () => TX.editor.undo());
  }
  function boot() {
    bar = g.SlopAppBar.mount($('tx-bar'), {
      home: '../', title: 'Slop Text', subtitle: t('text.app.subtitle'),   // i18n-ignore: the app's name
      actions: [{ id: 'open', label: t('text.app.open'), icon: 'open', onClick: open }], menu: [],
    });
    frame = g.SlopFrame.mount($('tx-main'), { list: null, view: $('tx-view'), panel: $('tx-panel'), panelLabel: 'text.panel.title',
      storageKey: 'text', command: false, phone: '(max-width: 860px)', phoneButton: false, width: 320, min: 280, max: 480 });
    TX.editor.wire();
    TX.panel.mount($('tx-panel'), frame);
    TX.stats.wire(); TX.kw.wire(); TX.find.wire(); TX.compare.wire();
    TX.io.register();
    $('tx-open2').addEventListener('click', open);
    $('tx-sample').addEventListener('click', () => TX.io.sample());
    let menuTimer = 0;
    TX.editor.onChange((why) => { if (why !== 'select') { clearTimeout(menuTimer); menuTimer = setTimeout(barText, 200); } });
    barText();
    // a language change: the header, the panel's sections and every text drawn by script, in the new language
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => { barText(); TX.panel.redraw(); TX.stats.paint(); TX.kw.paint(); TX.compare.paint(); });
    if (g.SlopHub) g.SlopHub.register('text');
    TX.main.ready = TX.state.restore().then((d) => {
      // the saved draft comes back first; a file sent here (?drive=) then asks to add or replace, as any file does
      if (d && typeof d.text === 'string' && d.text && !TX.editor.get()) TX.editor.load(d.text);
      if (d && typeof d.other === 'string' && d.other) { $('tx-other').value = d.other; TX.compare.open(true); }
      TX.stats.paint();
      TX.panel.footer(); barText();
      return g.SlopIntake.launch({ to: 'text' });
    }).catch((e) => console.error(e)).then(() => true);
  }
  TX.main = { frame: () => frame, bar: () => bar, clear, ready: null };
  try { boot(); } catch (e) { console.error(e); if (g.SlopUI) g.SlopUI.toast(t('text.app.start_failed', { why: e.message })); }
  document.body.classList.add('ready');
})(window);
