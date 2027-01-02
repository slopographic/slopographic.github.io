/* Slop Collage for the assistant (the AI panel, Ctrl+K forms, macros and WebMCP): SlopCmd commands with argument schemas,
 * loaded on demand by SlopCmd.prepare() (commands.js). Each one is the page's own action (CL.act, CL.state, CL.out), one
 * undo step that the person sees, and "Undo all AI changes" is the snapshot (commands.js checkpoint). Cells count from 1.
 *   new_collage        count, layout?, freeform?           a new collage (the photos taken out, the look kept)
 *   add_photos         files[] (Slop Drive) | sample, cell?   photos into the collage
 *   set_layout         count?, layout?, freeform?          another layout (the photos fill it in order)
 *   set_page_size      size, landscape?, width?, height?   social, print or a size of your own
 *   set_look           spacing, outer_border, corners, photo_border, border_color, background
 *   set_caption        cell, text            set_caption_style   size, font, color, shade
 *   edit_photo         cell, zoom?, x?, y?, turn?          zoom 1 to 5, the photo's point at the cell's centre (0..1)
 *   swap_photos        a, b                  remove_photo   cell          shuffle_photos
 *   export_collage     format, to (download | drive | both), name?, quality? */
(function (g) {
  'use strict';
  const K = g.SlopCmd, CL = g.CL, C = g.SlopCollage;
  if (!K || !CL || K.get('collage.ai.new-collage')) return;
  const S = CL.state, A = CL.act, T = C.templates;
  const t = (k) => (g.SlopI18n ? g.SlopI18n.t(k) : k);   // the undo steps' names, as the person's own changes have them
  const add = (tool, title, args, run, extra) => Object.assign({ id: 'collage.ai.' + tool.replace(/_/g, '-'), tool, title, group: 'AI', hidden: true, destructive: false, args,
    run: (a) => run(a || g.SlopCmdArgs.defaults(args)) }, extra);
  const CELL = { name: 'cell', type: 'number', integer: true, min: 1, max: 9, required: true, description: '1 is the first cell' };
  const COLOR = (name) => ({ name, type: 'color' });
  const cellOf = (n) => { const i = Math.round(n) - 1, d = S.get(); if (!(i >= 0 && i < d.cells.length)) throw new Error(`The collage has ${d.cells.length} cells`); return i; };
  const photoAt = (n) => { const i = cellOf(n); if (!S.get().cells[i].photo) throw new Error(`Cell ${n} has no photo`); return i; };
  const said = () => {
    const d = S.get(), name = (id) => (CL.photos.get(id) || {}).name || id;
    return `Layout ${d.tpl} (${d.cells.length} cells): ` + d.cells.map((c, i) => `${i + 1}: ${c.photo ? name(c.photo) : 'empty'}`).join(', ') +
      (d.extra.length ? `. Not in the collage: ${d.extra.map(name).join(', ')}.` : '.');
  };
  /** The layout asked for: an id, else the first of a count (freeform or not). */
  function layoutOf(a) {
    if (a.layout) { if (!T.byId(a.layout)) throw new Error(`No layout ${a.layout}: ${T.LIST.map((x) => x.id).join(', ')}`); return a.layout; }
    const now = T.byId(S.get().tpl), n = a.count || (now ? now.n : 4), free = a.freeform == null ? now && now.kind === 'free' : a.freeform;
    return T.first(n, free ? 'free' : 'grid').id;
  }
  const LAYOUT = [{ name: 'count', type: 'number', integer: true, min: 2, max: 9, description: 'photos in the layout' },
    { name: 'layout', type: 'enum', values: T.LIST.map((x) => x.id), description: 'a layout id (g = grid, m = mosaic, free = freeform; the number is its cells)' },
    { name: 'freeform', type: 'boolean', description: 'photos laid loosely on the page, each moved and turned by hand' }];
  K.register([
    add('new_collage', 'New collage', LAYOUT, (a) => { A.clear(); A.layout(layoutOf(a)); return said(); },
      { destructive: true, description: 'Start a new collage: the photos are taken out, the look (spacing, colours, size) is kept.' }),
    add('add_photos', 'Add photos to the collage', [{ name: 'files', type: 'array', items: { type: 'string' }, maxItems: 40, description: 'Slop Drive names or ids of pictures' },
      { name: 'sample', type: 'boolean', description: 'four sample photos instead' }, { name: 'cell', type: 'number', integer: true, min: 1, max: 9, description: 'the cell the first photo goes in' }], async (a) => {
      let files = [];
      if (a.sample) files = await CL.io.sample();
      else for (const f of a.files || []) { const r = await g.SlopCmdSources.driveFile(f); files.push(new File([r.blob], r.name, { type: r.type || r.blob.type })); }
      if (!files.length) throw new Error('Give files (Slop Drive names or ids) or sample: true');
      await g.SlopIntake.take(files, { to: 'collage', source: 'api', data: a.cell ? { cell: cellOf(a.cell) } : undefined });
      return said();
    }, { description: 'Put pictures in the collage: into the cell given, then the empty cells; the rest wait in the photo strip.' }),
    add('set_layout', 'Set the layout', LAYOUT, (a) => { A.layout(layoutOf(a)); return said(); }),
    add('set_page_size', 'Set the page size', [{ name: 'size', type: 'enum', values: C.sizes.PRESETS.map((p) => p.id), required: true,
      description: 'square, portrait (4:5), story (9:16), wide (16:9), banner (3:1), a4, letter, p10x15 (4×6 in), p13x18 (5×7 in) or custom' },
    { name: 'landscape', type: 'boolean', description: 'print sizes only: turned sideways' }, { name: 'width', type: 'number', integer: true, min: 200, max: 8000 },
    { name: 'height', type: 'number', integer: true, min: 200, max: 8000 }], (a) => {
      A.look(t('collage.undo.size_page'), { size: { id: a.size, land: !!a.landscape, w: a.width, h: a.height } });
      const px = C.sizes.pixels(S.get().size);
      return `The page is ${px.w} × ${px.h} px.`;
    }),
    add('set_look', 'Set spacing, borders and colours', [{ name: 'spacing', type: 'number', min: 0, max: 120, description: 'between photos, in thousandths of the shorter side' },
      { name: 'outer_border', type: 'number', min: 0, max: 200 }, { name: 'corners', type: 'number', min: 0, max: 250, description: 'corner radius' },
      { name: 'photo_border', type: 'number', min: 0, max: 80 }, COLOR('border_color'), COLOR('background')], (a) => {
      const p = {};
      if (a.spacing != null) p.gap = a.spacing;
      if (a.outer_border != null) p.margin = a.outer_border;
      if (a.corners != null) p.radius = a.corners;
      if (a.photo_border != null) p.border = a.photo_border;
      if (a.border_color) p.borderColor = a.border_color;
      if (a.background) p.bg = a.background;
      A.look(t('collage.panel.look'), p);
      const d = S.get();
      return `Spacing ${d.gap}, outer border ${d.margin}, corners ${d.radius}, photo border ${d.border} ${d.borderColor}, background ${d.bg}.`;
    }),
    add('set_caption', 'Set a caption', [CELL, { name: 'text', type: 'string', maxLength: 140, required: true }], (a) => { A.caption(photoAt(a.cell), a.text); return `Cell ${a.cell}: “${a.text}”.`; }),
    add('set_caption_style', 'Set the caption style', [{ name: 'size', type: 'enum', values: ['s', 'm', 'l'] }, { name: 'font', type: 'enum', values: C.doc.FONTS },
      COLOR('color'), { name: 'shade', type: 'boolean', description: 'a dark shade behind the text' }], (a) => {
      const cap = {};
      for (const k of ['size', 'font', 'color', 'shade']) if (a[k] != null) cap[k] = a[k];
      A.look(t('collage.panel.captions'), { cap });
      return JSON.stringify(S.get().cap);
    }),
    add('edit_photo', 'Zoom, move or turn a photo', [CELL, { name: 'zoom', type: 'number', min: 1, max: 5 }, { name: 'x', type: 'number', min: 0, max: 1, description: 'the photo\'s point at the cell\'s centre, across' },
      { name: 'y', type: 'number', min: 0, max: 1, description: 'down' }, { name: 'turn', type: 'enum', values: ['0', '90', '180', '270'] }], (a) => {
      const i = photoAt(a.cell), p = {};
      if (a.zoom != null) p.zoom = a.zoom;
      if (a.x != null) p.cx = a.x;
      if (a.y != null) p.cy = a.y;
      if (a.turn != null) p.turn = Number(a.turn) / 90;
      S.change(t('collage.undo.move'), (d) => C.doc.set(d, i, p));
      const c = S.get().cells[i];
      return `Cell ${a.cell}: zoom ${c.zoom}, centre ${c.cx.toFixed(2)}, ${c.cy.toFixed(2)}, turned ${c.turn * 90}°.`;
    }),
    add('swap_photos', 'Swap two photos', [Object.assign({}, CELL, { name: 'a' }), Object.assign({}, CELL, { name: 'b' })], (a) => { A.swap(cellOf(a.a), cellOf(a.b)); return said(); }),
    add('remove_photo', 'Take a photo out', [CELL], (a) => { A.remove(photoAt(a.cell)); return said(); }, { description: 'The photo leaves its cell and waits in the photo strip.' }),
    add('shuffle_photos', 'Shuffle the photos', [], () => { A.shuffle(); return said(); }),
    add('export_collage', 'Export the collage', [{ name: 'format', type: 'enum', values: ['png', 'jpeg', 'pdf'], default: 'png' },
      { name: 'to', type: 'enum', values: ['download', 'drive', 'both'], default: 'download' }, { name: 'name', type: 'string', maxLength: 80 },
      { name: 'quality', type: 'number', min: 0.5, max: 1, description: 'JPEG quality' }], async (a) => {
      const p = { format: a.format || 'png' };
      if (a.name) p.name = a.name;
      if (a.quality) p.quality = a.quality;
      S.setPrefs(p);
      const out = [];
      if (a.to !== 'drive') { const n = await CL.out.download(); if (!n) throw new Error('The collage could not be made'); out.push(`downloaded ${n}`); }
      if (a.to !== 'download') { const r = await CL.out.saveToDrive(); if (!r) throw new Error('The collage could not be saved'); out.push(`saved ${r.name} to Slop Drive`); }
      return out.join(' and ') + '.';
    }),
  ]);
})(window);
