/* Slop Translate: the SlopCmd commands (the Ctrl+K palette and the shortcut editor) for the page's own actions:
 * Translate (Ctrl+Enter, also while typing in a box), Swap languages (Ctrl+Shift+S), Copy, Download, Download with the
 * original, Open, Clear, Undo, the two views and Stop. Registered again on a language change, so the palette reads the
 * new language; the assistant's commands (ai-commands.js) load on demand. Classic script, after main.js. */
(function (g) {
  'use strict';
  function init() {
    const C = g.SlopCmd, T = g.SlopTranslate;
    if (!C || !T || !T.app) return;
    const U = T.util, S = T.state, t = U.t, $ = U.$;
    C.init({ app: 'translate' });
    const has = () => !!$('tl-out').value.trim() && !S.busy;
    const view = (v) => { S.view = v; S.save(); if (T.lines) T.lines.reset(); T.view.paint(); T.panel.paint(); };
    const register = () => C.register([
      { id: 'translate.run', title: t('translate.cmd.run'), group: t('translate.panel.title'), keys: ['Mod+Enter'], keywords: ['translate', 'go', 'run'], when: () => !!$('tl-src').value.trim(), run: () => T.go.translate() },
      { id: 'translate.stop', title: t('translate.cmd.stop'), group: t('translate.panel.title'), keys: [], when: () => S.busy, run: () => T.go.stop() },
      { id: 'translate.swap', title: t('translate.cmd.swap'), group: t('translate.panel.title'), keys: ['Mod+Shift+S'], keywords: ['reverse', 'switch', 'languages'], when: () => !S.busy, run: () => T.app.swap() },
      { id: 'translate.copy', title: t('translate.cmd.copy'), group: t('menu.edit'), keys: [], keywords: ['clipboard'], when: has, run: () => T.files.copy() },
      { id: 'translate.download', title: t('translate.cmd.download'), group: t('menu.file'), keys: [], keywords: ['save', 'export', 'srt', 'vtt', 'txt'], when: has, run: () => T.files.download() },
      { id: 'translate.both', title: t('translate.cmd.both'), group: t('menu.file'), keys: [], keywords: ['bilingual', 'dual', 'two languages'], when: () => has() && !!S.model && !S.edited, run: () => T.files.both() },   // i18n-ignore: search keywords
      { id: 'translate.open', title: t('translate.cmd.open'), group: t('menu.file'), keys: [], keywords: ['file', 'subtitles', 'import'], run: () => g.SlopIntake.pick({ to: 'translate' }) },
      { id: 'translate.clear', title: t('translate.cmd.clear'), group: t('menu.edit'), keys: [], when: () => !!($('tl-src').value || $('tl-out').value), run: () => T.app.clear() },
      { id: 'translate.undo', title: t('translate.cmd.undo'), group: t('menu.edit'), keys: [], when: () => T.history.size > 0, run: () => T.app.undo() },
      { id: 'translate.view.boxes', title: t('translate.cmd.boxes'), group: t('menu.view'), keys: [], checked: () => S.view === 'boxes', run: () => view('boxes') },
      { id: 'translate.view.lines', title: t('translate.cmd.lines'), group: t('menu.view'), keys: [], checked: () => S.view === 'lines', run: () => view('lines') },
    ]);
    register();
    U.onLang(register);
    // the assistant's commands with arguments (ai-commands.js), loaded when the AI panel first asks (SlopCmd.prepare)
    let aiP = null;
    const loadAI = () => (aiP = aiP || new Promise((res, rej) => {
      if (T.ai) { res(); return; }
      const s = Object.assign(document.createElement('script'), { src: new URL('js/ai-commands.js', document.baseURI).href });
      s.onload = () => res(); s.onerror = () => { aiP = null; rej(new Error('Could not load ai-commands.js')); };
      document.head.append(s);
    }));
    if (C.provide) C.provide({ prepare: loadAI });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
