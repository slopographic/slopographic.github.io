/* Slop Font: the page's clipboard for outlines. Copy and Cut keep the selected contours (FC.ops.selected()), or a whole
 * glyph's outline from the grid; Paste adds them to the glyph being drawn as one undo step and selects them, so the dot
 * of i goes onto j. Ctrl+C, Ctrl+X, Ctrl+V (js/commands.js), the canvas's and the grid's right-click menus (js/menus.js).
 * The copy stays while the page is open. Classic script, after js/editor/ops.js. FC.clip:
 *   copy() → n   cut() → n   copyGlyph(id) → n   paste() → n (contours)   has()   size()   textSelected() */
(function (g) {
  'use strict';
  const S = () => g.FC.state, P = () => g.SlopFont.paths, t = (k, v) => g.FC.t(k, v);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  let held = [];
  /** Text selected on the page (a note, a label): Ctrl+C then copies that, as the browser would. */
  function textSelected() {
    const s = g.getSelection && g.getSelection();
    return !!(s && !s.isCollapsed && String(s).trim());
  }
  function copy() {
    const idx = g.FC.ops.selected(), all = S().view().contours;
    if (!idx.length) return 0;
    held = clone(idx.map((i) => all[i]));
    return held.length;
  }
  function cut() {
    const idx = g.FC.ops.selected();
    if (!copy()) return 0;
    S().edit(t('ui.cut'), 'glyph', (p, gl) => { gl.contours = gl.contours.filter((_, i) => !idx.includes(i)); });
    S().clearSel();
    if (g.FC.editor) g.FC.editor.paint();
    return held.length;
  }
  function copyGlyph(id) {
    const gl = S().project().glyphs.find((x) => x.id === id);
    held = gl ? clone(gl.contours) : [];
    return held.length;
  }
  function paste() {
    if (!held.length) return 0;
    const add = clone(held);
    let from = 0;
    S().edit(t('ui.paste'), 'glyph', (p, gl) => { from = gl.contours.length; gl.contours = gl.contours.concat(P().clean(add)); });
    S().clearSel();
    const cs = S().view().contours, n = cs.length;
    for (let i = from; i < n; i++) { S().sel.contours.add(i); cs[i].pts.forEach((_, j) => S().sel.points.add(i + ':' + j)); }   // as a click on each would
    if (g.FC.editor) g.FC.editor.paint();
    return n - from;
  }
  g.FC.clip = { copy, cut, copyGlyph, paste, has: () => held.length > 0, size: () => held.length, textSelected };
})(window);
