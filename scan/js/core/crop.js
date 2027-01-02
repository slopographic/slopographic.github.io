/* Slop Scan: a photo made into its document in one call, for another app (File convert's "Find the document and crop"
 * in Images to PDF): the page found on a small copy, cut out of the full picture and made flat, in a look. Pure (no DOM);
 * a page gets window.SlopScan.crop after geom, detect, warp and filters; Node tests load it.
 *   LOOKS                                   the looks offered outside Scan: original, gray (clean greyscale), bw
 *   cut(full, small, { find, look }) → { img, found, quad }
 *       full: the picture to cut from, { data (RGBA), width, height }; small: the same picture about 400 px on the long
 *       side, where the page is looked for (it may be full itself). find false: the whole picture, only the look.
 *       Nothing found with confidence: the whole picture, found false. quad: the page's corners, 0..1 of the picture.
 *       The page keeps its own shape (the mean of its opposite sides), at the full picture's resolution. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports, S = root.SlopScan || {};
  const dep = (f, k) => (node ? require('./' + f) : S[k]);
  const api = factory(dep('geom.js', 'geom'), dep('detect.js', 'detect'), dep('warp.js', 'warp'), dep('filters.js', 'filters'));
  if (node) module.exports = api;
  else (root.SlopScan = root.SlopScan || {}).crop = api;
})(typeof window !== 'undefined' ? window : globalThis, function (G, D, W, F) {
  'use strict';
  const LOOKS = ['original', 'gray', 'bw'];
  const WHOLE = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

  function cut(full, small, o = {}) {
    const look = LOOKS.includes(o.look) ? o.look : 'original';
    let img = full, found = false, quad = WHOLE;
    if (o.find !== false) {
      const r = D.find(small || full);
      if (r.found) {
        found = true;
        quad = G.norm(r.quad, (small || full).width, (small || full).height);
        const q = G.denorm(quad, full.width, full.height), size = G.outSize(q, Math.max(full.width, full.height));
        img = W.warp(full, q, size.w, size.h);
      }
    }
    return { img: look === 'original' ? img : F.style(img, look), found, quad };
  }
  return { LOOKS, cut };
});
