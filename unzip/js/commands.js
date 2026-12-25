/* Slop Unzip: SlopCmd commands (Ctrl+K, the shortcut editor, macros) for the page's own actions, and the assistant's
 * commands with arguments (ai-commands.js), loaded by SlopCmd.prepare() when the AI panel (or WebMCP, a macro) first asks,
 * after shared/commands/sources.js. Ctrl+Enter runs the panel's main button (Extract all, or Make ZIP). Classic script,
 * after main.js. */
(function (g) {
  'use strict';
  const HERE = (document.currentScript && document.currentScript.src) || location.href;
  const load = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src: new URL(src, HERE).href });
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);
  });
  function init() {
    const C = g.SlopCmd, U = g.SlopUnzip;
    if (!C || !U || !U.actions) return;
    C.init({ app: 'unzip' });
    const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k), D = U.docs, A = U.actions;
    const doc = () => D.active(), arch = () => !!doc() && doc().kind === 'archive', packed = () => !!D.pack() && D.pack().pack.items.length > 0;
    const free = () => !U.util.busy.active();
    const main = () => { const d = doc(); if (!d) return A.open(); if (d.kind === 'pack') return A.make(); return A.extract(d.ticks.size ? D.ticked(d) : [d.root]); };
    const list = () => [
      { id: 'unzip.open', title: t('unzip.cmd.open'), group: t('menu.file'), keys: ['Ctrl+O'], keywords: ['zip', 'rar', '7z', 'tar', 'archive', 'extract', 'unpack'], run: () => A.open() },
      { id: 'unzip.drive', title: t('unzip.cmd.from_drive'), group: t('menu.file'), keywords: ['open', 'archive'], run: () => A.fromDrive() },
      { id: 'unzip.main', title: t('unzip.cmd.main'), group: t('menu.file'), keys: ['Ctrl+Enter'], keywords: ['extract', 'unzip', 'unpack', 'make', 'zip'], when: () => free() && (!!doc()), run: main },
      { id: 'unzip.extract-ticked', title: t('unzip.cmd.extract_ticked'), group: t('menu.file'), keywords: ['selection', 'chosen'], when: () => free() && arch() && doc().ticks.size > 0, run: () => A.extract(D.ticked(doc())) },
      { id: 'unzip.zip', title: t('unzip.cmd.zip'), group: t('menu.file'), keywords: ['convert', 'rar to zip', '7z to zip', 'download'], when: () => free() && arch(), run: () => { const d = doc(); return U.extract.zip(d, d.ticks.size ? D.ticked(d) : [d.root]); } },
      { id: 'unzip.to-drive', title: t('unzip.cmd.to_drive'), group: t('menu.file'), keywords: ['save', 'drive'], when: () => free() && arch(), run: () => { const d = doc(); return U.save.toDrive(d, d.ticks.size ? D.ticked(d) : [d.root]); } },
      { id: 'unzip.download', title: t('unzip.cmd.download'), group: t('menu.file'), keywords: ['save', 'file'], when: () => !!doc() && !!doc().current && !doc().current.dir, run: () => U.save.download(doc(), doc().current) },
      { id: 'unzip.new-zip', title: t('unzip.cmd.new_zip'), group: t('menu.file'), keywords: ['compress', 'create', 'pack', 'make zip'], run: () => A.addFiles() },
      { id: 'unzip.make', title: t('unzip.cmd.make'), group: t('menu.file'), keywords: ['compress', 'download zip'], when: () => free() && packed(), run: () => A.make() },
      { id: 'unzip.tick-all', title: t('unzip.cmd.tick_all'), group: t('menu.edit'), keywords: ['select all'], when: () => !!doc(), run: () => D.tick(doc(), [doc().root], true) },
      { id: 'unzip.untick', title: t('unzip.cmd.untick'), group: t('menu.edit'), keywords: ['deselect', 'clear'], when: () => !!doc() && doc().ticks.size > 0, run: () => D.clearTicks(doc()) },
      { id: 'unzip.find', title: t('unzip.cmd.find'), group: t('menu.edit'), keywords: ['search', 'filter'], when: () => !!doc(), run: () => g.document.getElementById('uz-find').focus() },
      { id: 'unzip.undo', title: t('unzip.cmd.undo'), group: t('menu.edit'), keywords: ['restore'], when: () => packed() || (A.history() && D.pack()), run: () => A.undo() },
      { id: 'unzip.close', title: t('unzip.cmd.close'), group: t('menu.file'), keywords: ['tab'], when: () => !!doc(), run: () => A.closeTab() },
    ];
    C.register(list());
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => C.register(list()));
    if (C.provide) C.provide({ prepare: () => (g.SlopCmdSources ? Promise.resolve() : load('../../shared/commands/sources.js')).then(() => load('ai-commands.js')) });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
