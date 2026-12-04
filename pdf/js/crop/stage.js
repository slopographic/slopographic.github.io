/* Slop PDF — the Crop tool's screen: the page on screen drawn whole (as it shows, turned by its rotation, with its
   annotations) over the page view, and the crop box on it. Drag on the page for a new box, drag the box to move it,
   drag a corner or an edge handle to resize it; the outside is dimmed. The box is kept in view points of the uncropped
   page (what the person sees); crop/crop.js turns it into the unrotated box (core/crop-math.js) when it is applied.
   Pointer events with capture on a touch surface, 44 px handle hit areas under a coarse pointer. Loaded on demand
   (<template id="pdf-crop">); crop/panel.js builds the panel and its keys. Classic script. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, A = SP.app, Ed = SP.editor, V = SP.view, K = SP.crop, M = window.SlopPdfCrop, h = U.h, t = U.t;
  var HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  var st = null;   // { pid, sig, el, sheet, layer, canvas, svg, inner, box, R, W, H, vs, s, rect }
  var listeners = [];

  var G = K.stage = {};
  G.onChange = function (fn) { listeners = [fn]; };   // the panel on screen (it is built again on each show)
  function changed() { listeners.forEach(function (fn) { try { fn(); } catch (e) { console.warn(e); } }); }
  G.isOpen = function () { return !!st; };
  G.page = function () { return st ? E.pageById(st.pid) : null; };
  /** The box (view points of the uncropped page) and the page's uncropped view size. */
  G.rect = function () { return st ? Object.assign({}, st.rect) : null; };
  G.size = function () { return st ? { w: st.vs.w, h: st.vs.h } : null; };
  G.setRect = function (r) { if (!st) return; st.rect = M.clamp(r, st.vs.w, st.vs.h); draw(); changed(); };

  function sigOf(p) { return p.id + '|' + E.rotation(p) + '|' + E.cropKey(p) + '|' + JSON.stringify(p.annots || []); }
  /** Opens the screen for the page on screen, or brings it up to date (another page, an undo). */
  G.open = function () {
    var p = Ed.page(); if (!p) { G.close(); return; }
    if (st && st.sig === sigOf(p)) { layout(); return; }
    var keep = st && st.pid === p.id && st.R === E.rotation(p) && st.cropKey === E.cropKey(p) ? st.rect : null;
    G.close(true);
    var bg = E.baseGeom(p), R = E.rotation(p);
    st = { pid: p.id, sig: sigOf(p), cropKey: E.cropKey(p), R: R, W: bg.W, H: bg.H, vs: M.viewSize(R, bg.W, bg.H), s: 1 };
    st.rect = keep || K.viewRect(p);
    st.el = h('div', { class: 'crop-stage', 'data-touch-surface': '', role: 'application', tabindex: '-1', 'aria-label': t('pdf.crop.stage_aria') });
    st.canvas = h('canvas', { class: 'crop-raster' });
    st.svg = U.s('svg', { class: 'crop-annots', preserveAspectRatio: 'none', 'aria-hidden': 'true', viewBox: '0 0 ' + bg.W + ' ' + bg.H });
    st.inner = U.s('svg', { preserveAspectRatio: 'none', overflow: 'visible' });
    st.svg.appendChild(st.inner);
    st.layer = h('div', { class: 'crop-layer' }, st.canvas, st.svg);
    st.box = h('div', { class: 'crop-box' }, h('span', { class: 'crop-dim' }), HANDLES.map(function (k) { return h('span', { class: 'crop-h slop-hit h-' + k, 'data-h': k }); }));
    st.sheet = h('div', { class: 'crop-sheet' }, st.layer, st.box);
    st.el.appendChild(st.sheet);
    // Crop and Cancel on the page too (on a phone the panel is a closed sheet)
    st.el.appendChild(h('div', { class: 'crop-bar' },
      h('button', { type: 'button', class: 'btn crop-bar-cancel', onclick: function () { K.cancel(); } }, t('menu.cancel')),
      h('button', { type: 'button', class: 'btn primary crop-bar-apply', onclick: function () { K.apply(); } }, t('pdf.crop.apply'))));
    (A._.els.stage || document.body).appendChild(st.el);
    st.el.addEventListener('pointerdown', down);
    st.ro = new ResizeObserver(function () { layout(); });
    st.ro.observe(st.el);
    paintAnnots(p);
    layout();
    raster(p, st);
    // the focus leaves the button that opened Crop, so Enter crops (ui/commands.js) instead of pressing that button again
    var a = document.activeElement;
    if (!a || !a.closest || !a.closest('#props, .sf-sheet, input, select, textarea')) try { st.el.focus({ preventScroll: true }); } catch (e) { /* not focusable yet */ }
    changed();
  };
  G.close = function (quiet) {
    if (!st) return;
    if (st.ro) st.ro.disconnect();
    st.el.remove(); st = null;
    if (!quiet) changed();
  };

  /** The page's annotations, where they sit on the uncropped page (the crop's corner is their origin). */
  function paintAnnots(p) {
    var c = p.crop || { x: 0, y: 0 }, g = E.geom(p);
    ['x', 'y'].forEach(function (k) { st.inner.setAttribute(k, String(c[k])); });
    st.inner.setAttribute('width', String(g.W)); st.inner.setAttribute('height', String(g.H));
    var i = E.indexOf(p.id);
    V.paintAnnots(st.inner, p, i, E.state.pages.length);
  }
  /** The whole page (no crop), unrotated, at the scale shown; a blank page stays white. */
  function raster(p, mine) {
    var f = E.fileOfPage(p); if (p.blank || !f) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1), k = Math.min(mine.s * dpr, Math.sqrt(12e6 / (mine.W * mine.H)));
    E.renderToCanvas(f, p.i, k).then(function (c) {
      if (st !== mine) return;
      mine.canvas.width = c.width; mine.canvas.height = c.height;
      mine.canvas.getContext('2d').drawImage(c, 0, 0);
      c.width = c.height = 0;
      mine.el.classList.add('loaded');
    }).catch(function (e) { console.warn('Slop PDF: crop raster failed', e); });
  }
  function layout() {
    if (!st) return;
    var pad = 24, bar = 64, cw = Math.max(60, st.el.clientWidth - 2 * pad), ch = Math.max(60, st.el.clientHeight - 2 * pad - bar);   // room for the Crop bar
    st.s = Math.min(cw / st.vs.w, ch / st.vs.h);
    var s = st.s;
    st.sheet.style.width = (st.vs.w * s) + 'px'; st.sheet.style.height = (st.vs.h * s) + 'px';
    st.layer.style.width = (st.W * s) + 'px'; st.layer.style.height = (st.H * s) + 'px';
    st.layer.style.transform = V.layerTransform(st.R, st.W, st.H, s);
    draw();
  }
  function draw() {
    if (!st) return;
    var r = st.rect, s = st.s, b = st.box.style;
    b.left = (r.x * s) + 'px'; b.top = (r.y * s) + 'px'; b.width = (r.w * s) + 'px'; b.height = (r.h * s) + 'px';
  }

  /* ------------------------------------------------------------ dragging */
  function pt(e) { var b = st.sheet.getBoundingClientRect(); return { x: U.clamp((e.clientX - b.left) / st.s, 0, st.vs.w), y: U.clamp((e.clientY - b.top) / st.s, 0, st.vs.h) }; }
  /** The box after dragging handle k (or 'move' / 'new') from r0 by the pointer now at q (start point q0). */
  G.dragRect = function (k, r0, q0, q, vs) {
    var x0 = r0.x, y0 = r0.y, x1 = r0.x + r0.w, y1 = r0.y + r0.h, dx = q.x - q0.x, dy = q.y - q0.y;
    if (k === 'new') return M.clamp({ x: Math.min(q0.x, q.x), y: Math.min(q0.y, q.y), w: Math.abs(q.x - q0.x), h: Math.abs(q.y - q0.y) }, vs.w, vs.h);
    if (k === 'move') {
      var mx = U.clamp(x0 + dx, 0, vs.w - r0.w), my = U.clamp(y0 + dy, 0, vs.h - r0.h);
      return { x: mx, y: my, w: r0.w, h: r0.h };
    }
    if (k.indexOf('w') >= 0) x0 = Math.min(x0 + dx, x1 - M.MIN);
    if (k.indexOf('e') >= 0) x1 = Math.max(x1 + dx, x0 + M.MIN);
    if (k.indexOf('n') >= 0) y0 = Math.min(y0 + dy, y1 - M.MIN);
    if (k.indexOf('s') >= 0) y1 = Math.max(y1 + dy, y0 + M.MIN);
    return M.clamp({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, vs.w, vs.h);
  };
  function down(e) {
    if (!st || (e.pointerType === 'mouse' && e.button !== 0)) return;
    var hd = e.target.closest && e.target.closest('.crop-h'), inBox = e.target.closest && e.target.closest('.crop-box');
    if (!hd && !(e.target.closest('.crop-sheet') || e.target === st.el)) return;   // a press beside the page starts a box at its edge
    e.preventDefault();
    try { st.el.focus({ preventScroll: true }); } catch (er) { /* the press still drags */ }
    // in the box it moves; the whole page (no crop yet) cannot move, so a drag there draws a new box
    var k = hd ? hd.dataset.h : inBox && !M.isFull(st.rect, st.vs.w, st.vs.h) ? 'move' : 'new', r0 = Object.assign({}, st.rect), q0 = pt(e), mine = st, moved = false;
    try { st.el.setPointerCapture(e.pointerId); } catch (er) { /* a synthetic event has no pointer to capture */ }
    st.el.classList.add('dragging');
    function move(ev) {
      if (st !== mine) return;
      var q = pt(ev);
      if (k === 'new' && !moved && Math.hypot(q.x - q0.x, q.y - q0.y) * st.s < 4) return;   // a tap is not a box
      moved = true;
      st.rect = G.dragRect(k, r0, q0, q, st.vs); draw(); changed();
    }
    function up() {
      mine.el.removeEventListener('pointermove', move); mine.el.removeEventListener('pointerup', up); mine.el.removeEventListener('pointercancel', up);
      mine.el.classList.remove('dragging');
    }
    st.el.addEventListener('pointermove', move); st.el.addEventListener('pointerup', up); st.el.addEventListener('pointercancel', up);
  }
})();
