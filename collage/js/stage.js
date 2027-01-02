/* Slop Collage: the preview. The collage drawn on a canvas the size of the board (core/draw.js, the same drawing as the
 * file, from the photos' small copies), fitted into the stage at the page's shape, and over it one focusable cell per
 * frame (a button for the keyboard, a screen reader and the pointer: js/drag.js, js/keys.js). Repainted once per frame
 * whatever changed. Classic script; window.CL.stage:
 *   mount() layout() paint() frames() → frames in canvas pixels  size() → { W, H }  at(e) → canvas point
 *   hitAt(e) → cell index | -1   cell(i) → its element   target(j) the cell a drag would swap with (-1: none)   focus(i) */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {}), C = g.SlopCollage;
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const MAXPX = 2200;   // the preview canvas's longer side at most (a sharp preview without a 4K canvas per frame)
  let stage = null, board = null, cv = null, layer = null, list = [], W = 1, H = 1, queued = 0, over = -1;
  const S = () => CL.state, P = () => CL.photos;

  function mount() {
    stage = $('cl-stage'); board = $('cl-board'); cv = $('cl-canvas'); layer = $('cl-cells');
    if (g.ResizeObserver) new g.ResizeObserver(() => layout()).observe(stage);
    else g.addEventListener('resize', layout);
    S().on((kind) => { if (kind === 'sel') marks(); else if (kind !== 'prefs') { layout(); } });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint);
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => overlays());
    layout();
  }
  /** The board at the page's shape, as large as the stage allows; the canvas at the screen's pixel density. */
  function layout() {
    if (!stage) return;
    const a = S().aspect(), cs = getComputedStyle(stage);
    stage.style.setProperty('--cl-aspect', String(a));
    const aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (!(aw > 0 && ah > 0)) return;
    const w = Math.max(40, Math.floor(Math.min(aw, ah * a))), h = Math.max(40, Math.floor(w / a));
    board.style.width = w + 'px'; board.style.height = h + 'px';
    const dpr = Math.min(3, g.devicePixelRatio || 1), k = Math.min(1, MAXPX / (Math.max(w, h) * dpr));
    const nw = Math.max(1, Math.round(w * dpr * k)), nh = Math.max(1, Math.round(h * dpr * k));
    if (cv.width !== nw || cv.height !== nh) { cv.width = nw; cv.height = nh; }
    W = nw; H = nh;
    // the cells follow at once (a click or a key right after a change finds them where they are); the canvas next frame
    list = C.draw.frames(S().get(), W, H, (id) => P().size(id));
    overlays();
    paint();
  }
  function paint() {
    if (queued || !cv) return;
    queued = g.requestAnimationFrame(() => { queued = 0; draw(); });
  }
  function draw() {
    const doc = S().get(), x = cv.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, W, H);
    list = C.draw.paint(x, doc, W, H, { image: (id) => P().small(id), sizeOf: (id) => P().size(id), preview: true });
  }
  /** The name of cell i for a screen reader: which cell, and its photo or that it is empty. */
  function label(i) {
    const doc = S().get(), c = doc.cells[i], p = c && c.photo ? P().get(c.photo) : null, n = doc.cells.length;
    return p ? t('collage.cell.photo', { i: i + 1, n, name: p.name }) : t('collage.cell.empty', { i: i + 1, n });
  }
  function overlays() {
    if (!layer) return;
    const doc = S().get(), free = C.draw.isFree(doc);
    while (layer.children.length > list.length) layer.lastChild.remove();
    while (layer.children.length < list.length) {
      const b = document.createElement('div');
      b.className = 'cl-cell'; b.tabIndex = 0; b.setAttribute('role', 'button'); b.setAttribute('aria-describedby', 'cl-cell-keys');
      b.dataset.i = String(layer.children.length);
      const h = document.createElement('span');
      h.className = 'cl-handle'; h.setAttribute('aria-hidden', 'true');
      b.append(h);
      layer.append(b);
    }
    list.forEach((f, i) => {
      const b = layer.children[i], c = doc.cells[i];
      b.style.left = (f.x / W) * 100 + '%'; b.style.top = (f.y / H) * 100 + '%';
      b.style.width = (f.w / W) * 100 + '%'; b.style.height = (f.h / H) * 100 + '%';
      b.style.transform = f.rot ? `rotate(${f.rot}deg)` : '';
      b.style.zIndex = String(i + 1);
      b.classList.toggle('is-empty', !c.photo);
      b.classList.toggle('is-free', free);
      b.setAttribute('aria-label', label(i));
    });
    marks();
  }
  /** The selected cell, the one a swap starts from, and the drag's target. */
  function marks() {
    if (!layer) return;
    const sel = S().sel(), from = S().swapFrom();
    [...layer.children].forEach((b, i) => {
      b.classList.toggle('is-sel', i === sel);
      b.setAttribute('aria-pressed', String(i === sel));
      b.classList.toggle('is-from', i === from);
      b.classList.toggle('is-target', i === over);
    });
    board.classList.toggle('is-swapping', from >= 0);
  }
  function at(e) {
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * W, y: ((e.clientY - r.top) / Math.max(1, r.height)) * H };
  }
  function hitAt(e) { const p = at(e); return C.layout.hit(list, p.x, p.y); }
  function target(j) { if (over !== j) { over = j; marks(); } }
  function focus(i) { const b = layer && layer.children[i]; if (b) b.focus({ preventScroll: true }); }

  CL.stage = { mount, layout, paint, draw, frames: () => list, size: () => ({ W, H }), at, hitAt, target, focus, cell: (i) => (layer ? layer.children[i] : null),
    board: () => board, layer: () => layer, canvas: () => cv };
})(window);
