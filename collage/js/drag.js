/* Slop Collage: the pointer on the collage (mouse, finger or pen: pointer events; the board is a touch surface, so a
 * drag never scrolls the page). In a grid or a mosaic: a press selects a cell; a drag moves its photo inside it; a drag
 * that ends over another cell swaps the two (that cell is marked while the pointer is over it); a tap on an empty cell
 * adds a photo there; the wheel, or two fingers, zoom the photo. In freeform: a drag moves the photo on the page, its
 * corner handle sizes it, the wheel or two fingers size it too. A double click fits the photo again. A press while a
 * swap is waiting (the menu's Swap with…) swaps. Classic script; window.CL.drag.mount(). */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {}), C = g.SlopCollage;
  const S = () => CL.state, A = () => CL.act, V = () => CL.stage;
  const MOVE = 5;   // screen pixels before a press becomes a drag
  let drag = null, dragged = false;   // dragged: the last press moved, so its click does nothing

  function mount() {
    const layer = V().layer(), board = V().board();
    for (const [type, fn] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', cancel]]) layer.addEventListener(type, fn);
    layer.addEventListener('wheel', wheel, { passive: false });
    // a click (or Enter, js/keys.js) on an empty cell adds a photo there: a click, so the file picker opens in the gesture
    layer.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('.cl-cell'), i = b ? Number(b.dataset.i) : -1;
      if (dragged || i < 0 || S().swapFrom() >= 0) return;
      if (!S().get().cells[i].photo) A().add(i);
    });
    layer.addEventListener('dblclick', (e) => { const i = V().hitAt(e); if (i >= 0 && S().get().cells[i].photo && !C.draw.isFree(S().get())) A().fit(i); });
    // two fingers (shared/input: SlopTouch reads the hooks when they land): zoom and move the selected photo
    board.setAttribute('data-touch-surface', '');
    const hooks = { zoom: pinch, pan: twoPan };
    board.touchSurface = hooks;
    if (g.SlopTouch && g.SlopTouch.surface) g.SlopTouch.surface(board, hooks);
  }
  const free = () => C.draw.isFree(S().get());
  const kPx = (e) => { const r = V().canvas().getBoundingClientRect(); return V().size().W / Math.max(1, r.width); };   // canvas pixels per screen pixel

  function down(e) {
    if (e.button > 0 || drag) return;
    dragged = false;
    const i = V().hitAt(e);
    if (i < 0) { S().select(-1); return; }
    const from = S().swapFrom();
    if (from >= 0) { e.preventDefault(); if (from !== i) A().swap(from, i); else S().armSwap(-1); return; }
    S().select(i);
    const c = S().get().cells[i], handle = !!(e.target.closest && e.target.closest('.cl-handle'));
    const mode = free() ? (handle ? 'size' : 'move') : c.photo ? 'pan' : 'tap';
    const f = V().frames()[i], p = V().at(e);
    drag = { i, id: e.pointerId, mode, x: e.clientX, y: e.clientY, p, k: kPx(e), moved: false, before: S().snapshot(), cell: c, spot: S().get().spots[i] || null,
      r0: f ? Math.hypot(p.x - (f.x + f.w / 2), p.y - (f.y + f.h / 2)) : 1, over: -1 };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* a pointer the browser no longer tracks: the moves still come */ }
    e.preventDefault();
    const b = V().cell(i);
    if (b && document.activeElement !== b) b.focus({ preventScroll: true });
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < MOVE) return;
    drag.moved = true;
    const i = drag.i, W = V().size().W, H = V().size().H, k = drag.k;
    if (drag.mode === 'pan') {
      const j = V().hitAt(e), swapTo = j >= 0 && j !== i ? j : -1;
      drag.over = swapTo; V().target(swapTo);
      // over another cell the photo goes back where it was (a swap is coming); over its own cell it follows the pointer
      S().live((d) => { d.cells[i] = Object.assign({}, drag.cell); return swapTo >= 0 ? d : A().panned(d, i, dx * k, dy * k); });
    } else if (drag.mode === 'move' && drag.spot) {
      const s = drag.spot;
      S().live((d) => C.doc.spot(d, i, { x: s.x + (dx * k) / W, y: s.y + (dy * k) / H }));
    } else if (drag.mode === 'size' && drag.spot) {
      const f = V().frames()[i], p = V().at(e), r = Math.hypot(p.x - (f.x + f.w / 2), p.y - (f.y + f.h / 2)), s = drag.spot;
      S().live((d) => C.doc.spot(d, i, { s: s.s * (r / Math.max(1, drag.r0)) }));
    }
    e.preventDefault();
  }
  function up(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    V().target(-1);
    const t = (k) => (g.SlopI18n ? g.SlopI18n.t(k) : k);
    dragged = d.moved;
    if (!d.moved) return;
    if (d.mode === 'pan' && d.over >= 0) { S().restore(d.before); A().swap(d.i, d.over); return; }
    S().commit(t(d.mode === 'size' ? 'collage.undo.size' : 'collage.undo.move'), d.before);
  }
  function cancel(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    V().target(-1);
    if (d.moved) S().restore(d.before);   // a second finger landed (a pinch) or the browser took the pointer: no half drag
  }
  /** The wheel over a photo zooms it (a grid) or sizes the frame (freeform); a trackpad's pinch comes as Ctrl+wheel. */
  function wheel(e) {
    const i = V().hitAt(e);
    if (i < 0 || !S().get().cells[i].photo) return;
    e.preventDefault();
    const k = Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode === 1 ? 16 : 1))) * (e.ctrlKey ? 0.01 : 0.0025));
    scale(i, k, V().at(e));
  }
  function scale(i, k, p) {
    const d = S().get();
    if (free()) { A().spot(i, (s) => ({ s: s.s * k }), 'size:' + i); return; }
    A().zoom(i, d.cells[i].zoom * k, p && p.x, p && p.y);
  }
  /** Two fingers: the cell under them (else the selected one), zoomed about their middle. */
  function pinch(k, cx, cy) {
    const e = { clientX: cx, clientY: cy }, i = V().hitAt(e) >= 0 ? V().hitAt(e) : S().sel();
    if (i < 0 || !S().get().cells[i].photo) return;
    S().select(i);
    scale(i, k, V().at(e));
  }
  function twoPan(dx, dy) {
    const i = S().sel();
    if (i < 0 || !S().get().cells[i].photo) return;
    const r = V().canvas().getBoundingClientRect(), k = V().size().W / Math.max(1, r.width);
    if (free()) { const W = V().size().W, H = V().size().H; A().spot(i, (s) => ({ x: s.x + (dx * k) / W, y: s.y + (dy * k) / H }), 'move:' + i); return; }
    A().pan(i, dx * k, dy * k);
  }
  CL.drag = { mount, busy: () => !!drag };
})(window);
