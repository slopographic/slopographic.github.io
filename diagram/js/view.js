/* Slop Diagram: zoom and pan. The diagram's world sits in one SVG group moved and scaled as a whole; the grid is the
 * stage's background (dots every grid step, scaled and moved with the world), so panning redraws nothing.
 *   DG.view.mount(stage, world)       toWorld(clientX, clientY) → { x, y }   toClient(x, y) → { x, y }
 *   zoomAt(factor, clientX, clientY)  zoomBy(factor) (at the middle)   setZoom(z)   panBy(dx, dy)
 *   fit()  the whole diagram in view (never past 100 %)   reveal(rect)  pans so a rectangle (diagram units) is in view
 *   zoom() → the zoom (1 = 100 %)     on(fn) → off: after every change   ZOOM: [min, max]   Classic script. */
(function (g) {
  'use strict';
  const ZOOM = [0.15, 4];
  const v = { zoom: 1, x: 0, y: 0 }, fns = new Set();
  let stage = null, world = null, told = false, size = null;
  const clamp = (z) => Math.min(ZOOM[1], Math.max(ZOOM[0], z));
  function apply() {
    if (!world) return;
    world.setAttribute('transform', `translate(${Math.round(v.x * 100) / 100} ${Math.round(v.y * 100) / 100}) scale(${Math.round(v.zoom * 10000) / 10000})`);
    const ui = g.DG.state.ui(), step = ui.grid * v.zoom;
    stage.classList.toggle('dg-nogrid', !ui.showGrid || step < 6);
    stage.style.setProperty('--dg-grid', step + 'px');
    stage.style.backgroundPosition = `${v.x}px ${v.y}px`;
    if (told) return;
    told = true;
    queueMicrotask(() => { told = false; fns.forEach((f) => f(v)); });
  }
  function rect() { return stage.getBoundingClientRect(); }
  function toWorld(cx, cy) { const r = rect(); return { x: (cx - r.left - v.x) / v.zoom, y: (cy - r.top - v.y) / v.zoom }; }
  function toClient(x, y) { const r = rect(); return { x: r.left + v.x + x * v.zoom, y: r.top + v.y + y * v.zoom }; }
  function zoomAt(factor, cx, cy) {
    const p = toWorld(cx, cy), r = rect(), z = clamp(v.zoom * factor);
    v.zoom = z; v.x = cx - r.left - p.x * z; v.y = cy - r.top - p.y * z;
    apply();
  }
  function zoomBy(factor) { const r = rect(); zoomAt(factor, r.left + r.width / 2, r.top + r.height / 2); }
  function setZoom(z) { zoomBy(clamp(z) / v.zoom); }
  function panBy(dx, dy) { v.x += dx; v.y += dy; apply(); }
  /** The whole diagram in view, at most 100 % (an empty one: the origin at the top left). */
  function fit() {
    const b = g.SlopDiagram.model.bounds(g.DG.state.doc().nodes), r = rect();
    size = { w: r.width, h: r.height };   // fitted to this size: a resize that is already measured moves nothing
    if (!b || !r.width || !r.height) { v.zoom = 1; v.x = 24; v.y = 24; apply(); return; }
    const pad = 48, z = clamp(Math.min(1, (r.width - 2 * pad) / Math.max(1, b.w), (r.height - 2 * pad) / Math.max(1, b.h)));
    v.zoom = z; v.x = (r.width - b.w * z) / 2 - b.x * z; v.y = (r.height - b.h * z) / 2 - b.y * z;
    apply();
  }
  /** Pans the least that brings a rectangle into view (with a margin). */
  function reveal(b) {
    const r = rect(), m = 40, x0 = v.x + b.x * v.zoom, y0 = v.y + b.y * v.zoom, x1 = x0 + b.w * v.zoom, y1 = y0 + b.h * v.zoom;
    let dx = 0, dy = 0;
    if (x1 > r.width - m) dx = r.width - m - x1;
    if (x0 + dx < m) dx = m - x0;
    if (y1 > r.height - m) dy = r.height - m - y1;
    if (y0 + dy < m) dy = m - y0;
    if (dx || dy) panBy(dx, dy);
  }
  /** The middle of what is in view, in diagram units. */
  function middle() { const r = rect(); return toWorld(r.left + r.width / 2, r.top + r.height / 2); }
  /** The stage resized (the panel, Split, the window): the point in its middle stays in its middle. */
  function resized() {
    const r = rect();
    if (size && size.w && size.h && r.width && r.height) { v.x += (r.width - size.w) / 2; v.y += (r.height - size.h) / 2; apply(); }
    size = { w: r.width, h: r.height };
  }
  function mount(stageEl, worldEl) {
    stage = stageEl; world = worldEl; apply();
    if (typeof g.ResizeObserver === 'function') new g.ResizeObserver(resized).observe(stage);
  }
  g.DG.view = { mount, apply, toWorld, toClient, zoomAt, zoomBy, setZoom, panBy, fit, reveal, middle, zoom: () => v.zoom, pan: () => ({ x: v.x, y: v.y }),
    on: (f) => { fns.add(f); return () => fns.delete(f); }, ZOOM };
})(window);
