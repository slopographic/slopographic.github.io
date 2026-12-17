/* Slop PDF — the crop box as plain arithmetic (no DOM), shared by the page model, the Crop tool and the node tests.
   A page's crop (p.crop = { x, y, w, h }) is a rectangle in the page's unrotated space, in points from the top-left of
   the page's own visible box (pdf.js page.view), the space annotations use. It is saved as the page's /CropBox (the
   /MediaBox stays), so nothing is removed from the file. The Crop tool draws the box in what the person sees (the
   rotated view), so viewToBase / baseToView turn a view rectangle into the unrotated one and back. Annotations are kept
   from the top-left of the visible (cropped) box, so a new crop moves them by the change of that corner (setCrop).
   contentBox finds the inked part of a rendered page (RGBA pixels) for Auto-crop. Classic script: window.SlopPdfCrop. */
(function (root) {
  'use strict';
  var C = {};
  C.MIN = 9;      // the smallest crop side, in points (1/8 inch)
  C.UNITS = { mm: 72 / 25.4, in: 72, pt: 1 };   // points per unit

  function r2(v) { return Math.round(v * 100) / 100; }
  C.norm = function (R) { return (((Math.round(R / 90) * 90) % 360) + 360) % 360; };
  /** unrotated page point (u, v) on a W×H page → view point at clockwise rotation R (as E.toView). */
  C.toView = function (R, W, H, u, v) {
    R = C.norm(R);
    if (R === 90) return [H - v, u];
    if (R === 180) return [W - u, H - v];
    if (R === 270) return [v, W - u];
    return [u, v];
  };
  C.toPage = function (R, W, H, x, y) {
    R = C.norm(R);
    if (R === 90) return [y, H - x];
    if (R === 180) return [W - x, H - y];
    if (R === 270) return [W - y, x];
    return [x, y];
  };
  /** The view size of an unrotated W×H page at rotation R. */
  C.viewSize = function (R, W, H) { return C.norm(R) % 180 ? { w: H, h: W } : { w: W, h: H }; };
  function bounds(a, b) { return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }; }
  /** A rectangle in the view (rotation R) → the same area in the unrotated page. */
  C.viewToBase = function (R, W, H, r) { return bounds(C.toPage(R, W, H, r.x, r.y), C.toPage(R, W, H, r.x + r.w, r.y + r.h)); };
  /** A rectangle in the unrotated page → the same area in the view at rotation R. */
  C.baseToView = function (R, W, H, b) { return bounds(C.toView(R, W, H, b.x, b.y), C.toView(R, W, H, b.x + b.w, b.y + b.h)); };

  /** r kept inside a w×h area, each side at least min (default C.MIN, or the area when it is smaller). */
  C.clamp = function (r, w, h, min) {
    min = min == null ? C.MIN : min;
    var mw = Math.min(min, w), mh = Math.min(min, h);
    var x0 = Math.max(0, Math.min(r.x, r.x + r.w)), y0 = Math.max(0, Math.min(r.y, r.y + r.h));
    var x1 = Math.min(w, Math.max(r.x, r.x + r.w)), y1 = Math.min(h, Math.max(r.y, r.y + r.h));
    if (x1 - x0 < mw) { x0 = Math.max(0, Math.min(x0, w - mw)); x1 = x0 + mw; }
    if (y1 - y0 < mh) { y0 = Math.max(0, Math.min(y0, h - mh)); y1 = y0 + mh; }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  /** The margins (top, right, bottom, left) a rectangle leaves on a w×h area. */
  C.margins = function (r, w, h) { return { top: r.y, right: w - r.x - r.w, bottom: h - r.y - r.h, left: r.x }; };
  /** The rectangle that leaves margins m on a w×h area (clamped). */
  C.fromMargins = function (m, w, h) {
    var l = Math.max(0, +m.left || 0), t = Math.max(0, +m.top || 0);
    return C.clamp({ x: l, y: t, w: Math.max(0, w - l - Math.max(0, +m.right || 0)), h: Math.max(0, h - t - Math.max(0, +m.bottom || 0)) }, w, h);
  };
  /** Whether rectangle r covers the whole w×h area (within a hundredth of a point). */
  C.isFull = function (r, w, h) { return !r || (Math.abs(r.x) < 0.01 && Math.abs(r.y) < 0.01 && Math.abs(r.w - w) < 0.01 && Math.abs(r.h - h) < 0.01); };
  /** A box grown by pad on every side, kept inside w×h. */
  C.pad = function (r, pad, w, h) { return C.clamp({ x: r.x - pad, y: r.y - pad, w: r.w + 2 * pad, h: r.h + 2 * pad }, w, h); };
  C.toUnit = function (pt, unit) { return pt / (C.UNITS[unit] || 1); };
  C.fromUnit = function (v, unit) { return v * (C.UNITS[unit] || 1); };

  /** The view rectangle another page gets from the box drawn on the source page (both in view points).
   *  mode 'box': the same rectangle from the top-left corner; 'margins': the same distance from each edge. */
  C.forPage = function (mode, r, src, dst) {
    if (mode === 'margins') return C.fromMargins(C.margins(r, src.w, src.h), dst.w, dst.h);
    return C.clamp(r, dst.w, dst.h);
  };

  /** The box after dragging handle k ('nw' … 'w', or 'move' / 'new') from r0 by the pointer now at q (start point q0), kept in
   *  a vs ({ w, h }) area, each side at least min (default C.MIN). The Crop and All pages tools' screens share it. */
  C.dragRect = function (k, r0, q0, q, vs, min) {
    min = min == null ? C.MIN : min;
    var x0 = r0.x, y0 = r0.y, x1 = r0.x + r0.w, y1 = r0.y + r0.h, dx = q.x - q0.x, dy = q.y - q0.y;
    if (k === 'new') return C.clamp({ x: Math.min(q0.x, q.x), y: Math.min(q0.y, q.y), w: Math.abs(q.x - q0.x), h: Math.abs(q.y - q0.y) }, vs.w, vs.h, min);
    if (k === 'move') return { x: Math.max(0, Math.min(x0 + dx, vs.w - r0.w)), y: Math.max(0, Math.min(y0 + dy, vs.h - r0.h)), w: r0.w, h: r0.h };
    if (k.indexOf('w') >= 0) x0 = Math.min(x0 + dx, x1 - min);
    if (k.indexOf('e') >= 0) x1 = Math.max(x1 + dx, x0 + min);
    if (k.indexOf('n') >= 0) y0 = Math.min(y0 + dy, y1 - min);
    if (k.indexOf('s') >= 0) y1 = Math.max(y1 + dy, y0 + min);
    return C.clamp({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, vs.w, vs.h, min);
  };

  /** Moves an annotation by (du, dv) page points (mutates a): boxes by their centre, paths by every point, a callout's tip. */
  C.shiftAnnot = function (a, du, dv) {
    if (typeof a.cx === 'number') { a.cx = r2(a.cx + du); a.cy = r2(a.cy + dv); }
    if (Array.isArray(a.pts)) a.pts = a.pts.map(function (q) { return [r2(q[0] + du), r2(q[1] + dv)].concat(q.slice(2)); });
    if (Array.isArray(a.tip)) a.tip = [r2(a.tip[0] + du), r2(a.tip[1] + dv)];
    return a;
  };
  /** Sets page p's crop to b (unrotated points from the top-left of its uncropped W×H box; null or the whole page: no
   *  crop) and moves its annotations so they stay where they were on the paper. Mutates p; returns it. */
  C.setCrop = function (p, b, W, H) {
    var old = p.crop || { x: 0, y: 0 }, nb = null;
    if (b && !C.isFull(b, W, H)) { var k = C.clamp(b, W, H, Math.min(C.MIN, W, H)); nb = { x: r2(k.x), y: r2(k.y), w: r2(k.w), h: r2(k.h) }; }
    var du = old.x - (nb ? nb.x : 0), dv = old.y - (nb ? nb.y : 0);
    if (du || dv) (p.annots || []).forEach(function (a) { C.shiftAnnot(a, du, dv); });
    if (nb) p.crop = nb; else delete p.crop;
    return p;
  };

  /** The inked part of an RGBA image (w×h px): rows and columns with at least `min` pixels darker than `white` (0-255
   *  per channel, default 244) count. Returns { x, y, w, h } in pixels, or null for a blank image. */
  C.contentBox = function (data, w, h, opts) {
    opts = opts || {};
    var white = opts.white == null ? 244 : opts.white, min = opts.min == null ? 1 : opts.min;
    var cols = new Uint32Array(w), rows = new Uint32Array(h), x, y, i;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        i = (y * w + x) * 4;
        if (data[i + 3] > 16 && (data[i] < white || data[i + 1] < white || data[i + 2] < white)) { cols[x]++; rows[y]++; }
      }
    }
    var x0 = 0, x1 = w - 1, y0 = 0, y1 = h - 1;
    while (x0 < w && cols[x0] < min) x0++;
    if (x0 >= w) return null;
    while (x1 > x0 && cols[x1] < min) x1--;
    while (y0 < h && rows[y0] < min) y0++;
    if (y0 >= h) return null;
    while (y1 > y0 && rows[y1] < min) y1--;
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };

  root.SlopPdfCrop = C;
})(typeof window !== 'undefined' ? window : globalThis);
