/* Slop Diagram: the keyboard on the canvas (the stage has the focus; Ctrl+K lists the rest, js/commands.js):
 *   arrows          move the selection a grid step (Shift: five; one unit without the grid); with nothing selected, select
 *                   the box nearest the middle      Ctrl or ⌘ + arrow  select the nearest box that way
 *   Alt + arrow     a new box that way, linked from the selected one (then type its text)
 *   Enter or F2     edit the selected box's or link's text; typing a letter starts it with that letter
 *   Delete          remove the selection         Escape  clear it         Space + drag  pan
 *   + and -         zoom in and out (nothing selected), Shift+1 the whole diagram, Shift+0 100 %
 * Every change says what happened in the stage's status line (read out by screen readers). DG.keys.mount(stage) Classic script. */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, M = D.model, G = D.geom, S = () => g.DG.state, V = () => g.DG.view, O = () => g.DG.ops;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const DIRS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  let stage = null, status = null;

  function say(text) { if (status) { status.textContent = ''; setTimeout(() => { status.textContent = text; }, 30); } }
  const shapeName = (s) => t('diagram.shape.' + s);
  /** The selection in words: "Start, a box. 2 links." */
  function describe() {
    const doc = S().doc(), ns = S().nodes(), es = S().edges();
    if (ns.length === 1 && !es.length) {
      const n = ns[0], links = M.edgesOf(doc, n.id).length;
      return t('diagram.a11y.node', { text: n.text || t('diagram.a11y.no_text'), shape: shapeName(n.shape), n: links });
    }
    if (es.length === 1 && !ns.length) {
      const e = es[0], a = M.nodeById(doc, e.from), b = M.nodeById(doc, e.to);
      return t('diagram.a11y.edge', { from: (a && a.text) || t('diagram.a11y.no_text'), to: (b && b.text) || t('diagram.a11y.no_text'), text: e.text || '' });
    }
    if (ns.length + es.length) return t('diagram.a11y.many', { n: ns.length + es.length });
    return t('diagram.a11y.none');
  }
  function arrow(e, dir) {
    const doc = S().doc(), ns = S().nodes();
    if (!ns.length) {
      if (!doc.nodes.length) return;
      const mid = V().middle();
      const first = [...doc.nodes].sort((a, b) => Math.hypot(G.center(a).x - mid.x, G.center(a).y - mid.y) - Math.hypot(G.center(b).x - mid.x, G.center(b).y - mid.y))[0];
      S().select(first.id); V().reveal(first);
      return;
    }
    if (e.altKey) { O().addNext(dir); return; }
    if (e.ctrlKey || e.metaKey) {
      const to = G.nearest(doc.nodes, ns[ns.length - 1], dir);
      if (to) { S().select(to.id); V().reveal(to); }
      return;
    }
    const ui = S().ui(), step = (ui.snap ? ui.grid : 1) * (e.shiftKey ? (ui.snap ? 5 : 10) : 1);
    const v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    O().nudge(v[0] * step, v[1] * step);
  }
  function key(e) {
    if (e.target !== stage || e.isComposing) return;
    const one = S().selected().length === 1 ? S().selected()[0] : null;
    if (DIRS[e.key]) { e.preventDefault(); arrow(e, DIRS[e.key]); return; }
    if (e.ctrlKey || e.metaKey) return;   // Ctrl+… keys are SlopCmd's (js/commands.js)
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); const n = O().remove(); if (n) say(t('diagram.a11y.removed', { n })); return; }
    if (e.key === 'Escape') { if (S().selected().length) { e.preventDefault(); S().clearSel(); } return; }
    if ((e.key === 'Enter' || e.key === 'F2') && one) { e.preventDefault(); g.DG.edit.open(one); return; }
    if (e.key === ' ' && !e.repeat) { e.preventDefault(); g.DG.pointer.space(true); return; }
    if (e.shiftKey && (e.code === 'Digit1' || e.key === '!')) { e.preventDefault(); V().fit(); return; }
    if (e.shiftKey && e.code === 'Digit0') { e.preventDefault(); V().setZoom(1); return; }
    if (!S().selected().length && (e.key === '+' || e.key === '=')) { e.preventDefault(); V().zoomBy(1.25); return; }
    if (!S().selected().length && (e.key === '-' || e.key === '_')) { e.preventDefault(); V().zoomBy(0.8); return; }
    if (one && e.key.length === 1 && !e.altKey && e.key !== ' ') { e.preventDefault(); g.DG.edit.open(one, e.key); }
  }
  function mount(el, statusEl) {
    stage = el; status = statusEl;
    stage.addEventListener('keydown', key);
    stage.addEventListener('keyup', (e) => { if (e.key === ' ') g.DG.pointer.space(false); });
    stage.addEventListener('blur', () => g.DG.pointer.space(false));
    S().on('sel', () => { if (document.activeElement === stage) say(describe()); });
  }
  g.DG.keys = { mount, describe, say };
})(window);
