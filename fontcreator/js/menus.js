/* Slop Font: right-click menus (and the Menu key, Shift+F10) on the glyph editor's canvas and on the grid's cells, built
 * on SlopCtx (shared/ctxmenu.js). Every item is one the page already has: FC.clip (cut, copy, paste), FC.ops (delete,
 * union, subtract, flip), the select tool's Select all, and on a cell FC.pick's actions, which reach every picked glyph
 * when the cell is one of them. Classic script, after the editor, the grid and grid-pick.js. FC.menus: canvasItems(),
 * cellItems(id), bind(). */
(function (g) {
  'use strict';
  const S = () => g.FC.state, t = (k, v) => g.FC.t(k, v);
  const key = (id, fb) => (g.SlopCtx ? g.SlopCtx.keyFor(id, fb) : fb || '');
  const safe = (fn) => () => { try { const r = fn(); if (r && r.catch) r.catch((e) => g.SlopUI.toast(e.message)); } catch (e) { g.SlopUI.toast(e.message); } };
  const selectTool = () => g.FC.tools.all.select;
  function canvasItems() {
    const n = g.FC.ops.selected().length, has = S().view().contours.length > 0, C = g.FC.clip;
    return [
      { label: t('ui.cut'), key: key('fontcreator.cut', 'Ctrl+X'), disabled: !n, act: safe(() => C.cut()) },
      { label: t('ui.copy'), key: key('fontcreator.copy', 'Ctrl+C'), disabled: !n, act: safe(() => C.copy()) },
      { label: t('ui.paste'), key: key('fontcreator.paste', 'Ctrl+V'), disabled: !C.has(), act: safe(() => C.paste()) },
      { label: t('ui.delete'), key: 'Delete', disabled: !S().sel.points.size, act: safe(() => selectTool().removeSelected()) },
      '-',
      { label: t('fontcreator.cmd.union'), disabled: !has, act: safe(() => g.FC.ops.boolean('union')) },
      { label: t('fontcreator.cmd.subtract'), disabled: n < 2, act: safe(() => g.FC.ops.boolean('minus')) },
      { label: t('fontcreator.cmd.flip_h'), disabled: !has, act: safe(() => g.FC.ops.flip('h')) },
      { label: t('fontcreator.cmd.flip_v'), disabled: !has, act: safe(() => g.FC.ops.flip('v')) },
      '-',
      { label: t('ui.select_all'), key: 'Ctrl+A', disabled: !has, act: () => { g.FC.tools.set('select'); selectTool().selectAll(); } },
    ];
  }
  function cellItems(id) {
    const P = g.FC.pick, list = P.targets(id), many = list.length > 1, C = g.FC.clip;
    const gl = S().project().glyphs.find((x) => x.id === id), drawn = list.some((x) => { const y = S().project().glyphs.find((z) => z.id === x); return y && y.contours.length; });
    // a single glyph's action runs on it in the editor (opened first), as the panel's would
    const on = (fn) => safe(() => { if (!many && S().cur() !== id) S().select(id); return fn(); });
    const items = [];
    if (!many) items.push({ label: t('fontcreator.menu.open'), key: 'Enter', act: () => { P.clear(); g.FC.grid.open(id, true); } });
    else items.push({ label: t('fontcreator.pick.count', { n: list.length }), disabled: true });
    items.push('-',
      { label: t('fontcreator.menu.copy_outline'), disabled: many || !(gl && gl.contours.length), act: () => C.copyGlyph(id) },
      { label: t('fontcreator.menu.paste_outline'), disabled: many || !C.has(), act: on(() => C.paste()) },
      { label: t('fontcreator.menu.clear', { n: list.length }), disabled: !drawn, act: safe(() => P.clearOutlines(list)) },
      '-',
      { label: t('fontcreator.panel.copy_from'), act: on(() => P.askCopyFrom(list, false)) },
      { label: t('fontcreator.panel.add_from'), act: on(() => P.askCopyFrom(list, true)) },
      '-',
      { label: many ? t('fontcreator.menu.delete_n', { n: list.length }) : t('fontcreator.panel.delete_glyph'), disabled: !many && !gl, act: on(() => P.askDelete(list)) });
    return items;
  }
  function bind() {
    if (!g.SlopCtx) return;
    const canvas = g.FC.editor.canvas(), cells = document.getElementById('fc-cells');
    if (canvas) g.SlopCtx.bind(canvas, () => canvasItems());
    if (cells) g.SlopCtx.bind(cells, (target) => { const c = target && target.closest && target.closest('.fc-cell'); return c ? cellItems(c.dataset.id) : null; });
  }
  g.FC.menus = { canvasItems, cellItems, bind };
})(window);
