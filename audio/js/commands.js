/* Slop Audio: SlopCmd commands (Ctrl+K, the shortcut editor, macros) for the page's own actions, and the assistant's
 * commands with arguments (ai-commands.js), loaded by SlopCmd.prepare() when the AI panel first asks. Classic script,
 * after main.js. Space plays and pauses (not while a button or a field has the focus: they keep Space), Ctrl+Z / Ctrl+Shift+Z
 * undo and redo, Ctrl+X/C/V, Delete, Ctrl+A, T trims, L loops, + − 0 Z zoom, Ctrl+Enter (or Ctrl+S) downloads, Ctrl+O opens.
 * Text fields keep their own keys (shared/input/typing.js). */
(function () {
  'use strict';
  const script = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src: new URL(src, location.href).href });
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);   // i18n-ignore: for code
  });
  const loadAI = () => (window.SlopCmdSources ? Promise.resolve() : script('../shared/commands/sources.js')).then(() => script('js/ai-commands.js'));
  const t = (k, v) => (window.SlopI18n ? window.SlopI18n.t(k, v) : k);
  const CONTROL = 'button, a[href], summary, input, select, textarea, [contenteditable], [role="menuitem"], [role="tab"], [role="option"]';
  function init() {
    const C = window.SlopCmd, A = window.SlopAudio;
    if (!C || !A || !A.app) return;
    C.init({ app: 'audio' });
    const S = A.state, E = A.edit, guard = A.app.guard;
    const has = () => !!(S.doc && S.doc.len), sel = () => !!S.sel, idle = () => !A.job.busy();
    const free = () => { const f = document.activeElement; return !f || f === document.body || !f.closest || !f.closest(CONTROL); };
    const noText = () => { const s = window.getSelection && window.getSelection(); return !s || !String(s).length; };
    const go = (fn) => () => guard(Promise.resolve().then(fn));
    const fx = (k) => A.fx.values(k);
    const g = { play: t('audio.cmd.g_play'), edit: t('menu.edit'), fx: t('audio.cmd.g_fx'), view: t('menu.view'), file: t('menu.file') };
    const register = () => C.register([
      { id: 'audio.play', title: t('audio.cmd.play'), group: g.play, keys: ['Space'], keywords: ['pause', 'listen', 'start'], when: () => has() && free(), run: () => A.tools.togglePlay() },
      { id: 'audio.stop', title: t('audio.tools.stop'), group: g.play, keys: [], when: () => A.player.playing(), run: () => A.tools.stop() },
      { id: 'audio.loop', title: t('audio.tools.loop'), group: g.play, keys: ['L'], keywords: ['repeat'], checked: () => A.tools.loop(), when: has, run: () => A.tools.setLoop(!A.tools.loop()) },
      { id: 'audio.undo', title: t('ui.undo'), group: g.edit, keys: ['Mod+Z'], when: () => S.canUndo && idle(), run: () => A.tools.undo() },
      { id: 'audio.redo', title: t('ui.redo'), group: g.edit, keys: ['Mod+Shift+Z', 'Mod+Y'], when: () => S.canRedo && idle(), run: () => A.tools.redo() },
      { id: 'audio.cut', title: t('ui.cut'), group: g.edit, keys: ['Mod+X'], when: () => sel() && idle() && noText(), run: go(E.cut) },
      { id: 'audio.copy', title: t('ui.copy'), group: g.edit, keys: ['Mod+C'], when: () => sel() && noText(), run: go(E.copy) },
      { id: 'audio.paste', title: t('ui.paste'), group: g.edit, keys: ['Mod+V'], when: () => has() && !!S.clip && idle(), run: go(E.paste) },
      { id: 'audio.delete', title: t('ui.delete'), group: g.edit, keys: ['Delete', 'Backspace'], keywords: ['remove'], when: () => sel() && idle(), run: go(E.del) },
      { id: 'audio.trim', title: t('audio.tools.trim_tip'), group: g.edit, keys: ['T'], keywords: ['crop', 'keep', 'cutter'], when: () => sel() && idle(), run: go(E.trim) },
      { id: 'audio.select_all', title: t('ui.select_all'), group: g.edit, keys: ['Mod+A'], when: has, run: go(E.selectAll) },
      { id: 'audio.select_none', title: t('audio.panel.clear'), group: g.edit, keys: [], when: sel, run: () => S.setSel(null) },
      { id: 'audio.ringtone', title: t('audio.panel.ring'), group: g.edit, keys: [], keywords: ['iphone', 'android', '30 seconds'], when: has, run: () => document.getElementById('au-ring').click() },
      { id: 'audio.insert_silence', title: t('audio.tools.insert_silence'), group: g.edit, keys: [], keywords: ['gap', 'pause'], when: () => has() && idle(), run: () => A.tools.insertSilence() },
      { id: 'audio.fade_in', title: t('audio.op.fade_in'), group: g.fx, keys: [], when: () => has() && idle(), run: go(() => E.fade('in', fx('fade_in'))) },
      { id: 'audio.fade_out', title: t('audio.op.fade_out'), group: g.fx, keys: [], when: () => has() && idle(), run: go(() => E.fade('out', fx('fade_out'))) },
      { id: 'audio.normalise', title: t('audio.op.normalise'), group: g.fx, keys: [], keywords: ['louder', 'loudness', 'normalize'], when: () => has() && idle(), run: go(() => E.normalise(fx('normalise').db)) },
      { id: 'audio.reverse', title: t('audio.op.reverse'), group: g.fx, keys: [], keywords: ['backwards'], when: () => has() && idle(), run: go(E.reverse) },
      { id: 'audio.silence', title: t('audio.op.silence'), group: g.fx, keys: [], keywords: ['mute'], when: () => sel() && idle(), run: go(E.silence) },
      { id: 'audio.apply', title: t('audio.cmd.apply'), group: g.fx, keys: ['Mod+Shift+Enter'], keywords: ['volume', 'speed', 'pitch', 'equaliser', 'noise'], when: () => has() && idle(), run: go(() => E.apply(A.fx.kind(), A.fx.values())) },
      { id: 'audio.zoom_in', title: t('ui.zoom_in'), group: g.view, keys: ['+', '='], when: has, run: () => A.wave.zoom(2, S.cursor) },
      { id: 'audio.zoom_out', title: t('ui.zoom_out'), group: g.view, keys: ['-'], when: has, run: () => A.wave.zoom(0.5, S.cursor) },
      { id: 'audio.zoom_fit', title: t('audio.tools.zoom_fit'), group: g.view, keys: ['0'], when: has, run: () => A.wave.fit() },
      { id: 'audio.zoom_sel', title: t('audio.tools.zoom_sel'), group: g.view, keys: ['Z'], when: sel, run: () => A.wave.zoomTo(S.sel.a, S.sel.b) },
      { id: 'audio.open', title: t('audio.app.open'), group: g.file, keys: ['Mod+O'], keywords: ['mp3', 'wav', 'import', 'join'], run: () => window.SlopIntake.pick({ to: 'audio', multiple: true }) },
      { id: 'audio.download', title: t('audio.cmd.download'), group: g.file, keys: ['Mod+Enter', 'Mod+S'], keywords: ['export', 'save', 'mp3', 'wav'], when: () => has() && idle(), run: go(() => A.out.download()) },
      { id: 'audio.drive', title: t('audio.out.to_drive'), group: g.file, keys: [], when: () => has() && idle(), run: go(() => A.out.toDrive()) },
    ]);
    register();
    if (window.SlopI18n && window.SlopI18n.on) window.SlopI18n.on(register);
    if (C.provide) C.provide({ prepare: loadAI });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
