/* Slop Wheel: boot. The header (SlopAppBar: Open… only, plus the shell's buttons), the suite's View · Panel layout
 * (shared/frame, SlopFrame: the tool's tabs, its stage and the history in the middle; the list and the settings on the
 * right with the main button at their foot; a bottom sheet on phones whose foot always shows), the five tools as tabs
 * (shared/ui/tabs.js; the tab is in the address, ?tool=teams, and Back walks the tabs), a shared link's list
 * (js/io.js), right-click menus (SlopCtx), Ctrl+Z (shared/ui/undo.js) and the redraw on every change. Classic script,
 * after the other parts. */
(function (g) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const S = () => g.WH.state;
  let frame = null, bar = null, tabs = null;

  function paint(s) {
    g.WH.wheel.paint(); g.WH.panel.paint(s); g.WH.teams.paint(); g.WH.tools.paint();
    g.WH.io.follow(s);
  }
  /** Shows a tool: its tab, its stage, its settings and main button; push: a step Back can take back. */
  function go(tool, { push = true } = {}) {
    if (!S().TOOLS.includes(tool)) return false;
    const changed = S().get().tool !== tool;
    if (changed) S().set({ tool });
    tabs.show(tool);
    g.WH.panel.render();
    if (changed && g.SlopUrlState) g.SlopUrlState.set({ tool: tool === 'wheel' ? null : tool }, { replace: !push });
    return true;
  }
  function barText() {
    bar.setSubtitle(t('wheel.app.subtitle'));
    bar.setActions([{ id: 'open', label: t('wheel.app.open'), icon: 'open', onClick: () => g.SlopIntake.pick({ to: 'wheel' }) }]);
  }
  /** The empty wheel's buttons: type a list (the panel; on a phone its sheet opens), or start from an example. */
  function wireEmpty() {
    $('wh-empty-type').addEventListener('click', () => {
      if (frame.isPhone()) frame.openSheet(); else frame.setPanel(true);
      setTimeout(() => { const x = $('wh-entries'); if (x) x.focus(); }, frame.isPhone() ? 320 : 0);
    });
    $('wh-empty').addEventListener('click', (e) => { const b = e.target.closest('[data-example]'); if (b) g.WH.panel.useExample(b.dataset.example); });
  }
  /** Right-click (and the Menu key) on the wheel, a result or the history. */
  function menus() {
    if (!g.SlopCtx) return;
    g.SlopCtx.bind($('wh-view'), (target) => {
      const W = g.WH.wheel, s = S().get();
      if (target.closest('#wh-wheel')) return [
        { label: t('wheel.run.wheel'), key: 'Space', act: () => W.spin(), disabled: !S().parsed().entries.length || W.spinning() },
        { label: t('wheel.panel.remove_last'), act: () => W.removeWinner(), disabled: !W.last() },
        '-',
        { label: t('wheel.panel.shuffle'), act: () => $('wh-shuffle').click(), disabled: !s.text.trim() },
        { label: t('wheel.panel.share_link'), act: () => g.WH.io.copyLink(), disabled: !s.text.trim() },
        { label: t('wheel.panel.download'), act: () => g.WH.io.downloadList(), disabled: !s.text.trim() },
      ];
      if (target.closest('.wh-hist')) return [
        { label: t('wheel.hist.copy'), act: () => g.WH.history.copy(), disabled: !g.WH.history.list().length },
        { label: t('wheel.hist.download'), act: () => g.WH.history.download(), disabled: !g.WH.history.list().length },
        { label: t('wheel.hist.clear'), act: () => g.WH.history.clear(), disabled: !g.WH.history.list().length },
      ];
      const stage = target.closest('.wh-stage');
      if (stage && stage.dataset.tool !== 'wheel') return [
        { label: g.WH.panel.runLabel(s), act: () => g.WH.panel.run() },
        { label: t('wheel.panel.copy_result'), act: () => g.WH.io.copyResult(stage.dataset.tool), disabled: !g.WH.tools.has(stage.dataset.tool) },
      ];
      return null;
    });
  }
  function boot() {
    bar = g.SlopAppBar.mount($('wh-bar'), {
      home: '../', title: 'Slop Wheel', subtitle: t('wheel.app.subtitle'),
      actions: [{ id: 'open', label: t('wheel.app.open'), icon: 'open', onClick: () => g.SlopIntake.pick({ to: 'wheel' }) }], menu: [],
    });
    frame = g.SlopFrame.mount($('wh-main'), { list: null, view: $('wh-view'), panel: $('wh-panel'), panelLabel: 'ui.settings',
      storageKey: 'wheel', command: false, phone: '(max-width: 860px)', phoneButton: false, width: 340, min: 280, max: 520 });
    g.WH.io.register();
    // a link's tab, then its list (the address wins over this browser's copy)
    const U = g.SlopUrlState, linkTool = U ? U.get('tool', '') : '';
    if (S().TOOLS.includes(linkTool)) S().set({ tool: linkTool });
    else if (U && !linkTool) S().set({ tool: 'wheel' });
    tabs = g.SlopTabs.mount($('wh-tabs'), { select: (n) => go(n), panel: (n) => $('wh-v-' + n) });
    g.WH.panel.mount($('wh-panel'));
    tabs.show(S().get().tool);
    g.WH.wheel.wire(); g.WH.history.wire(); wireEmpty(); menus();
    g.WH.io.fromLink();
    S().on(paint);
    paint(S().get());
    if (U) U.onChange(() => { const x = U.get('tool', 'wheel'); go(S().TOOLS.includes(x) ? x : 'wheel', { push: false }); });
    if (g.SlopUndo && g.WH.undo) g.SlopUndo.keys(g.WH.undo, () => g.WH.undoLast());
    // a language change: the header, the panel and every text drawn from the state, in the new language
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => { barText(); g.WH.panel.redraw(); g.WH.history.paint(); paint(S().get()); });
    if (g.SlopHub) g.SlopHub.register('wheel');
    g.SlopIntake.launch({ to: 'wheel' });
  }
  g.WH = g.WH || {};
  g.WH.main = { go, frame: () => frame, tabs: () => tabs, paint: () => paint(S().get()) };
  document.addEventListener('DOMContentLoaded', () => {
    try { boot(); } catch (e) { console.error(e); if (g.SlopUI) g.SlopUI.toast(t('wheel.app.start_failed', { msg: e.message })); }
    document.body.classList.add('ready');
  });
})(window);
