/* Slop Scan: a page made from its photo: the corners found, then the flat page in its look. Classic script, after the
 * core modules (js/core/*.js). The photo of a page is { small, blob, w, h }: the upright picture as a canvas with the long
 * side at most SMALL px (read once into pixels when first needed), and at full size (at most FULL px) as a JPEG blob that
 * is decoded only to export, one page at a time. iPhone Safari caps the canvas memory of a page at a few hundred MB, so
 * a long scan cannot keep a full-size canvas per page; for the same reason only the last few large renders are kept.
 *   photoOf(source) → photo              a canvas or bitmap → the photo (its full size still a canvas until keep)
 *   keep(photo) → Promise                the full-size canvas stored as a blob and freed
 *   detect(photo) → { quad (0..1), found }   on a copy about 400 px long
 *   render(page, max) → canvas           the flat page in its look and turn from the small canvas, the long side at most
 *                                        max px (≤ SMALL); kept per page until it changes, so a redraw or a thumbnail
 *                                        costs nothing (the last BIG large ones over every page)
 *   renderFull(page) → Promise<canvas>   the same at full size, not kept: free(canvas) when done with it
 *   forget(page), free(canvas)           a page's renders let go (removed or new photo); a canvas's memory given back
 *   autoTurn(page) → 0..3                the quarter turns that set lines of text across (from a quick B&W render)
 *   PREVIEW, THUMB, FULL                 the sizes the app asks for */
(function (g) {
  'use strict';
  const S = g.SlopScan, G = S.geom, F = S.filters;
  const FULL = 2400, SMALL = 1200, DETECT = 400, PREVIEW = 1100, THUMB = 220;
  const BIG = 3, FULL_Q = 0.95;
  const cache = new WeakMap();   // page → Map(key → canvas)
  let big = [];   // the large renders kept, oldest first: [{ page, key }]

  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  /** A canvas of the picture with the long side at most max (never larger than the picture). */
  function scaled(src, w, h, max) {
    const k = Math.min(1, max / Math.max(w, h)), c = canvas(Math.round(w * k), Math.round(h * k)), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  /** A canvas's memory given back now (WebKit counts it until the canvas is collected otherwise). */
  function free(c) { if (c && c.getContext) { c.width = 0; c.height = 0; } }
  function photoOf(src) {
    const w = src.width, h = src.height, full = scaled(src, w, h, FULL), small = scaled(full, full.width, full.height, SMALL);
    return { full, small, blob: null, w: full.width, h: full.height, data: new Map() };
  }
  /** The full-size canvas made a JPEG blob and freed (it stays a canvas when the browser cannot encode it). */
  async function keep(photo) {
    if (!photo.full) return photo;
    const b = await new Promise((res) => photo.full.toBlob(res, 'image/jpeg', FULL_Q));
    if (b) { photo.blob = b; free(photo.full); photo.full = null; }
    return photo;
  }
  /** The full-size picture as a canvas, and whether it is a copy made for this call (to free after). */
  async function fullOf(photo) {
    if (photo.full) return { c: photo.full, temp: false };
    const bmp = await createImageBitmap(photo.blob), c = scaled(bmp, bmp.width, bmp.height, Math.max(photo.w, photo.h));
    if (bmp.close) bmp.close();
    return { c, temp: true };
  }
  /** The pixels of one of the photo's canvases, read once. */
  function pixels(photo, which) {
    if (!photo.data.has(which)) {
      const c = photo[which];
      photo.data.set(which, c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height));
    }
    return photo.data.get(which);
  }
  function detect(photo) {
    const c = scaled(photo.small, photo.small.width, photo.small.height, DETECT);
    const img = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
    const r = S.detect.find(img);
    free(c);
    return { quad: G.norm(r.quad, img.width, img.height), found: r.found };
  }
  function toCanvas(img) {
    const c = canvas(img.width, img.height);
    c.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
    return c;
  }
  /** The flat page (no look, no turn) from the photo's small canvas (or the pixels given), the long side at most max. */
  function flat(page, max, pix) {
    const src = pix || pixels(page.photo, 'small');
    const quad = G.denorm(page.quad || G.norm(G.inset(1, 1), 1, 1), src.width, src.height);
    const size = G.outSize(quad, max);
    return S.warp.warp(src, quad, size.w, size.h);
  }
  const styled = (page, img) => toCanvas(F.rotate(F.style(img, page.style, { brightness: page.brightness, contrast: page.contrast }), page.turn || 0));
  function forget(page) {
    const m = cache.get(page);
    if (m) for (const c of m.values()) free(c);
    cache.delete(page);
    big = big.filter((b) => b.page !== page);
  }
  function render(page, max = PREVIEW) {
    max = Math.min(max, SMALL);
    let m = cache.get(page);
    if (m && m.v !== page.v) { forget(page); m = null; }
    if (!m) { m = new Map(); m.v = page.v; cache.set(page, m); }
    const key = String(max);
    if (m.has(key)) return m.get(key);
    const out = styled(page, flat(page, max));
    if (m.size > 3) { const k = m.keys().next().value; free(m.get(k)); m.delete(k); }
    m.set(key, out);
    if (max > THUMB) {   // a large one: only the last BIG over every page stay (a caller draws a render at once)
      big.push({ page, key });
      while (big.length > BIG) { const o = big.shift(), om = cache.get(o.page); if (om && om.has(o.key)) { free(om.get(o.key)); om.delete(o.key); } }
    }
    return out;
  }
  /** The flat page in its look at full size, from the photo's blob (decoded for this call only). */
  async function renderFull(page) {
    const { c, temp } = await fullOf(page.photo);
    const pix = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
    if (temp) free(c);
    return styled(page, flat(page, FULL, pix));
  }
  function autoTurn(page) {
    const img = flat(page, 500), ink = F.sauvola(F.luma(F.flatten(img)), img.width, img.height, { k: 0.25 });
    return F.orient(ink, img.width, img.height);
  }
  S.pages.on((e) => { if (e.type === 'remove') forget(e.page); });   // its photo stays for Undo, its renders go
  S.render = { photoOf, keep, detect, render, renderFull, forget, free, autoTurn, flat, toCanvas, scaled, PREVIEW, THUMB, FULL };
})(window);
