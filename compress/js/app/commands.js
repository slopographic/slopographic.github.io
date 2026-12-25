/* Slop Compress: SlopCmd commands (the Ctrl+K palette and the shortcut editor list them) for the page's own actions:
 * Add pictures (Ctrl+O), From Slop Drive (Ctrl+Shift+O), Compress (Ctrl+Enter), Cancel (Esc), Download all (Ctrl+S),
 * Download each, Save to Slop Drive (Ctrl+Shift+S), Undo (Ctrl+Z) and Redo (Ctrl+Shift+Z, Ctrl+Y), Remove and Clear, the
 * formats and modes, the next and previous picture, and the zoom. The assistant's commands with arguments
 * (ai-commands.js, an ES module) load when SlopCmd.prepare() first asks. Classic script, after main.js. */
(function (g) {
  'use strict';
  const S = g.SlopCompress;
  function loadAI() {
    const need = g.SlopCmdSources ? Promise.resolve() : new Promise((res, rej) => {
      const s = Object.assign(document.createElement('script'), { src: '../shared/commands/sources.js' });
      s.onload = () => res(); s.onerror = () => rej(new Error('Could not load sources.js')); document.head.append(s);
    });
    return need.then(() => import(new URL('js/app/ai-commands.js', g.location.href).href));
  }
  function init() {
    const C = g.SlopCmd;
    if (!C || !S.app) return;
    C.init({ app: 'compress' });
    const t = S.t, has = () => S.items.count() > 0, done = () => S.output.done().length > 0, set = () => S.queue.settings();
    const FMT = { auto: t('compress.panel.auto'), jpeg: 'JPEG', webp: 'WebP', png: 'PNG', avif: 'AVIF' };
    const register = () => {
      const FILE = t('menu.file'), EDIT = t('menu.edit'), VIEW = t('menu.view'), RUN = t('compress.cmd.group');
      C.register([
        { id: 'cp.open', title: t('compress.cmd.open'), group: FILE, keys: ['Mod+O'], keywords: ['add', 'import', 'photos', 'pictures', 'images'], run: () => S.io.pick() },
        { id: 'cp.drive', title: t('compress.cmd.drive'), group: FILE, keys: ['Shift+Mod+O'], keywords: ['drive', 'saved'], run: () => S.io.drive() },
        { id: 'cp.zip', title: t('compress.cmd.zip'), group: FILE, keys: ['Mod+S'], keywords: ['download', 'zip', 'save'], when: done, run: () => S.app.download() },
        { id: 'cp.each', title: t('compress.cmd.each'), group: FILE, keywords: ['download', 'files'], when: done, run: () => S.output.downloadEach() },
        { id: 'cp.save-drive', title: t('compress.cmd.save_drive'), group: FILE, keys: ['Shift+Mod+S'], keywords: ['drive', 'keep'], when: done, run: () => S.output.saveDrive() },
        { id: 'cp.run', title: t('compress.cmd.run'), group: RUN, keys: ['Mod+Enter'], keywords: ['start', 'go', 'shrink', 'optimise', 'optimize'], when: has, run: () => S.queue.start() },
        { id: 'cp.cancel', title: t('compress.cmd.cancel'), group: RUN, keys: ['Escape'], keywords: ['stop'], when: () => S.queue.busy(), run: () => S.queue.cancel() },
        { id: 'cp.undo', title: t('compress.cmd.undo'), group: EDIT, keys: ['Mod+Z'], when: () => S.history.canUndo(), run: () => S.history.undo() },
        { id: 'cp.redo', title: t('compress.cmd.redo'), group: EDIT, keys: ['Shift+Mod+Z', 'Mod+Y'], when: () => S.history.canRedo(), run: () => S.history.redo() },
        { id: 'cp.remove', title: t('compress.cmd.remove'), group: EDIT, keywords: ['delete'], when: has, run: () => S.app.remove([S.items.selected().id]) },
        { id: 'cp.clear', title: t('compress.cmd.clear'), group: EDIT, keywords: ['empty', 'remove all'], when: has, run: () => S.app.clear() },
        ...Object.keys(FMT).map((f) => ({ id: 'cp.format.' + f, title: t('compress.cmd.format', { format: FMT[f] }), group: RUN, keywords: ['format', 'type', f],
          checked: () => set().format === f, when: () => f === 'auto' || f === 'jpeg' || f === 'png' || !!S.queue.can()[f], run: () => S.app.change({ format: f }, 'format') })),
        { id: 'cp.mode.quality', title: t('compress.cmd.mode_quality'), group: RUN, keywords: ['quality'], checked: () => set().mode === 'quality', run: () => S.app.change({ mode: 'quality' }, 'mode') },
        { id: 'cp.mode.size', title: t('compress.cmd.mode_size'), group: RUN, keywords: ['target', 'size', 'kb', 'mb'], checked: () => set().mode === 'size', run: () => S.app.change({ mode: 'size' }, 'mode') },
        { id: 'cp.next', title: t('compress.cmd.next'), group: VIEW, keys: [], when: has, run: () => S.view.step(1) },
        { id: 'cp.prev', title: t('compress.cmd.prev'), group: VIEW, keys: [], when: has, run: () => S.view.step(-1) },
        { id: 'cp.zoom.fit', title: t('compress.cmd.zoom_fit'), group: VIEW, when: has, run: () => S.view.slider().zoom('fit') },
        { id: 'cp.zoom.100', title: t('compress.cmd.zoom_100'), group: VIEW, keywords: ['actual size', 'pixels'], when: has, run: () => S.view.slider().zoom(1) },
      ]);
    };
    register();
    S.onLang(register);
    if (C.provide) C.provide({ prepare: loadAI });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
