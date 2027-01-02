/* Slop Wheel: the right panel (shared/frame/panel.js, the suite's rule): the settings of the tool on show, and at its
 * foot the tool's main button (Spin the wheel, Make teams, Flip, Roll, Pick) with Copy result, always in reach; on a
 * phone the closed bottom sheet shows that foot. Sections: the wheel and teams share the List (title, entries, Examples,
 * Shuffle, Sort, Clear) and Share (Copy link, Download list); the wheel has Spin (time, Remove the winner, Sound); teams,
 * coin, dice and numbers have their own. WH.panel.mount(el), render() (the tool changed), paint(s), redraw(), run(). */
(function (g) {
  'use strict';
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const S = () => g.WH.state;
  let side = null, wired = false;
  const keys = () => (g.SlopCmd && g.SlopCmd.format ? g.SlopCmd.format('Mod+Enter') : 'Ctrl+Enter');

  /** An example list: its text from the tables (a line each), or numbers 1 to 10. */
  const EXAMPLES = ['names', 'yesno', 'lunch', 'chores', 'numbers'];
  const exampleText = (id) => (id === 'numbers' ? Array.from({ length: 10 }, (_, i) => String(i + 1)).join('\n') : t('wheel.ex.' + id + '_list'));
  function useExample(id) {
    S().edit(t('wheel.panel.example_used', { name: t('wheel.ex.' + id) }), { text: exampleText(id), title: t('wheel.ex.' + id + '_title') }, { toast: !!S().get().text.trim() });
    if (S().get().tool !== 'wheel' && S().get().tool !== 'teams') g.WH.main.go('wheel');
  }
  function examplesMenu(btn) {
    const r = btn.getBoundingClientRect();
    g.SlopUI.menu(EXAMPLES.map((id) => ({ label: t('wheel.ex.' + id), act: () => useExample(id) })), r.left, r.bottom + 4);
  }
  function wireList(P) {
    const [ex, sh, so, cl] = P.tools.children, E = g.SlopWheel.entries;
    ex.addEventListener('click', () => examplesMenu(ex));
    sh.addEventListener('click', () => { const s = S().get(); if (s.text.trim()) S().edit(t('wheel.panel.shuffled'), { text: E.shuffleText(s.text, (l) => g.WH.rng().shuffle(l)) }); });
    so.addEventListener('click', () => { const s = S().get(); if (s.text.trim()) S().edit(t('wheel.panel.sorted'), { text: E.sortText(s.text, g.SlopI18n && g.SlopI18n.get()) }); });
    cl.addEventListener('click', () => { const s = S().get(); if (s.text.trim() || s.title) S().edit(t('wheel.panel.cleared'), { text: '', title: '' }); });
  }
  /** The list's count, the lines left out and the lines with a problem, in plain words. */
  function countText() {
    const p = S().parsed(), out = [p.entries.length ? t('wheel.panel.count', { n: p.entries.length }) : t('wheel.panel.count_none')];
    if (p.off.length) out.push(t('wheel.panel.off', { n: p.off.length }));
    if (p.cut) out.push(t('wheel.panel.cut', { n: g.SlopWheel.entries.MAX_ENTRIES }));
    for (const x of p.problems.slice(0, 3)) out.push(t('wheel.panel.problem_' + x.why, { line: x.line + 1, max: g.SlopWheel.entries.MAX_WEIGHT }));
    return out.join(' · ');
  }
  function sections() {
    const P = g.WH.parts.get(), tool = S().get().tool, list = { title: t('wheel.panel.list'), key: 'list', settings: [P.titleField, P.textField, P.hint, P.tools, P.count] };
    const share = { title: t('wheel.panel.share'), key: 'share', actions: [
      { id: 'wh-share', label: t('wheel.panel.share_link'), run: () => g.WH.io.copyLink() },
      { id: 'wh-dl-list', label: t('wheel.panel.download'), run: () => g.WH.io.downloadList() }] };
    if (tool === 'wheel') return [list, { title: t('wheel.panel.spin'), key: 'spin', settings: [P.secsField, P.auto.row, P.sound.row, P.motion] }, share];
    if (tool === 'teams') return [list, { title: t('wheel.panel.teams'), key: 'teams', settings: [P.mode, P.teamField, P.plan] }, share];
    if (tool === 'coin') return [{ title: t('wheel.panel.coin'), key: 'coin', settings: [P.coinsField] }];
    if (tool === 'dice') return [{ title: t('wheel.panel.dice'), key: 'dice', settings: P.diceFields }];
    return [{ title: t('wheel.panel.number'), key: 'number', settings: [...P.rangeFields, P.unique.row, P.sorted.row] }];
  }
  /** The tool's main button, as the footer, the command and Ctrl+Enter run it: errors said in a toast. */
  async function run() {
    const tool = S().get().tool;
    try { return await g.WH.tools.run(tool); } catch (e) { g.SlopUI.toast(e.message); return null; } finally { footer(S().get()); }
  }
  function runLabel(s) {
    if (s.tool === 'coin') return s.coins > 1 ? t('wheel.run.coins', { n: s.coins }) : t('wheel.run.coin');
    if (s.tool === 'dice') return s.dice.count > 1 ? t('wheel.run.dice', { n: s.dice.count }) : t('wheel.run.die');
    if (s.tool === 'number') return s.range.count > 1 ? t('wheel.run.numbers', { n: s.range.count }) : t('wheel.run.number');
    return t('wheel.run.' + s.tool);
  }
  function footer(s) {
    if (!side) return;
    const n = S().parsed().entries.length, W = g.WH.wheel, spinning = W.spinning();
    const acts = [{ id: 'wh-run', label: runLabel(s), primary: true, disabled: spinning || (s.tool === 'wheel' && !n) || (s.tool === 'teams' && n < 2), run }];
    if (s.tool === 'wheel') acts.push({ id: 'wh-remove-last', label: t('wheel.panel.remove_last'), disabled: spinning || !W.last(), run: () => W.removeWinner() });
    else acts.push({ id: 'wh-copy-out', label: t('wheel.panel.copy_result'), disabled: !g.WH.tools.has(s.tool), run: () => g.WH.io.copyResult(s.tool) });
    const note = s.tool === 'wheel' ? (n ? t('wheel.panel.note_wheel', { keys: keys() }) : t('wheel.panel.note_empty')) : t('wheel.panel.note_run', { keys: keys() });
    side.footer(acts, { more: s.tool === 'wheel' || s.tool === 'teams' ? t('wheel.panel.more_list') : t('ui.settings'), note });
  }
  function paint(s) {
    g.WH.parts.paint(s);
    const P = g.WH.parts.get();
    P.count.textContent = countText();
    P.count.classList.toggle('is-warn', S().parsed().problems.length > 0);
    footer(s);
  }
  function render() {
    if (!side) return;
    side.setTitle(t('wheel.tab.' + S().get().tool));
    side.render(sections());
    paint(S().get());
  }
  function mount(panelEl) {
    side = g.SlopFrame.panel(panelEl, { title: t('wheel.tab.' + S().get().tool) });
    const P = g.WH.parts.get();
    if (!wired) { wireList(P); wired = true; }
    render();
    return side;
  }
  /** Again in the current language: the controls' words, the sections, the footer. */
  function redraw() { g.WH.parts.labels(); render(); }
  g.WH = g.WH || {};
  g.WH.panel = { mount, render, paint, redraw, run, runLabel, footer, useExample, EXAMPLES, exampleText };
})(window);
