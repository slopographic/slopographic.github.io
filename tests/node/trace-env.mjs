// SlopTrace test helpers: pictures drawn in memory (no browser), and the traced SVG drawn back into pixels (its path data
// flattened and filled with the even-odd rule at each pixel's centre), so a test can compare the two.
// Covers: shared/trace/bitmap.js, shared/trace/paths.js, shared/trace/polygon.js, shared/trace/curve.js,
//   shared/trace/quantize.js, shared/trace/svg.js, shared/trace/trace.js
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'shared', 'trace');
export const B = require(path.join(dir, 'bitmap.js'));
export const PA = require(path.join(dir, 'paths.js'));
export const PO = require(path.join(dir, 'polygon.js'));
export const CU = require(path.join(dir, 'curve.js'));
export const QU = require(path.join(dir, 'quantize.js'));
export const SV = require(path.join(dir, 'svg.js'));
export const T = require(path.join(dir, 'trace.js'));

/** A seeded random 0..1, so a drawn picture is the same every run. */
export function rnd(seed = 7) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
/** A w × h picture painted by fn(x, y) → [r, g, b, a?] at each pixel centre, with ss × ss samples a pixel (anti-aliased). */
export function paint(w, h, fn, ss = 3) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const c = fn(x + (sx + 0.5) / ss, y + (sy + 0.5) / ss), al = c[3] == null ? 255 : c[3];
      r += c[0] * al; g += c[1] * al; b += c[2] * al; a += al;
    }
    const o = (y * w + x) * 4;
    if (a) { data[o] = r / a; data[o + 1] = g / a; data[o + 2] = b / a; }
    data[o + 3] = a / (ss * ss);
  }
  return { data, width: w, height: h };
}
export const WHITE = [255, 255, 255], BLACK = [0, 0, 0];
/** A bitmap (1 = ink) where inside(x + ½, y + ½) holds. */
export function bitmapOf(w, h, inside) {
  const bm = B.create(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bm.data[y * w + x] = inside(x + 0.5, y + 0.5) ? 1 : 0;
  return bm;
}
export const disc = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
export const box = (x0, y0, x1, y1) => (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
export const ring = (cx, cy, r0, r1) => (x, y) => { const d = (x - cx) ** 2 + (y - cy) ** 2; return d <= r1 * r1 && d >= r0 * r0; };

/** Path data (the shapes svg.js writes: M, l, c, z, relative after M) → closed polygons of points. */
export function polygons(d, steps = 16) {
  const out = [], tok = d.match(/[MlLcCzZ]|-?(?:\d+(?:\.\d*)?|\.\d+)(?:e-?\d+)?/g) || [];
  let i = 0, cmd = '', cur = null, x = 0, y = 0;
  const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'M') { x = num(); y = num(); cur = [[x, y]]; out.push(cur); cmd = 'l'; }
    else if (cmd === 'l') { x += num(); y += num(); cur.push([x, y]); }
    else if (cmd === 'c') {
      const p0 = [x, y], p1 = [x + num(), y + num()], p2 = [x + num(), y + num()], p3 = [x + num(), y + num()];
      for (let s = 1; s <= steps; s++) {
        const u = s / steps, v = 1 - u, A = v * v * v, Bc = 3 * v * v * u, C = 3 * v * u * u, D = u * u * u;
        cur.push([A * p0[0] + Bc * p1[0] + C * p2[0] + D * p3[0], A * p0[1] + Bc * p1[1] + C * p2[1] + D * p3[1]]);
      }
      x = p3[0]; y = p3[1];
    } else if (cmd === 'z' || cmd === 'Z') { cmd = ''; } else i++;
  }
  return out;
}
/** The pixels (w × h) whose centres an SVG's layers fill (even-odd within a layer; later layers paint over earlier ones):
 *  an Int16Array of the layer index at each pixel, -1 where none. */
export function rasterize(layers, w, h) {
  const out = new Int16Array(w * h).fill(-1);
  layers.forEach((L, li) => {
    const polys = polygons(L.d);
    for (let y = 0; y < h; y++) {
      const cy = y + 0.5, xs = [];
      for (const poly of polys) for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length];
        if ((a[1] <= cy) !== (b[1] <= cy)) xs.push(a[0] + (cy - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x < Math.min(w, Math.ceil(xs[k + 1] - 0.5)); x++) out[y * w + x] = li;
      }
    }
  });
  return out;
}
/** How much two masks agree: |A ∩ B| / |A ∪ B| (1 = the same pixels). a, b: (index) → boolean over n pixels. */
export function iou(n, a, b) {
  let both = 0, any = 0;
  for (let i = 0; i < n; i++) { const p = a(i), q = b(i); if (p && q) both++; if (p || q) any++; }
  return any ? both / any : 1;
}
