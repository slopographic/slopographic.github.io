/* Slop Collage: the geometry. Pure (no DOM); a page gets window.SlopCollage.layout, Node tests load it. Every length of
 * the look (spacing, outer border, corners, photo border) is kept in thousandths of the page's shorter side, so the
 * preview, a phone-sized story and a 300 dpi A4 page look the same.
 *   lengths(doc, W, H) → { gap, margin, radius, border } in pixels of a W × H page
 *   rects(cells, W, H, { gap, margin }) → [{ x, y, w, h }]   a layout's cells on the page, the spacing between them
 *   frame(spot, aspect, W, H) → { x, y, w, h, rot, cx, cy }  a freeform photo's frame (aspect: the photo's width / height)
 *   fit(box, img, view) → { x, y, w, h, s, cx, cy }          where a photo is drawn in its box: it always covers the box
 *       (zoom 1 = just covers), centred on the point (cx, cy) of the photo (0..1), moved in so no gap shows
 *   panBy(box, img, view, dx, dy) → { cx, cy }               the view after the photo is dragged dx, dy pixels
 *   zoomAt(box, img, view, zoom, px, py) → { zoom, cx, cy }  the zoom changed, the photo's point under (px, py) kept there
 *   turned(img, turn) → { w, h }                              the photo's size after turn quarter turns
 *   hit(frames, x, y) → index | -1                            the frame under a point (the top one for freeform)
 *   near(frames, i, dir) → index | -1                         the nearest frame left, right, up or down of frame i
 *   ZOOM: [1, 5]                                              the zoom's limits */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopCollage = root.SlopCollage || {}).layout = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const EPS = 1e-6, ZOOM = [1, 5];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function lengths(doc, W, H) {
    const u = Math.min(W, H) / 1000, n = (v) => Math.max(0, Number(v) || 0) * u;
    return { gap: n(doc.gap), margin: n(doc.margin), radius: n(doc.radius), border: n(doc.border) };
  }
  function rects(cells, W, H, o) {
    const g = (o && o.gap) || 0, m = Math.min((o && o.margin) || 0, W / 3, H / 3), IW = W - 2 * m, IH = H - 2 * m;
    return cells.map(([x, y, w, h]) => {
      const l = m + x * IW + (x > EPS ? g / 2 : 0), t = m + y * IH + (y > EPS ? g / 2 : 0);
      const r = m + (x + w) * IW - (x + w < 1 - EPS ? g / 2 : 0), b = m + (y + h) * IH - (y + h < 1 - EPS ? g / 2 : 0);
      return { x: l, y: t, w: Math.max(1, r - l), h: Math.max(1, b - t) };
    });
  }
  /** A freeform frame: its longer side s × the page's shorter side, its shape the photo's; centred on (x, y) of the page. */
  function frame(spot, aspect, W, H) {
    const a = aspect > 0 ? aspect : 4 / 3, long = clamp(Number(spot.s) || 0.4, 0.05, 3) * Math.min(W, H);
    const w = a >= 1 ? long : long * a, h = a >= 1 ? long / a : long, cx = clamp(Number(spot.x), -0.5, 1.5) * W, cy = clamp(Number(spot.y), -0.5, 1.5) * H;
    return { x: cx - w / 2, y: cy - h / 2, w, h, rot: Number(spot.rot) || 0, cx, cy };
  }
  const turned = (img, turn) => ((((turn || 0) % 4) + 4) % 2 ? { w: img.h, h: img.w } : { w: img.w, h: img.h });
  /** The photo drawn over the box: scale s, the photo's top-left at (x, y), w × h on the page; the centre (cx, cy) kept
   *  inside so the photo covers the box. img is { w, h } after its turn. */
  function fit(box, img, view) {
    const v = view || {}, zoom = clamp(Number(v.zoom) || 1, ZOOM[0], ZOOM[1]);
    const s = Math.max(box.w / img.w, box.h / img.h) * zoom, w = img.w * s, h = img.h * s;
    const hx = box.w / w / 2, hy = box.h / h / 2;   // half the box, in 0..1 of the photo
    const cx = clamp(v.cx == null ? 0.5 : Number(v.cx), hx, 1 - hx), cy = clamp(v.cy == null ? 0.5 : Number(v.cy), hy, 1 - hy);
    return { x: box.x + box.w / 2 - cx * w, y: box.y + box.h / 2 - cy * h, w, h, s, cx, cy, zoom };
  }
  function panBy(box, img, view, dx, dy) {
    const f = fit(box, img, view), moved = fit(box, img, Object.assign({}, view, { cx: f.cx - dx / f.w, cy: f.cy - dy / f.h }));
    return { cx: moved.cx, cy: moved.cy };
  }
  function zoomAt(box, img, view, zoom, px, py) {
    const f = fit(box, img, view), z = clamp(zoom, ZOOM[0], ZOOM[1]);
    const X = px == null ? box.x + box.w / 2 : px, Y = py == null ? box.y + box.h / 2 : py;
    const u = (X - f.x) / f.w, v = (Y - f.y) / f.h;   // the photo's point under (X, Y)
    const s = Math.max(box.w / img.w, box.h / img.h) * z, w = img.w * s, h = img.h * s;
    // the new centre puts (u, v) back under (X, Y)
    const cx = u - (X - (box.x + box.w / 2)) / w, cy = v - (Y - (box.y + box.h / 2)) / h;
    const g = fit(box, img, { zoom: z, cx, cy });
    return { zoom: z, cx: g.cx, cy: g.cy };
  }
  /** Is (x, y) inside the frame, turned rot degrees about its centre? */
  function inside(f, x, y) {
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2, a = (-(f.rot || 0) * Math.PI) / 180;
    const dx = x - cx, dy = y - cy, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    return Math.abs(lx) <= f.w / 2 && Math.abs(ly) <= f.h / 2;
  }
  function hit(frames, x, y) {
    for (let i = frames.length - 1; i >= 0; i--) if (frames[i] && inside(frames[i], x, y)) return i;
    return -1;
  }
  const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  /** The frame whose centre lies most nearly in the direction from frame i's centre (along it counts once, across it twice). */
  function near(frames, i, dir) {
    const d = DIRS[dir], f = frames[i];
    if (!d || !f) return -1;
    const ax = f.x + f.w / 2, ay = f.y + f.h / 2;
    let best = -1, score = Infinity;
    frames.forEach((g, j) => {
      if (j === i || !g) return;
      const dx = g.x + g.w / 2 - ax, dy = g.y + g.h / 2 - ay, along = dx * d[0] + dy * d[1], across = Math.abs(dx * d[1] - dy * d[0]);
      if (along <= 1) return;
      const sc = along + 2 * across;
      if (sc < score) { score = sc; best = j; }
    });
    return best;
  }
  return { ZOOM, lengths, rects, frame, fit, panBy, zoomAt, turned, inside, hit, near };
});
