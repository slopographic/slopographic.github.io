/* Slop Watermark: SlopCmd commands (the Ctrl+K palette and the shortcut editor) for the page's own actions, and the
 * assistant's commands with arguments (ai-commands.js, an ES module), loaded by SlopCmd.prepare() when the AI panel first
 * asks. Ctrl+O opens, Ctrl+Enter applies, Esc stops a run, Ctrl+S downloads the ZIP. Classic script, after main.js. */
(function () {
  'use strict';
  function loadAI() {
    const need = window.SlopCmdSources ? Promise.resolve() : new Promise((res, rej) => {
      const s = Object.assign(document.createElement('script'), { src: '../shared/commands/sources.js' });
      s.onload = () => res(); s.onerror = () => rej(new Error('Could not load sources.js')); document.head.append(s);
    });
    return need.then(() => import(new URL('js/ai-commands.js', location.href).href));
  }
  function init() {
    const C = window.SlopCmd, A = window.WMApp, S = window.WMSettings;
    if (!C || !A) return;
    C.init({ app: 'watermark' });
    const has = () => window.WMItems.count() > 0 && !A.busy(), t = window.WMUtil.t;
    // registered again on a language change, so the palette reads the new language
    const register = () => C.register([
      { id: 'wm.open', title: t('watermark.cmd.open'), group: t('menu.file'), keys: ['Mod+O'], keywords: ['add', 'import', 'pictures', 'videos', 'pdf'], run: () => window.SlopIntake.pick({ to: 'watermark' }) },
      { id: 'wm.apply', title: t('watermark.cmd.apply'), group: t('watermark.app.watermark'), keys: ['Mod+Enter'], keywords: ['run', 'start', 'stamp'], when: has, run: () => A.applyAll() },
      { id: 'wm.cancel', title: t('watermark.app.stop'), group: t('watermark.app.watermark'), keys: ['Escape'], keywords: ['cancel', 'abort'], when: () => A.busy(), run: () => A.cancel() },
      { id: 'wm.zip', title: t('watermark.cmd.zip'), group: t('menu.file'), keys: ['Mod+S'], when: () => window.WMItems.outCount() > 0, run: () => A.downloadZip() },
      // Ctrl+Z is SlopUndo's (settings.js), so the command has no key of its own
      { id: 'wm.undo', title: t('ui.undo'), group: t('menu.edit'), keys: [], keywords: ['undo', 'back'], when: () => S.canUndo() && !A.busy(), run: () => S.undo() },
      { id: 'wm.clear', title: t('watermark.cmd.clear'), group: t('menu.edit'), keys: [], when: has, run: () => A.clearAll() },
    ]);
    register();
    window.WMUtil.onLang(register);
    if (C.provide) C.provide({ prepare: loadAI });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
