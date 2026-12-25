/* Slop Audio: the wave you work on, and the whole file above it. Classic script, after wave-draw.js and state.js:
 * SlopAudio.wave. Pointer events for mouse, pen and finger (both canvases are touch surfaces: data-touch-surface and
 * touch-action: none, so a drag selects instead of scrolling the page):
 *   drag on the wave        selects; drag an edge of the selection to move it; Shift+click stretches it to the click
 *   click                   puts the playhead there (playing goes on from there); a double-click selects that file
 *   two fingers             pinch to zoom, move to scroll; Ctrl+wheel or a trackpad pinch zooms, the wheel scrolls
 *   the overview            click or drag to show that part
 *   keys (the wave focused) ←/→ move the playhead (Alt: finer), Shift with them selects; Home/End; PageUp/PageDown
 *                           scroll; Escape clears the selection. Zoom keys and the rest are commands (commands.js)
 *   init({ main, over, onSeek })  view: { start, fpp, width }   fit(), zoom(k, at), zoomTo(a, b), show(x), redraw() */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {}), S = A.state, Dr = A.draw;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const view = { start: 0, fpp: 1, width: 1 };
  let main = null, over = null, onSeek = () => {}, frame = 0, drag = null, pinch = null, kbAnchor = null;
  const pointers = new Map();

  const len = () => (S.doc ? S.doc.len : 0);
  const minFpp = () => 1 / 24;   // at most 24 px a sample
  const maxFpp = () => Math.max(minFpp(), len() / Math.max(1, view.width));
  function clampView() {
    view.width = Math.max(1, main ? main.clientWidth : 1);
    view.fpp = Math.max(minFpp(), Math.min(maxFpp(), view.fpp));
    view.start = Math.max(0, Math.min(len() - view.fpp * view.width, view.start));
    if (!(view.start > 0)) view.start = 0;
  }
  function fit() { view.width = Math.max(1, main ? main.clientWidth : 1); view.fpp = maxFpp(); view.start = 0; redraw(); }
  /** k times closer (k < 1: further), the frame `at` staying under the same pixel. */
  function zoom(k, at) {
    if (!S.doc) return;
    const x = at == null ? view.width / 2 : (at - view.start) / view.fpp, f = at == null ? view.start + x * view.fpp : at;
    view.fpp = Math.max(minFpp(), Math.min(maxFpp(), view.fpp / k));
    view.start = f - x * view.fpp;
    clampView(); redraw();
  }
  function zoomTo(a, b) {
    if (!S.doc || b <= a) return;
    view.width = Math.max(1, main.clientWidth);
    view.fpp = Math.max(minFpp(), Math.min(maxFpp(), ((b - a) * 1.1) / view.width));
    view.start = a - ((b - a) * 0.05);
    clampView(); redraw();
  }
  /** Scrolls so frame x is on screen (with a margin), as the playhead moves past the edge. */
  function show(x, edge = 0.05) {
    const w = view.fpp * view.width;
    if (x < view.start || x > view.start + w * (1 - edge)) { view.start = x - w * edge; clampView(); }
  }
  const frameAt = (clientX) => { const r = main.getBoundingClientRect(); return Math.max(0, Math.min(len(), Math.round(view.start + (clientX - r.left) * view.fpp))); };
  const xOf = (f) => (f - view.start) / view.fpp;

  function paint() {
    frame = 0;
    if (!main) return;
    clampView();
    const play = A.player.playing() ? A.player.position() : null;
    if (play != null && !drag && !pinch && !A.player.previewing()) show(play, 0.1);
    const st = { doc: S.doc, start: view.start, fpp: view.fpp, width: view.width, sel: S.sel, cursor: S.cursor, play, parts: S.doc ? A.doc.parts(S.doc) : [] };
    Dr.main(main, st);
    Dr.overview(over, st);
    label();
    if (A.player.playing()) frame = g.requestAnimationFrame(paint);
  }
  function redraw() { if (!frame) frame = g.requestAnimationFrame(paint); }
  /** What a screen reader hears on the wave: the playhead, and the selection when there is one. */
  function label() {
    const T = A.time, at = T.clock(S.secs(S.cursor), 2), dur = S.duration();
    main.setAttribute('aria-valuemax', String(Math.round(dur * 100) / 100));
    main.setAttribute('aria-valuenow', String(Math.round(S.secs(S.cursor) * 100) / 100));
    main.setAttribute('aria-valuetext', S.sel ? t('audio.wave.value_sel', { at, a: T.clock(S.secs(S.sel.a), 2), b: T.clock(S.secs(S.sel.b), 2) }) : t('audio.wave.value', { at }));
  }

  function down(e) {
    if (!S.doc || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pointers.set(e.pointerId, e.clientX);
    try { main.setPointerCapture(e.pointerId); } catch (err) { /* a pointer the browser does not track (a script's event) */ }
    if (pointers.size === 2) {   // a second finger: pinch instead of selecting
      drag = null;
      const xs = [...pointers.values()], c = (xs[0] + xs[1]) / 2;
      pinch = { d0: Math.max(10, Math.abs(xs[0] - xs[1])), fpp0: view.fpp, at: frameAt(c), c0: c };
      return;
    }
    const f = frameAt(e.clientX), x = e.clientX - main.getBoundingClientRect().left, tol = e.pointerType === 'touch' ? 16 : 7;
    let mode = 'new', anchor = f;
    if (S.sel && Math.abs(x - xOf(S.sel.a)) <= tol) { mode = 'edge'; anchor = S.sel.b; }
    else if (S.sel && Math.abs(x - xOf(S.sel.b)) <= tol) { mode = 'edge'; anchor = S.sel.a; }
    else if (e.shiftKey) { mode = 'edge'; anchor = S.sel ? (Math.abs(f - S.sel.a) < Math.abs(f - S.sel.b) ? S.sel.b : S.sel.a) : S.cursor; S.setSel(anchor, f); }
    drag = { mode, anchor, x0: e.clientX, moved: mode === 'edge', id: e.pointerId };
    main.focus({ preventScroll: true });
  }
  function move(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, e.clientX);
    if (pinch && pointers.size >= 2) {
      const xs = [...pointers.values()], d = Math.max(10, Math.abs(xs[0] - xs[1])), c = (xs[0] + xs[1]) / 2;
      view.fpp = Math.max(minFpp(), Math.min(maxFpp(), (pinch.fpp0 * pinch.d0) / d));
      view.start = pinch.at - (c - main.getBoundingClientRect().left) * view.fpp;
      clampView(); redraw();
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x0) < 4) return;
    drag.moved = true;
    const r = main.getBoundingClientRect();
    if (e.clientX < r.left) { view.start -= (r.left - e.clientX) * view.fpp * 0.5; clampView(); }   // dragged past an edge: scroll
    else if (e.clientX > r.right) { view.start += (e.clientX - r.right) * view.fpp * 0.5; clampView(); }
    S.setSel(drag.anchor, frameAt(e.clientX));
    redraw();
  }
  function up(e) {
    pointers.delete(e.pointerId);
    if (pinch) { if (pointers.size < 2) pinch = null; return; }
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag;
    drag = null;
    if (!d.moved && d.mode === 'new') { S.setSel(null); S.setCursor(frameAt(e.clientX)); onSeek(S.cursor); }
    else if (S.sel) S.setCursor(S.sel.a);
    redraw();
  }
  function dbl(e) {
    if (!S.doc) return;
    const f = frameAt(e.clientX), p = A.doc.parts(S.doc).find((x) => f >= x.a && f < x.b);
    if (p) S.setSel(p.a, p.b);
  }
  function wheel(e) {
    if (!S.doc) return;
    const zoomed = view.fpp < maxFpp() - 1e-9;
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.01), frameAt(e.clientX)); return; }
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey || zoomed ? e.deltaY : 0;
    if (!dx || !zoomed) return;
    e.preventDefault();
    view.start += dx * view.fpp * (e.deltaMode === 1 ? 16 : 1);
    clampView(); redraw();
  }
  function key(e) {
    if (!S.doc || e.ctrlKey || e.metaKey) return;
    const k = e.key, page = view.fpp * view.width;
    let to = null;
    if (k === 'ArrowLeft' || k === 'ArrowRight') { const stepF = Math.max(1, Math.round(view.fpp * (e.altKey ? 1 : 10))); to = (kbAnchor != null && e.shiftKey && S.sel ? (S.sel.a === kbAnchor ? S.sel.b : S.sel.a) : S.cursor) + (k === 'ArrowLeft' ? -stepF : stepF); }
    else if (k === 'Home') to = 0;
    else if (k === 'End') to = len();
    else if (k === 'PageUp' || k === 'PageDown') { e.preventDefault(); view.start += (k === 'PageUp' ? -0.9 : 0.9) * page; clampView(); redraw(); return; }
    else if (k === 'Escape' && S.sel) { e.preventDefault(); e.stopPropagation(); S.setSel(null); return; }
    if (to == null) return;
    e.preventDefault();
    to = Math.max(0, Math.min(len(), to));
    if (e.shiftKey) {
      if (kbAnchor == null || !S.sel) kbAnchor = S.sel ? S.sel.a : S.cursor;
      S.setSel(kbAnchor, to);
    } else { kbAnchor = null; S.setSel(null); S.setCursor(to); onSeek(to); }
    show(to); redraw();
  }
  function overDown(e) {
    if (!S.doc) return;
    try { over.setPointerCapture(e.pointerId); } catch (err) { /* a pointer the browser does not track */ }
    const go = (ev) => { const r = over.getBoundingClientRect(), f = ((ev.clientX - r.left) / r.width) * len(); view.start = f - (view.fpp * view.width) / 2; clampView(); redraw(); };
    go(e);
    const mv = (ev) => go(ev), end = () => { over.removeEventListener('pointermove', mv); over.removeEventListener('pointerup', end); over.removeEventListener('pointercancel', end); };
    over.addEventListener('pointermove', mv); over.addEventListener('pointerup', end); over.addEventListener('pointercancel', end);
  }

  function init(o) {
    main = o.main; over = o.over; onSeek = o.onSeek || onSeek;
    main.addEventListener('pointerdown', down);
    main.addEventListener('pointermove', move);
    main.addEventListener('pointerup', up);
    main.addEventListener('pointercancel', up);
    main.addEventListener('dblclick', dbl);
    main.addEventListener('wheel', wheel, { passive: false });
    main.addEventListener('keydown', key);
    over.addEventListener('pointerdown', overDown);
    if (g.ResizeObserver) new g.ResizeObserver(() => { const was = view.fpp >= maxFpp() - 1e-9; view.width = Math.max(1, main.clientWidth); if (was) view.fpp = maxFpp(); redraw(); }).observe(main);
    g.addEventListener('slop-theme', redraw);
    S.on((what) => { if (what === 'doc') clampView(); redraw(); });
  }
  A.wave = { init, view, fit, zoom, zoomTo, show, redraw, frameAt, maxFpp };
})(typeof window !== 'undefined' ? window : globalThis);
