/* Slop Stems: SlopCmd commands (Ctrl+K, the shortcut editor, macros) for the page's own actions, and the assistant's commands
 * with arguments (ai-commands.js), loaded by SlopCmd.prepare() when the AI panel (or WebMCP, a macro) first asks, after
 * shared/commands/sources.js. Keys: Ctrl+Enter the main button (split, or download), K play or pause (Space too, main.js),
 * 1 to 4 mute a stem, Shift+1 to 4 solo it, Ctrl+Z and Ctrl+Shift+Z undo and redo. Classic script, after main.js. */
(function (g) {
  'use strict';
  const HERE = (document.currentScript && document.currentScript.src) || location.href;
  const load = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src: new URL(src, HERE).href });
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);
  });
  function init() {
    const C = g.SlopCmd, S = g.SlopStems;
    if (!C || !S || !S.app) return;
    C.init({ app: 'stems' });
    const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
    const A = S.app, st = () => A.state(), has = () => !!st().song, split = () => !!st().split;
    const quiet = (p) => Promise.resolve(p).catch((e) => { if (e && e.name !== 'AbortError') g.SlopUI.toast(e.message); });
    const stemCmds = [0, 1, 2, 3].flatMap((i) => [
      { id: 'stems.mute-' + (i + 1), title: t('stems.cmd.mute', { n: i + 1 }), group: t('stems.cmd.g_mix'), keys: [String(i + 1)], when: () => split() && !!st().mix[i], run: () => A.change(i, { mute: !st().mix[i].mute }, null) },
      { id: 'stems.solo-' + (i + 1), title: t('stems.cmd.solo', { n: i + 1 }), group: t('stems.cmd.g_mix'), keys: ['Shift+' + (i + 1)], when: () => split() && !!st().mix[i], run: () => A.change(i, { solo: !st().mix[i].solo }, null) },
    ]);
    const list = () => [
      { id: 'stems.open', title: t('stems.app.open'), group: t('menu.file'), keywords: ['song', 'mp3', 'wav', 'import'], run: () => A.pick() },
      { id: 'stems.sample', title: t('stems.cmd.sample'), group: t('menu.file'), keywords: ['example', 'demo', 'try'], run: () => g.SlopIntake.sample([S.audio.sample()], { to: 'stems' }) },
      { id: 'stems.run', title: t('stems.cmd.run'), group: t('menu.file'), keys: ['Mod+Enter'], keywords: ['split', 'download', 'export'], when: has, run: () => quiet(A.run()) },
      { id: 'stems.drive', title: t('stems.panel.to_drive'), group: t('menu.file'), keywords: ['save', 'drive'], when: split, run: () => quiet(A.toDrive()) },
      { id: 'stems.instant', title: t('stems.cmd.instant'), group: t('stems.cmd.g_split'), keywords: ['karaoke', 'vocal remover', 'instrumental'], checked: () => st().mode === 'instant', run: () => A.setMode('instant') },
      { id: 'stems.ai', title: t('stems.cmd.ai'), group: t('stems.cmd.g_split'), keywords: ['stems', 'drums', 'bass', 'spleeter', 'separate'], checked: () => st().mode === 'ai', run: () => A.setMode('ai') },
      { id: 'stems.play', title: t('stems.cmd.play'), group: t('stems.cmd.g_play'), keys: ['K'], keywords: ['pause', 'listen', 'space'], when: has, run: () => S.player.toggle() },
      { id: 'stems.rewind', title: t('stems.app.rewind'), group: t('stems.cmd.g_play'), keywords: ['start', 'beginning'], when: has, run: () => S.player.seek(0) },
      { id: 'stems.click', title: t('stems.cmd.click'), group: t('stems.cmd.g_play'), keywords: ['metronome', 'beat', 'tempo'], when: () => !!(st().facts && st().facts.tempo), run: () => { const c = document.getElementById('st-click'); c.checked = !c.checked; c.dispatchEvent(new Event('change')); } },
      { id: 'stems.copy', title: t('stems.cmd.copy'), group: t('menu.edit'), keywords: ['bpm', 'key', 'camelot', 'tempo'], when: () => !!st().facts, run: () => A.copyFacts() },
      { id: 'stems.undo', title: t('ui.undo'), group: t('menu.edit'), keys: ['Mod+Z'], when: () => A.history.canUndo(), run: () => A.undo() },
      { id: 'stems.redo', title: t('ui.redo'), group: t('menu.edit'), keys: ['Mod+Shift+Z', 'Mod+Y'], when: () => A.history.canRedo(), run: () => A.redo() },
      ...stemCmds,
    ];
    C.register(list());
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => C.register(list()));
    if (C.provide) C.provide({ prepare: () => (g.SlopCmdSources ? Promise.resolve() : load('../../shared/commands/sources.js')).then(() => load('ai-commands.js')) });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
