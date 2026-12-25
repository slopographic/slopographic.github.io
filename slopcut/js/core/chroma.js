/* SlopCut: green screen, a colour key on a clip. clip.key = { color, threshold, softness, spill } (null: none), the three
   amounts in % (0–100). A pixel whose colour (Cb and Cr, BT.601) is near the key colour becomes transparent, with a soft edge,
   and the key's main channel is pulled down in what stays (spill: the green light on hair and edges). The GPU pass in
   render/grade.js and its Canvas2D fallback both use these terms. Pure (no DOM): tests/node/slopcut-chroma.test.mjs.
     DEFAULT, make(color), clean(k) → a key or null (loaded projects), params(k) → { cb, cr, th, soft, spill, m }
     pixel([r, g, b] 0–255, P) → [r, g, b, alpha 0–1]; pixels(rgba bytes, P) keys an ImageData's data in place
     bypass: true while the eyedropper picks (the monitor shows the clip unkeyed) */
(function () {
  'use strict';
  const SE = window.SE;
  const CH = SE.chroma = { bypass: false };
  CH.DEFAULT = { color: '#00ff00', threshold: 30, softness: 20, spill: 50 };
  const HEX = /^#[0-9a-f]{6}$/i;
  const pct = (v, d) => (Number.isFinite(+v) ? Math.min(100, Math.max(0, +v)) : d);

  CH.make = (color) => Object.assign({}, CH.DEFAULT, color && HEX.test(color) ? { color: color.toLowerCase() } : {});
  CH.clean = function (k) {
    if (!k || typeof k !== 'object') return null;
    const D = CH.DEFAULT;
    return { color: HEX.test(k.color) ? k.color.toLowerCase() : D.color, threshold: pct(k.threshold, D.threshold), softness: pct(k.softness, D.softness), spill: pct(k.spill, D.spill) };
  };
  CH.rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  /** Blue-difference and red-difference of a colour in 0..1 (BT.601, no offset). */
  CH.cbcr = ([r, g, b]) => [-0.168736 * r - 0.331264 * g + 0.5 * b, 0.5 * r - 0.418688 * g - 0.081312 * b];
  CH.params = function (k) {
    const key = CH.clean(k) || CH.make(), rgb = CH.rgb(key.color), [cb, cr] = CH.cbcr(rgb);
    const main = rgb.indexOf(Math.max(...rgb));
    return { cb, cr, th: (key.threshold / 100) * 0.5, soft: Math.max(1e-3, (key.softness / 100) * 0.3), spill: key.spill / 100, m: [0, 1, 2].map((i) => (i === main ? 1 : 0)) };
  };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  CH.pixel = function (rgb, P) {
    const c = rgb.map((v) => v / 255), [cb, cr] = CH.cbcr(c);
    const alpha = smooth(P.th, P.th + P.soft, Math.hypot(cb - P.cb, cr - P.cr));
    const i = P.m.indexOf(1), other = Math.max(c[(i + 1) % 3], c[(i + 2) % 3]);
    c[i] -= Math.max(0, c[i] - other) * P.spill;
    return [Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255), alpha];
  };
  CH.pixels = function (d, P) {
    for (let j = 0; j < d.length; j += 4) {
      if (!d[j + 3]) continue;
      const o = CH.pixel([d[j], d[j + 1], d[j + 2]], P);
      d[j] = o[0]; d[j + 1] = o[1]; d[j + 2] = o[2]; d[j + 3] = Math.round(d[j + 3] * o[3]);
    }
    return d;
  };
})();
