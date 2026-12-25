/* Slop Trace: zoom and pan, the same for the original and the result, so one spot shows in both side by side. The
 * stage is a touch surface (data-touch-surface): drag with a finger, the mouse or a pen to pan, pinch or Ctrl + the
 * wheel (a trackpad's pinch) to zoom where the pointer is, the wheel alone to pan, a double click to fit. With the stage
 * focused: + and − zoom, 0 fits, 1 shows the picture's pixels one to one, the arrows pan (Shift: further).
 * Each pane holds an element of the picture's size; zoom.apply() sets its transform. Classic script;
 * window.SlopTraceApp.zoom: wire(stage, panes, onChange), apply(), fit(), by(f, at?), actual(), level(), size(w, h). */
(function (g) {
  'use strict';
  const A = g.SlopTraceApp;
  const MIN = 0.05, MAX = 64;
  let stage = null, panes = [], change = null, W = 1, H = 1;
  let k = 1, fitted = true, x = 0, y = 0;   // k: the scale of the picture (1 = its pixels); x, y: the pan, in screen px

  /** The scale that fits the picture in a pane, with a margin (never above 4: a tiny icon is not blown up). */
  function fitScale() {
    const p = panes.find((e) => e.clientWidth > 0) || panes[0];
    if (!p) return 1;
    const pw = Math.max(1, p.clientWidth - 24), ph = Math.max(1, p.clientHeight - 24);
    return Math.max(MIN, Math.min(4, pw / W, ph / H));
  }
  function apply() {
    if (fitted) { k = fitScale(); x = 0; y = 0; }
    for (const p of panes) {
      const el = p.firstElementChild;
      if (!el) continue;
      el.style.width = W + 'px'; el.style.height = H + 'px';
      el.style.transform = `translate(${(p.clientWidth - W * k) / 2 + x}px, ${(p.clientHeight - H * k) / 2 + y}px) scale(${k})`;
    }
    if (change) change(k, fitted);
  }
  const level = () => k;
  function fit() { fitted = true; apply(); }
  /** Zooms by f around at ({ x, y } in a pane's own pixels; the pane's centre without one). */
  function by(f, at, pane) {
    const p = pane || panes.find((e) => e.clientWidth > 0) || panes[0];
    if (!p) return;
    const nk = Math.max(MIN, Math.min(MAX, k * f));
    if (nk === k) return;
    const cx = at ? at.x : p.clientWidth / 2, cy = at ? at.y : p.clientHeight / 2;
    // the picture point under (cx, cy) stays there: the picture's top-left is at (pw − W k) / 2 + x
    const ox = (p.clientWidth - W * k) / 2 + x, oy = (p.clientHeight - H * k) / 2 + y;
    const u = (cx - ox) / k, v = (cy - oy) / k;
    k = nk; fitted = false;
    x = cx - u * k - (p.clientWidth - W * k) / 2; y = cy - v * k - (p.clientHeight - H * k) / 2;
    apply();
  }
  function actual() { by(1 / k); }
  function pan(dx, dy) { fitted = false; x += dx; y += dy; apply(); }
  function size(w, h) { W = Math.max(1, w); H = Math.max(1, h); fit(); }

  function wire(st, ps, onChange) {
    stage = st; panes = ps; change = onChange;
    const pts = new Map();
    let last = null;
    const local = (e, p) => { const r = p.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const paneOf = (e) => panes.find((p) => p.contains(e.target)) || panes[0];
    st.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { st.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic event */ }
      last = null;
    });
    st.addEventListener('pointermove', (e) => {
      const p0 = pts.get(e.pointerId);
      if (!p0) return;
      if (pts.size === 1) { pan(e.clientX - p0.x, e.clientY - p0.y); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); return; }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), pane = paneOf(e), r = pane.getBoundingClientRect();
      if (last) by(d / last.d, { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }, pane);
      last = { d: d || 1 };
    });
    const up = (e) => { pts.delete(e.pointerId); last = null; };
    st.addEventListener('pointerup', up);
    st.addEventListener('pointercancel', up);
    st.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { const pane = paneOf(e); by(Math.exp(-e.deltaY * 0.01), local(e, pane), pane); }
      else pan(-e.deltaX, -e.deltaY);
    }, { passive: false });
    st.addEventListener('dblclick', () => fit());
    st.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const step = e.shiftKey ? 120 : 40, keys = {
        '+': () => by(1.25), '=': () => by(1.25), '-': () => by(0.8), '_': () => by(0.8), 0: fit, 1: actual,
        ArrowLeft: () => pan(step, 0), ArrowRight: () => pan(-step, 0), ArrowUp: () => pan(0, step), ArrowDown: () => pan(0, -step),
      };
      if (!keys[e.key]) return;
      e.preventDefault();
      keys[e.key]();
    });
    if (g.ResizeObserver) new g.ResizeObserver(() => apply()).observe(st);
  }
  A.zoom = { wire, apply, fit, by, actual, level, size, isFit: () => fitted };
})(window);
