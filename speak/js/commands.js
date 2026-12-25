/* Slop Speak: SlopCmd commands (Ctrl+K, the shortcut editor, macros) for the page's own actions, and the assistant's
 * commands with arguments (ai-commands.js), loaded by SlopCmd.prepare() when the AI panel first asks. Classic script, after
 * main.js. Ctrl+Enter (⌘↩) reads aloud, pauses and resumes, also while typing; Ctrl+Shift+Enter stops; Alt+↓ and Alt+↑ go to the
 * next or previous sentence. */
(function () {
  'use strict';
  const script = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src: new URL(src, location.href).href });
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);
  });
  /** The assistant's commands, with the shared file sources they read Slop Drive through. */
  const loadAI = () => (window.SlopCmdSources ? Promise.resolve() : script('../shared/commands/sources.js')).then(() => script('js/ai-commands.js'));
  const t = (k) => (window.SlopI18n ? window.SlopI18n.t(k) : k);
  function init() {
    const C = window.SlopCmd, S = window.SlopSpeak, A = S && S.app;
    if (!C || !A) return;
    C.init({ app: 'speak' });
    const on = () => A.state() !== 'idle';
    const has = () => !!S.view.text().trim();
    const quiet = (p) => Promise.resolve(p).catch(() => {});
    const register = () => C.register([
      { id: 'speak.read', title: t('speak.cmd.read'), group: t('speak.cmd.g_read'), keys: ['Mod+Enter'], keywords: ['play', 'pause', 'resume', 'speak', 'listen', 'tts'], when: has, run: () => A.toggle() },
      { id: 'speak.stop', title: t('speak.cmd.stop'), group: t('speak.cmd.g_read'), keys: ['Mod+Shift+Enter'], keywords: ['end', 'silence'], when: on, run: () => A.stop() },
      { id: 'speak.next', title: t('speak.cmd.next'), group: t('speak.cmd.g_read'), keys: ['Alt+ArrowDown'], keywords: ['skip', 'forward'], when: on, run: () => A.reader().next() },
      { id: 'speak.prev', title: t('speak.cmd.prev'), group: t('speak.cmd.g_read'), keys: ['Alt+ArrowUp'], keywords: ['back', 'again'], when: on, run: () => A.reader().prev() },
      { id: 'speak.faster', title: t('speak.cmd.faster'), group: t('speak.cmd.g_read'), keys: [], keywords: ['speed', 'rate'], run: () => { S.settings.set({ rate: S.settings.get().rate + 0.1 }); A.apply(); A.refresh(); } },
      { id: 'speak.slower', title: t('speak.cmd.slower'), group: t('speak.cmd.g_read'), keys: [], keywords: ['speed', 'rate'], run: () => { S.settings.set({ rate: S.settings.get().rate - 0.1 }); A.apply(); A.refresh(); } },
      { id: 'speak.edit', title: t('speak.app.edit'), group: t('menu.edit'), keys: [], when: on, run: () => A.edit() },
      { id: 'speak.open', title: t('speak.app.open'), group: t('menu.file'), keys: [], keywords: ['txt', 'pdf', 'docx', 'srt', 'vtt', 'markdown'], run: () => A.open() },
      { id: 'speak.sample', title: t('speak.app.sample'), group: t('menu.file'), keys: [], keywords: ['example', 'demo'], run: () => A.sample() },
      { id: 'speak.audio', title: t('speak.save.make'), group: t('menu.file'), keys: [], keywords: ['wav', 'mp3', 'export', 'file', 'audiobook'], when: has, run: () => quiet(S.save.make()) },
      { id: 'speak.download', title: t('speak.cmd.download'), group: t('menu.file'), keys: [], when: () => !!S.save.result(), run: () => quiet(S.save.download()) },
      { id: 'speak.drive', title: t('speak.save.to_drive'), group: t('menu.file'), keys: [], when: () => !!S.save.result(), run: () => quiet(S.save.toDrive()) },
    ]);
    register();
    if (window.SlopI18n && window.SlopI18n.on) window.SlopI18n.on(register);
    if (C.provide) C.provide({ prepare: loadAI });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
