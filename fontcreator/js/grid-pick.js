/* Slop Font: a selection of glyphs in the grid (js/grid.js), so an action reaches twenty accented letters at once.
 * Ctrl (⌘) + click adds or removes a cell, Shift + click or Shift + an arrow key selects the cells between the first one
 * and this one, a plain click (or Escape) starts again. The panel's Copy from, Add an accent from and Delete, and the
 * grid's right-click menu (js/menus.js), act on the selection, each as one undo step. Classic script, after grid.js.
 * FC.pick:
 *   click(id, e) → true when the click picked (Shift or Ctrl), false for a plain click (which clears the selection)
 *   extendTo(id)  clear()  has(id)  ids() (in the grid's order)  targets(id?) → the selection when it holds more than one
 *                 glyph (and id, when given), else [id or the current glyph]
 *   clearOutlines(ids)  remove(ids)  copyFrom(ids, key, { add })  paint()
 *   askCopyFrom(ids, add), askDelete(ids)   the panel's and the menu's Copy from…, Add an accent from… and Delete… */
(function (g) {
  'use strict';
  const S = () => g.FC.state, F = () => g.SlopFont, t = (k, v) => g.FC.t(k, v);
  const picked = new Set();
  let anchor = null;
  const cellsEl = () => document.getElementById('fc-cells');
  const order = () => [...(cellsEl() ? cellsEl().querySelectorAll('.fc-cell') : [])].map((c) => c.dataset.id);
  function paint() {
    const box = cellsEl();
    if (!box) return;
    for (const c of box.querySelectorAll('.fc-cell')) c.classList.toggle('fc-picked', picked.has(c.dataset.id));
    const note = document.getElementById('fc-picked');
    if (note) { note.hidden = picked.size < 2; note.textContent = picked.size > 1 ? t('fontcreator.pick.count', { n: picked.size }) : ''; }
  }
  function range(a, b) {
    const all = order(), i = all.indexOf(a), j = all.indexOf(b);
    if (i < 0 || j < 0) return [b];
    return all.slice(Math.min(i, j), Math.max(i, j) + 1);
  }
  function extendTo(id) {
    const from = anchor || S().cur();
    picked.clear();
    for (const x of range(from, id)) picked.add(x);
    anchor = from;
    paint();
  }
  function click(id, e) {
    if (e && e.shiftKey) { extendTo(id); return true; }
    if (e && (e.ctrlKey || e.metaKey)) {
      if (!picked.size && S().cur() !== id) picked.add(S().cur());   // the open glyph counts as the first one
      if (picked.has(id)) picked.delete(id); else picked.add(id);
      anchor = id;
      paint();
      return true;
    }
    clear();
    anchor = id;
    return false;
  }
  function clear() { picked.clear(); paint(); }
  const ids = () => order().filter((x) => picked.has(x));
  function targets(id) {
    if (!id) return picked.size > 1 ? ids() : [S().cur()];
    return picked.size > 1 && picked.has(id) ? ids() : [id];
  }
  /** The glyph for an id inside an edit, made when the character is not in the font yet. */
  function glyphOf(p, id) {
    const gl = p.glyphs.find((x) => x.id === id);
    if (gl) return gl;
    const cp = F().charset.cpOf(id);
    return cp == null ? null : F().model.ensure(p, cp);
  }
  function clearOutlines(list) {
    S().edit(t('fontcreator.pick.undo_clear', { n: list.length }), 'project', (p) => { for (const id of list) { const gl = p.glyphs.find((x) => x.id === id); if (gl) gl.contours = []; } });
    S().clearSel();
  }
  function remove(list) {
    const real = list.filter((id) => id !== '.notdef' && S().project().glyphs.some((x) => x.id === id));
    if (!real.length) throw new Error(t('fontcreator.panel.not_in_font'));
    S().edit(t('fontcreator.pick.undo_delete', { n: real.length }), 'project', (p) => { for (const id of real) F().model.remove(p, id); });
    clear();
    return real.length;
  }
  function copyFrom(list, key, o = {}) {
    const src = F().model.find(S().project(), key);
    if (!src) throw new Error(t('fontcreator.ops.no_glyph', { key }));
    const to = list.filter((id) => id !== src.id || o.add);
    if (!to.length) throw new Error(t('fontcreator.ops.same_glyph'));
    const moved = F().paths.move(src.contours, Number(o.dx) || 0, Number(o.dy) || 0);
    S().edit(t(o.add ? 'fontcreator.ops.undo_add_from' : 'fontcreator.ops.undo_copy_from', { name: src.name }), 'project', (p) => {
      for (const id of to) {
        const gl = glyphOf(p, id);
        if (!gl) continue;
        gl.contours = JSON.parse(JSON.stringify(o.add ? gl.contours.concat(moved) : moved));
        if (!o.add) gl.advance = src.advance;
      }
    });
    S().clearSel();
    return src.name;
  }
  async function askCopyFrom(list, add) {
    const w = add ? 'add_from' : 'copy_from';
    const k = await g.SlopUI.prompt(t(`fontcreator.panel.${w}_title`), t(`fontcreator.panel.${w}_msg`), '');
    if (!k) return;
    const name = list.length > 1 ? copyFrom(list, k.trim(), { add }) : g.FC.ops.copyFrom(k.trim(), { add });
    g.SlopUI.toast(t(add ? 'fontcreator.panel.added' : 'fontcreator.panel.copied', { name }));
  }
  async function askDelete(list) {
    const v = S().view();
    if (list.length < 2) {
      if (v.virtual) throw new Error(t('fontcreator.panel.not_in_font'));
      if (!(await g.SlopUI.confirm(t('fontcreator.panel.delete_title'), t('fontcreator.panel.delete_msg', { name: v.name }), t('ui.delete'), { danger: true }))) return;
      S().edit(t('fontcreator.panel.undo_delete', { name: v.name }), 'project', (p) => F().model.remove(p, v.id));
      return;
    }
    if (await g.SlopUI.confirm(t('fontcreator.pick.delete_title', { n: list.length }), t('fontcreator.pick.delete_msg', { n: list.length }), t('ui.delete'), { danger: true })) remove(list);
  }
  g.FC.pick = { askCopyFrom, askDelete, click, extendTo, clear, has: (id) => picked.has(id), ids, targets, size: () => picked.size, clearOutlines, remove, copyFrom, paint };
})(window);
