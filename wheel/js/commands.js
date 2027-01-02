/* Slop Wheel: SlopCmd commands (Ctrl+K and the shortcut editor) for the page's own actions, and the assistant's commands
 * with arguments (ai-commands.js), loaded by SlopCmd.prepare() when the AI panel (or WebMCP, a macro) first asks, after
 * shared/commands/sources.js. Ctrl+Enter (⌘↩) runs the tool on show (spin, make teams, flip, roll, pick), also from the
 * list while typing; Ctrl+1 … Ctrl+5 are not taken (the browser's tabs): "Go to the coin" and the others are commands.
 * Classic script, after main.js. */
(function (g) {
  'use strict';
  const HERE = (document.currentScript && document.currentScript.src) || location.href;
  const load = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src: new URL(src, HERE).href });
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);
  });
  function init() {
    const C = g.SlopCmd, WH = g.WH;
    if (!C || !WH || !WH.state) return;
    C.init({ app: 'wheel' });
    const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
    const S = WH.state, has = () => S.parsed().entries.length > 0, text = () => !!S.get().text.trim();
    const safe = (fn) => () => Promise.resolve().then(fn).catch((e) => g.SlopUI.toast(e.message));
    const G = () => t('wheel.cmd.g_wheel'), L = () => t('wheel.cmd.g_list'), T = () => t('wheel.cmd.g_tools');
    const tools = () => S.TOOLS.map((tool) => ({ id: 'wheel.go.' + tool, title: t('wheel.cmd.go', { tool: t('wheel.tab.' + tool) }), group: T(),
      keywords: [tool, 'tab', 'tool'], run: () => WH.main.go(tool) }));
    // titles and groups in the current language: built again on a language change
    const list = () => [
      { id: 'wheel.run', title: t('wheel.cmd.run'), group: G(), keys: ['Mod+Enter'], keywords: ['spin', 'flip', 'roll', 'pick', 'teams', 'go'], run: () => WH.panel.run() },
      { id: 'wheel.spin', title: t('wheel.cmd.spin'), group: G(), keywords: ['spin', 'random', 'pick', 'winner'], when: has, run: () => { WH.main.go('wheel'); return WH.wheel.spin(); } },
      { id: 'wheel.remove-winner', title: t('wheel.cmd.remove_winner'), group: G(), keywords: ['remove', 'raffle', 'winner'], when: () => !!WH.wheel.last(), run: () => WH.wheel.removeWinner() },
      { id: 'wheel.undo', title: t('wheel.cmd.undo'), group: t('menu.edit'), keywords: ['undo', 'back'], when: () => !!(WH.undo && WH.undo.size), run: () => WH.undoLast() },
      { id: 'wheel.open', title: t('wheel.cmd.open'), group: t('menu.file'), keywords: ['txt', 'csv', 'import', 'list'], run: () => g.SlopIntake.pick({ to: 'wheel' }) },
      { id: 'wheel.download', title: t('wheel.cmd.download'), group: t('menu.file'), keywords: ['save', 'export', 'txt'], when: text, run: () => WH.io.downloadList() },
      { id: 'wheel.drive', title: t('wheel.cmd.drive'), group: t('menu.file'), when: text, run: safe(() => WH.io.saveToDrive()) },
      { id: 'wheel.share', title: t('wheel.cmd.share'), group: t('menu.file'), keywords: ['link', 'url', 'share', 'copy'], when: text, run: () => WH.io.copyLink() },
      { id: 'wheel.shuffle', title: t('wheel.cmd.shuffle'), group: L(), keywords: ['random', 'order', 'mix'], when: text, run: () => document.getElementById('wh-shuffle').click() },
      { id: 'wheel.sort', title: t('wheel.cmd.sort'), group: L(), keywords: ['alphabetical', 'order', 'a-z'], when: text, run: () => document.getElementById('wh-sort').click() },
      { id: 'wheel.clear', title: t('wheel.cmd.clear'), group: L(), keywords: ['empty', 'reset', 'delete'], when: text, run: () => document.getElementById('wh-clear').click() },
      ...WH.panel.EXAMPLES.map((id) => ({ id: 'wheel.example.' + id, title: t('wheel.cmd.example', { name: t('wheel.ex.' + id) }), group: L(), keywords: ['example', 'sample', id], run: () => WH.panel.useExample(id) })),
      { id: 'wheel.coin', title: t('wheel.cmd.coin'), group: T(), keywords: ['coin', 'flip', 'heads', 'tails', 'toss'], run: () => { WH.main.go('coin'); return WH.panel.run(); } },
      { id: 'wheel.dice', title: t('wheel.cmd.dice'), group: T(), keywords: ['dice', 'die', 'roll', 'd6', 'd20'], run: () => { WH.main.go('dice'); return WH.panel.run(); } },
      { id: 'wheel.number', title: t('wheel.cmd.number'), group: T(), keywords: ['number', 'random', 'range', 'rng'], run: () => { WH.main.go('number'); return WH.panel.run(); } },
      { id: 'wheel.teams', title: t('wheel.cmd.teams'), group: T(), keywords: ['teams', 'groups', 'split'], when: () => S.parsed().entries.length > 1, run: () => { WH.main.go('teams'); return WH.panel.run(); } },
      ...tools(),
      { id: 'wheel.history.copy', title: t('wheel.cmd.history_copy'), group: t('wheel.hist.title'), when: () => WH.history.list().length > 0, run: () => WH.history.copy() },
      { id: 'wheel.history.download', title: t('wheel.cmd.history_download'), group: t('wheel.hist.title'), keywords: ['csv', 'export'], when: () => WH.history.list().length > 0, run: () => WH.history.download() },
      { id: 'wheel.history.clear', title: t('wheel.cmd.history_clear'), group: t('wheel.hist.title'), when: () => WH.history.list().length > 0, run: () => WH.history.clear() },
    ];
    C.register(list());
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => C.register(list()));
    C.provide({
      prepare: () => (g.SlopCmdSources ? Promise.resolve() : load('../../shared/commands/sources.js')).then(() => (C.get('wheel.ai.new-wheel') ? null : load('ai-commands.js'))),
      state: () => {
        const s = S.get(), p = S.parsed();
        return { app: 'Slop Wheel', tool: s.tool, title: s.title, entries: p.entries.map((e) => (e.weight === 1 ? e.label : { name: e.label, weight: e.weight })),
          leftOut: p.off.map((e) => e.label), lastWinner: WH.wheel.last() ? WH.wheel.last().label : null,
          spin: { seconds: s.seconds, removeWinner: s.removeWinner, sound: s.sound }, teams: s.teamMode === 'size' ? { peoplePerTeam: s.size } : { teams: s.teams },
          coins: s.coins, dice: s.dice, range: s.range, history: WH.history.list().slice(0, 10).map((x) => ({ tool: x.tool, result: x.text, at: new Date(x.at).toISOString() })) };
      },
      checkpoint: () => { const snap = S.snapshot(); return () => S.restore(snap); },
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
