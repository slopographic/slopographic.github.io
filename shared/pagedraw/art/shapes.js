// The strokes the drawn ornaments are made of: petals, leaves, stems, soft washes, all as vector paths on a page
// (../page.js), so they stay sharp at any size and go into a PDF as shapes. Everything is seeded: the same month draws
// the same picture every time. Pure; also module.exports. window.SlopArtShapes:
//   random(seed) -> () => 0..1         polar(x, y, angle°, distance) -> [x, y]
//   petal(page, x, y, angle, length, width, style, tip)     tip 'round' | 'point' | 'notch'
//   leaf(page, x, y, angle, length, width, style, vein)
//   stem(page, from, to, bend, style) -> (t 0..1) => [x, y, angle°]     a curved stalk; the function walks along it
//   blob(page, x, y, radius, style, rnd)     a soft irregular round (a watercolour wash)
//   shape(page, points, style)     closed polygon        smooth(page, points, style, close)     a curve through points
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopArtShapes = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const n = (v) => Math.round(v * 100) / 100;
  const RAD = Math.PI / 180;

  function random(seed) {
    let a = (seed | 0) + 0x6d2b79f5;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const polar = (x, y, angle, d) => [x + Math.cos(angle * RAD) * d, y + Math.sin(angle * RAD) * d];
  /** A point u along the direction and v across it. */
  const local = (x, y, angle) => {
    const c = Math.cos(angle * RAD), s = Math.sin(angle * RAD);
    return (u, v) => `${n(x + u * c - v * s)} ${n(y + u * s + v * c)}`;
  };

  function petal(page, x, y, angle, len, width, style, tip = 'round') {
    const at = local(x, y, angle), w = width / 2;
    let d;
    if (tip === 'point') d = `M ${at(0, 0)} C ${at(len * 0.25, w * 1.25)} ${at(len * 0.65, w * 0.75)} ${at(len, 0)} C ${at(len * 0.65, -w * 0.75)} ${at(len * 0.25, -w * 1.25)} ${at(0, 0)} Z`;
    else if (tip === 'notch') d = `M ${at(0, 0)} C ${at(len * 0.2, w * 0.9)} ${at(len * 0.72, w * 1.5)} ${at(len, w * 0.42)} L ${at(len * 0.84, 0)} L ${at(len, -w * 0.42)} C ${at(len * 0.72, -w * 1.5)} ${at(len * 0.2, -w * 0.9)} ${at(0, 0)} Z`;
    else d = `M ${at(0, 0)} C ${at(len * 0.18, w * 0.9)} ${at(len * 0.72, w * 1.55)} ${at(len * 0.96, w * 0.55)} C ${at(len * 1.05, w * 0.15)} ${at(len * 1.05, -w * 0.15)} ${at(len * 0.96, -w * 0.55)} C ${at(len * 0.72, -w * 1.55)} ${at(len * 0.18, -w * 0.9)} ${at(0, 0)} Z`;
    return page.path(d, style);
  }

  function leaf(page, x, y, angle, len, width, style, vein) {
    const at = local(x, y, angle), w = width / 2;
    page.path(`M ${at(0, 0)} C ${at(len * 0.28, w * 1.4)} ${at(len * 0.68, w * 1.05)} ${at(len, 0)} C ${at(len * 0.68, -w * 1.05)} ${at(len * 0.28, -w * 1.4)} ${at(0, 0)} Z`, style);
    if (vein) page.path(`M ${at(len * 0.06, 0)} Q ${at(len * 0.45, w * 0.12)} ${at(len * 0.86, 0)}`, { stroke: vein, sw: Math.max(0.08, width * 0.045), alpha: style.alpha });
  }

  function stem(page, from, to, bend, style) {
    const [x0, y0] = from, [x1, y1] = to;
    const cx = (x0 + x1) / 2 - (y1 - y0) * bend, cy = (y0 + y1) / 2 + (x1 - x0) * bend;
    page.path(`M ${n(x0)} ${n(y0)} Q ${n(cx)} ${n(cy)} ${n(x1)} ${n(y1)}`, style);
    return (t) => {
      const u = 1 - t;
      const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
      const dx = 2 * u * (cx - x0) + 2 * t * (x1 - cx), dy = 2 * u * (cy - y0) + 2 * t * (y1 - cy);
      return [x, y, Math.atan2(dy, dx) / RAD];
    };
  }

  /** A closed or open curve that passes through every point (Catmull-Rom as Béziers). */
  function smooth(page, points, style, close = true) {
    const p = points, m = p.length;
    const get = (i) => (close ? p[(i + m) % m] : p[Math.min(m - 1, Math.max(0, i))]);
    let d = `M ${n(p[0][0])} ${n(p[0][1])}`;
    for (let i = 0; i < (close ? m : m - 1); i++) {
      const a = get(i - 1), b = get(i), c = get(i + 1), e = get(i + 2);
      d += ` C ${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
    }
    return page.path(d + (close ? ' Z' : ''), style);
  }
  const shape = (page, points, style) => page.path('M ' + points.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L ') + ' Z', style);

  function blob(page, x, y, radius, style, rnd) {
    const points = [];
    for (let i = 0; i < 7; i++) points.push(polar(x, y, i * (360 / 7), radius * (0.88 + rnd() * 0.24)));
    return smooth(page, points, style);
  }

  return { random, polar, petal, leaf, stem, smooth, shape, blob };
});
