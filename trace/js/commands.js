/* Slop Trace: SlopCmd commands (Ctrl+K, the shortcut editor, macros) for the page's own actions, and the assistant's
 * commands with arguments (ai-commands.js), loaded by SlopCmd.prepare() when the AI panel (or WebMCP, a macro) first
 * asks, after shared/commands/sources.js. Ctrl+Enter downloads the SVG; Ctrl+Z and Ctrl+Shift+Z (Ctrl+Y) undo and redo
 * a setting; B and C pick black and white or colour. Classic script, after main.js. */
(function (g) {
  'use strict';
  const HERE = (document.currentScript && document.currentScript.src) || location.href;
  const load = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src: new URL(src, HERE).href });
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);
  });
  function init() {
    const C = g.SlopCmd, A = g.SlopTraceApp;
    if (!C || !A || !A.state) return;
    C.init({ app: 'trace' });
    const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
    const S = A.state, has = () => !!S.pic, out = (fn) => () => A.panel.act(fn);
    const list = () => [
      { id: 'trace.open', title: t('trace.cmd.open'), group: t('menu.file'), keywords: ['image', 'picture', 'png', 'jpg', 'import', 'add'], run: () => A.io.pick() },
      { id: 'trace.download', title: t('trace.cmd.download'), group: t('menu.file'), keys: ['Ctrl+Enter'], keywords: ['export', 'save', 'svg', 'vector'], when: has, run: out(A.io.download) },
      { id: 'trace.vector', title: t('trace.cmd.vector', { app: g.slopAppName ? g.slopAppName('vector') : 'SlopVector' }), group: t('menu.file'), keywords: ['edit', 'illustrator', 'send'], when: has, run: out(A.io.toVector) },
      { id: 'trace.copy', title: t('trace.cmd.copy'), group: t('menu.edit'), keywords: ['clipboard', 'svg', 'code', 'markup'], when: has, run: out(A.io.copy) },
      { id: 'trace.png', title: t('trace.cmd.png'), group: t('menu.file'), keywords: ['image', 'raster', 'export'], when: has, run: out(A.io.png) },
      { id: 'trace.drive', title: t('trace.cmd.drive'), group: t('menu.file'), keywords: ['save', 'drive'], when: has, run: out(A.io.saveToDrive) },
      { id: 'trace.undo', title: t('trace.cmd.undo'), group: t('menu.edit'), keys: ['Ctrl+Z'], when: () => S.canUndo(), run: () => S.undo() },
      { id: 'trace.redo', title: t('trace.cmd.redo'), group: t('menu.edit'), keys: ['Ctrl+Shift+Z', 'Ctrl+Y'], when: () => S.canRedo(), run: () => S.redo() },
      { id: 'trace.mono', title: t('trace.cmd.mode', { mode: t('trace.mode.mono') }), group: t('trace.panel.trace'), keys: ['B'], keywords: ['black', 'white', 'threshold', 'potrace'], run: () => S.set({ mode: 'mono' }) },
      { id: 'trace.color', title: t('trace.cmd.mode', { mode: t('trace.mode.color') }), group: t('trace.panel.trace'), keys: ['C'], keywords: ['colour', 'palette', 'layers'], run: () => S.set({ mode: 'color' }) },
      ...S.PRESETS.map((p) => ({ id: 'trace.preset.' + p, title: t('trace.cmd.preset', { preset: t('trace.preset.' + p) }), group: t('trace.panel.start'), keywords: ['preset', p], run: () => S.usePreset(p) })),
      { id: 'trace.reset', title: t('trace.panel.reset'), group: t('trace.panel.shape'), keywords: ['defaults'], run: () => S.reset() },
      { id: 'trace.show.side', title: t('trace.cmd.show', { what: t('trace.view.side') }), group: t('menu.view'), keywords: ['compare', 'before', 'after'], when: has, run: () => A.view.show('side') },
      { id: 'trace.show.result', title: t('trace.cmd.show', { what: t('trace.view.result') }), group: t('menu.view'), when: has, run: () => A.view.show('result') },
      { id: 'trace.show.original', title: t('trace.cmd.show', { what: t('trace.view.original') }), group: t('menu.view'), when: has, run: () => A.view.show('original') },
      { id: 'trace.outlines', title: t('trace.cmd.outlines'), group: t('menu.view'), keys: ['O'], keywords: ['wireframe', 'paths', 'nodes'], when: has, run: () => A.view.outlines() },
      { id: 'trace.fit', title: t('trace.cmd.fit'), group: t('menu.view'), keywords: ['zoom'], when: has, run: () => A.zoom.fit() },
    ];
    C.register(list());
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => C.register(list()));
    if (C.provide) C.provide({ prepare: () => (g.SlopCmdSources ? Promise.resolve() : load('../../shared/commands/sources.js')).then(() => load('ai-commands.js')) });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
