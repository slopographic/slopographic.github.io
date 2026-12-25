/* Slop Shrink: SlopCmd commands (Ctrl+K, the shortcut editor, macros) for the page's own actions, and the assistant's
 * commands with arguments (ai-commands.js), loaded by SlopCmd.prepare() when the AI panel first asks. Classic script,
 * after main.js. Ctrl+Enter (⌘+Enter) shrinks, Escape stops, Ctrl+Z takes back the last change, Ctrl+O opens a video. */
(function (g) {
  'use strict';
  const script = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src: new URL(src, g.location.href).href });
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);
  });
  /** The assistant's commands, with the shared file sources they read Slop Drive through. */
  const loadAI = () => (g.SlopCmdSources ? Promise.resolve() : script('../shared/commands/sources.js')).then(() => script('js/ai-commands.js'));
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  function init() {
    const C = g.SlopCmd, S = g.SlopShrink, A = S && S.app;
    if (!C || !A) return;
    C.init({ app: 'shrink' });
    const st = () => A.state(), quiet = (p) => Promise.resolve(p).catch(() => {});
    const typing = () => !!(C.isTyping && C.isTyping(document.activeElement));
    const done = () => !!(st().item && st().item.result) && !st().busy;
    const goals = () => S.plan.PRESETS.filter(([k]) => k !== 'custom').map(([k, mb]) => ({
      id: 'shrink.goal-' + k, title: t('shrink.cmd.goal', { size: t('shrink.unit.mb', { n: mb }) }), group: t('shrink.set.g_goal'), keys: [],
      keywords: ['target', 'size', 'limit', 'mb', ...(k === '10' || k === '50' ? ['discord'] : k === '25' ? ['email', 'gmail'] : [])],
      when: () => !st().busy, run: () => S.settings.edit({ target: k }) }));
    // the titles and groups in the page's language; registered again on a language change
    const register = () => C.register([
      { id: 'shrink.run', title: t('shrink.cmd.run'), group: t('shrink.cmd.g_shrink'), keys: ['Mod+Enter'], keywords: ['compress', 'smaller', 'reduce', 'start', 'discord', 'email'],
        when: () => !!st().item && !st().busy, run: () => quiet(A.run()) },
      { id: 'shrink.cancel', title: t('shrink.cmd.cancel'), group: t('shrink.cmd.g_shrink'), keys: ['Escape'], keywords: ['stop', 'abort'], when: () => st().busy, run: () => A.cancel() },
      { id: 'shrink.open', title: t('shrink.cmd.open'), group: t('menu.file'), keys: ['Mod+O'], keywords: ['add', 'import', 'video'], when: () => !st().busy, run: () => g.SlopIntake.pick({ to: 'shrink' }) },
      { id: 'shrink.drive', title: t('shrink.cmd.drive'), group: t('menu.file'), keys: [], keywords: ['drive'], when: () => !st().busy,
        run: () => g.SlopIntake.fromDrive({ to: 'shrink', title: t('shrink.app.drive_title') }) },
      { id: 'shrink.sample', title: t('shrink.cmd.sample'), group: t('menu.file'), keys: [], keywords: ['example', 'demo', 'try'], when: () => !st().busy,
        run: () => quiet(S.sample.make().then((f) => A.take([f]))) },
      { id: 'shrink.download', title: t('shrink.cmd.download'), group: t('menu.file'), keys: [], when: done, run: () => quiet(A.download()) },
      { id: 'shrink.save', title: t('shrink.cmd.save'), group: t('menu.file'), keys: [], when: done, run: () => quiet(A.toDrive()) },
      { id: 'shrink.undo', title: t('shrink.cmd.undo'), group: t('menu.edit'), keys: ['Mod+Z'], keywords: ['back', 'restore'], when: () => A.canUndo() && !typing(), run: () => A.undo() },
      { id: 'shrink.remove', title: t('shrink.cmd.remove'), group: t('menu.edit'), keys: [], keywords: ['close', 'delete'], when: () => !!st().item && !st().busy, run: () => A.remove(st().item) },
      { id: 'shrink.reset', title: t('shrink.set.reset'), group: t('menu.edit'), keys: [], keywords: ['defaults'], when: () => !st().busy, run: () => S.settings.reset() },
      ...goals(),
    ]);
    register();
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(register);
    if (C.provide) C.provide({ prepare: loadAI });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
