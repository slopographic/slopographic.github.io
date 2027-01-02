/* Slop Collage: SlopCmd commands (Ctrl+K and the shortcut editor) for the page's own actions: add photos, download
 * (Ctrl+Enter), save to Slop Drive, undo (Ctrl+Z) and redo (Ctrl+Shift+Z, Ctrl+Y), a layout for 2 to 9 photos, freeform,
 * each page size, each file format, shuffle and start over, and the selected photo's turn, fit, swap and take out. The
 * assistant's commands with arguments (ai-commands.js) are loaded by SlopCmd.prepare() when the AI panel (or WebMCP, a
 * macro) first asks, after shared/commands/sources.js. Classic script, after main.js. */
(function (g) {
  'use strict';
  const HERE = (document.currentScript && document.currentScript.src) || location.href;
  const load = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src: new URL(src, HERE).href });
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.append(s);
  });
  function init() {
    const K = g.SlopCmd, CL = g.CL, C = g.SlopCollage;
    if (!K || !CL || !CL.state) return;
    K.init({ app: 'collage' });
    const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
    const S = CL.state, A = CL.act, has = () => C.doc.filled(S.get()) > 0;
    const sel = () => { const i = S.sel(), c = S.get().cells[i]; return c && c.photo ? i : -1; };
    const onSel = (fn) => () => { const i = sel(); if (i >= 0) fn(i); };
    const grid = () => !C.draw.isFree(S.get());
    const G = { file: t('menu.file'), edit: t('menu.edit'), layout: t('collage.cmd.g_layout'), size: t('collage.cmd.g_size'), photo: t('collage.cmd.g_photo') };
    // titles and groups in the current language: built again on a language change
    const list = () => [
      { id: 'collage.open', title: t('collage.cmd.open'), group: G.file, keywords: ['add', 'photos', 'pictures', 'import'], run: () => A.add(null) },
      { id: 'collage.drive', title: t('collage.cmd.drive'), group: G.file, keywords: ['drive', 'add'], run: () => A.drive(null) },
      { id: 'collage.download', title: t('collage.cmd.download'), group: G.file, keys: ['Mod+Enter'], keywords: ['export', 'save', 'png', 'jpeg', 'pdf'], when: has, run: () => CL.out.download() },
      { id: 'collage.save-drive', title: t('collage.cmd.save_drive'), group: G.file, keywords: ['drive', 'save'], when: has, run: () => CL.out.saveToDrive() },
      { id: 'collage.undo', title: t('collage.cmd.undo'), group: G.edit, keys: ['Mod+Z'], when: () => S.canUndo(), run: () => A.undo() },
      { id: 'collage.redo', title: t('collage.cmd.redo'), group: G.edit, keys: ['Shift+Mod+Z', 'Mod+Y'], when: () => S.canRedo(), run: () => A.redo() },
      { id: 'collage.shuffle', title: t('collage.cmd.shuffle'), group: G.edit, keywords: ['mix', 'random'], when: () => C.doc.filled(S.get()) > 1, run: () => A.shuffle() },
      { id: 'collage.clear', title: t('collage.cmd.clear'), group: G.edit, keywords: ['new', 'reset', 'start over'], when: () => has() || S.get().extra.length > 0, run: () => A.clear() },
      { id: 'collage.sample', title: t('collage.cmd.sample'), group: G.file, keywords: ['example', 'demo', 'try'], run: () => CL.io.sample().then((f) => g.SlopIntake.sample(f, { to: 'collage' })) },
      ...C.templates.COUNTS.map((n) => ({ id: 'collage.count.' + n, title: t('collage.cmd.count', { n }), group: G.layout, keywords: ['layout', 'grid', 'template', String(n)], run: () => A.count(n) })),
      { id: 'collage.freeform', title: t('collage.cmd.freeform'), group: G.layout, keywords: ['free', 'scatter', 'polaroid'], when: grid,
        run: () => A.layout(C.templates.first(C.templates.byId(S.get().tpl).n, 'free').id) },
      { id: 'collage.gridform', title: t('collage.cmd.gridform'), group: G.layout, keywords: ['grid', 'mosaic'], when: () => !grid(),
        run: () => A.layout(C.templates.first(C.templates.byId(S.get().tpl).n).id) },
      ...C.sizes.PRESETS.filter((p) => p.group !== 'custom').map((p) => ({ id: 'collage.size.' + p.id, title: t('collage.cmd.size', { size: t('collage.size.' + p.id) }), group: G.size,
        keywords: ['size', 'page', p.group, p.id], run: () => A.look(t('collage.undo.size_page'), { size: { id: p.id, land: S.get().size.land } }) })),
      ...['png', 'jpeg', 'pdf'].map((f) => ({ id: 'collage.format.' + f, title: t('collage.cmd.format', { fmt: f.toUpperCase() }), group: G.file, keywords: ['format', f], run: () => S.setPrefs({ format: f }) })),
      { id: 'collage.rotate', title: t('collage.cmd.rotate'), group: G.photo, keywords: ['turn'], when: () => sel() >= 0, run: onSel((i) => A.rotate(i, 1)) },
      { id: 'collage.fit', title: t('collage.cmd.fit'), group: G.photo, keywords: ['reset', 'zoom'], when: () => sel() >= 0 && grid(), run: onSel((i) => A.fit(i)) },
      { id: 'collage.swap', title: t('collage.cmd.swap'), group: G.photo, keywords: ['move', 'exchange'], when: () => sel() >= 0 && grid(), run: onSel((i) => A.startSwap(i)) },
      { id: 'collage.remove', title: t('collage.cmd.remove'), group: G.photo, keywords: ['delete', 'take out'], when: () => sel() >= 0, run: onSel((i) => A.remove(i)) },
    ];
    K.register(list());
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => K.register(list()));
    K.provide({
      prepare: () => (g.SlopCmdSources ? Promise.resolve() : load('../../shared/commands/sources.js')).then(() => (K.get('collage.ai.new-collage') ? null : load('ai-commands.js'))),
      state: () => {
        const d = S.get(), name = (id) => { const p = CL.photos.get(id); return p ? p.name : id; }, px = C.sizes.pixels(d.size);
        return { app: 'Slop Collage', layout: d.tpl, layouts: C.templates.forCount(d.cells.length).map((x) => x.id), selected: S.sel() >= 0 ? S.sel() + 1 : null,
          cells: d.cells.map((c, i) => ({ cell: i + 1, photo: c.photo ? name(c.photo) : null, zoom: c.zoom, turn: c.turn * 90, caption: c.caption })),
          notInCollage: d.extra.map(name), size: Object.assign({ pixels: [px.w, px.h] }, d.size), spacing: d.gap, outerBorder: d.margin, corners: d.radius,
          photoBorder: d.border, borderColor: d.borderColor, background: d.bg, captions: d.cap, format: CL.out.format(),
          photos: CL.photos.all().map((p) => ({ name: p.name, width: p.w, height: p.h })) };
      },
      checkpoint: () => { const snap = S.snapshot(); return () => S.restore(snap); },
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
