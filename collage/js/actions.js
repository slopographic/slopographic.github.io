/* Slop Collage: what can be done to the collage, in one place for the pointer (js/drag.js), the keys (js/keys.js), the
 * panel, the right-click menu, the photo strip and the commands. Each is one undo step with its name (Undo says what it
 * undoes). Classic script; window.CL.act. */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {}), C = g.SlopCollage, D = () => C.doc, Lay = () => C.layout;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const S = () => CL.state, P = () => CL.photos;
  const toast = (m) => { if (g.SlopUI) g.SlopUI.toast(m); };

  /** The photo of cell i and its frame on the preview, for a zoom or a move in screen terms. */
  function geo(i) {
    const c = S().get().cells[i], f = CL.stage.frames()[i], z = c && c.photo ? P().size(c.photo) : null;
    return c && f && z ? { c, box: { x: f.x, y: f.y, w: f.w, h: f.h }, img: Lay().turned(z, c.turn) } : null;
  }
  const add = (i) => g.SlopIntake.pick({ to: 'collage', data: i != null && i >= 0 ? { cell: i } : undefined });
  const drive = (i) => g.SlopIntake.fromDrive({ to: 'collage', data: i != null && i >= 0 ? { cell: i } : undefined });
  function swap(i, j) {
    if (i === j || i < 0 || j < 0) return false;
    const ok = S().change(t('collage.undo.swap'), (d) => D().swap(d, i, j));
    S().armSwap(-1);
    S().select(j);
    return ok;
  }
  function remove(i) { if (S().change(t('collage.undo.remove'), (d) => D().remove(d, i))) toast(t('collage.toast.removed')); }
  const rotate = (i, dir) => S().change(t('collage.undo.rotate'), (d) => D().set(d, i, { turn: d.cells[i].turn + (dir < 0 ? 3 : 1), zoom: 1, cx: 0.5, cy: 0.5 }));
  const fit = (i) => S().change(t('collage.undo.fit'), (d) => D().set(d, i, { zoom: 1, cx: 0.5, cy: 0.5 }));
  /** Cell i's zoom to z (1 to 5), keeping the photo's point under (px, py) of the preview where it is. */
  function zoom(i, z, px, py) {
    const q = geo(i);
    if (!q) return false;
    const v = Lay().zoomAt(q.box, q.img, q.c, z, px, py);
    return S().change(t('collage.undo.zoom'), (d) => D().set(d, i, v), 'zoom:' + i);
  }
  /** The view of cell i moved by dx, dy preview pixels (for live: the drag shows it, the commit records it). */
  function panned(d, i, dx, dy) {
    const q = geo(i);
    return q ? D().set(d, i, Lay().panBy(q.box, q.img, d.cells[i], dx, dy)) : d;
  }
  const pan = (i, dx, dy) => S().change(t('collage.undo.move'), (d) => panned(d, i, dx, dy), 'pan:' + i);
  const caption = (i, text) => S().change(t('collage.undo.caption'), (d) => D().set(d, i, { caption: text }), 'cap:' + i);
  function layout(id) {
    const a = S().aspect();
    return S().change(t('collage.undo.layout'), (d) => D().setTemplate(d, id, C.templates, a));
  }
  /** A layout with n cells, of the kind shown now (freeform stays freeform). */
  function count(n) {
    const now = C.templates.byId(S().get().tpl);
    return layout(C.templates.first(n, now && now.kind === 'free' ? 'free' : 'grid').id);
  }
  const spot = (i, patch, key) => S().change(t('collage.undo.move'), (d) => D().spot(d, i, patch(d.spots[i])), key);
  const front = (i) => { if (S().change(t('collage.undo.front'), (d) => D().front(d, i))) S().select(S().get().cells.length - 1); };
  const look = (label, patch, key) => S().change(label, (d) => D().look(d, patch, C.templates, C.sizes, C.sizes.aspect(patch.size || d.size)), key);
  function shuffle() { if (D().filled(S().get()) > 1) S().change(t('collage.undo.shuffle'), (d) => D().shuffle(d)); }
  /** Photo id into cell i (from the strip): a photo in another cell swaps with it. */
  function place(i, id) {
    if (i < 0) return false;
    const ok = S().change(t('collage.undo.place'), (d) => D().place(d, i, id));
    S().select(i);
    return ok;
  }
  /** Photo id into the selected cell, else the first empty one. */
  function placeSomewhere(id) {
    const d = S().get(), sel = S().sel(), empty = d.cells.findIndex((c) => !c.photo);
    if (sel >= 0) return place(sel, id);
    if (empty >= 0) return place(empty, id);
    toast(t('collage.toast.pick_cell'));
    return false;
  }
  const forget = (id) => S().change(t('collage.undo.forget'), (d) => D().forget(d, id));
  function undo() { const l = S().undo(); toast(l ? t('collage.toast.undone', { what: l }) : t('collage.toast.no_undo')); return l; }
  function redo() { const l = S().redo(); toast(l ? t('collage.toast.redone', { what: l }) : t('collage.toast.no_redo')); return l; }
  /** Start the swap of cell i: the next cell chosen swaps with it (Escape stops). */
  function startSwap(i) {
    if (i < 0) return;
    S().armSwap(i);
    toast(t('collage.toast.swap_pick'));
  }
  async function clear() {
    if (!D().filled(S().get()) && !S().get().extra.length) return;
    if (S().clear(t('collage.undo.clear'))) { S().select(-1); toast(t('collage.toast.cleared')); }
  }

  /** The menu of cell i: right-click, the Menu key, a long press, and the panel's More. */
  function menu(i) {
    const d = S().get(), c = d.cells[i], free = C.draw.isFree(d);
    if (!c) return [];
    if (!c.photo) return [{ label: t('collage.menu.add'), act: () => add(i) }, { label: t('collage.menu.drive'), act: () => drive(i) }];
    const key = (id) => (g.SlopCtx ? g.SlopCtx.keyFor(id) : '');
    return [
      { label: t('collage.menu.replace'), act: () => add(i) },
      { label: t('collage.menu.swap'), act: () => startSwap(i) },
      { label: t('collage.menu.rotate'), key: 'R', act: () => rotate(i, 1) },
      { label: t('collage.menu.fit'), key: '0', act: () => fit(i) },
      free ? { label: t('collage.menu.front'), act: () => front(i) } : null,
      '-',
      { label: t('collage.menu.remove'), key: 'Delete', act: () => remove(i) },
      '-',
      { label: t('collage.menu.undo'), key: key('collage.undo'), disabled: !S().canUndo(), act: undo },
    ].filter(Boolean);
  }
  CL.act = { add, drive, swap, remove, rotate, fit, zoom, pan, panned, caption, layout, count, spot, front, look, shuffle, place, placeSomewhere,
    forget, undo, redo, startSwap, clear, menu, geo };
})(window);
