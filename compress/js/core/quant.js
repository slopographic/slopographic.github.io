/* Slop Compress core: colour quantisation for lossy PNG (the kind TinyPNG makes). The picture's colours are counted (a
 * sample of a very big picture, fewer bits a channel when there are very many colours), median cut splits them into up to
 * 256 boxes, a few rounds of k-means move each colour to the middle of what it stands for, and every pixel then takes
 * the nearest colour, with Floyd–Steinberg dithering (serpentine) at the chosen strength so gradients stay smooth.
 * Colours are compared premultiplied by their alpha and weighted for the eye, so see-through edges keep their shape;
 * fully see-through pixels share one entry and are never dithered. Pure; runs in the worker and in Node
 * (tests/node/compress-quant.test.mjs). Classic script; sets SlopCompress.quant:
 *   histogram(rgba) -> hist                                  { r, g, b, a, w (Float64Array), n, clear (see-through count) }
 *   palette(hist, n) -> [[r, g, b, a], …]                    n colours at most (one of them see-through when any pixel is)
 *   remap(rgba, w, h, palette, dither 0..1) -> Uint8Array    the palette index of every pixel
 *   quantise(rgba, w, h, { colours, dither, hist }) -> { palette, idx }
 *   error(rgba, palette, idx) -> mean squared error a channel (for the tests) */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const W = [0.8, 1.0, 0.6, 1.0];   // channel weights: green matters most to the eye, blue least; alpha as much as green
  const MAX_ENTRIES = 1 << 15, SAMPLE = 2e6;

  /** Distinct colours with their weight. A picture with very many colours is counted with fewer bits a channel. */
  function histogram(rgba) {
    const n = rgba.length >> 2, step = Math.max(1, Math.floor(n / SAMPLE));
    for (let shift = 0; shift <= 3; shift++) {
      const map = new Map(), mask = (0xff << shift) & 0xff, r = [], gr = [], b = [], a = [], w = [];
      let clear = 0, over = false;
      for (let p = 0; p < n; p += step) {
        const i = p << 2, al = rgba[i + 3];
        if (!al) { clear++; continue; }
        const key = (((rgba[i] & mask) << 24) | ((rgba[i + 1] & mask) << 16) | ((rgba[i + 2] & mask) << 8) | (al & mask)) >>> 0;
        let at = map.get(key);
        if (at === undefined) {
          if (map.size >= MAX_ENTRIES && shift < 3) { over = true; break; }
          at = map.size; map.set(key, at); r.push(0); gr.push(0); b.push(0); a.push(0); w.push(0);
        }
        r[at] += rgba[i]; gr[at] += rgba[i + 1]; b[at] += rgba[i + 2]; a[at] += al; w[at]++;
      }
      if (over) continue;
      const k = w.length, H = { r: new Float64Array(k), g: new Float64Array(k), b: new Float64Array(k), a: new Float64Array(k), w: Float64Array.from(w), n: k, clear };
      for (let j = 0; j < k; j++) { H.r[j] = r[j] / w[j]; H.g[j] = gr[j] / w[j]; H.b[j] = b[j] / w[j]; H.a[j] = a[j] / w[j]; }
      return H;
    }
    throw new Error('histogram: too many colours');   // not reached: at 5 bits a channel there are at most 2^20 keys
  }

  /** The point of a colour in the space colours are compared in: premultiplied, weighted. */
  function point(r, gr, b, a, out, o) {
    const k = a / 255;
    out[o] = r * k * W[0]; out[o + 1] = gr * k * W[1]; out[o + 2] = b * k * W[2]; out[o + 3] = a * W[3];
  }

  /** Median cut on the histogram, then k-means. Returns up to n colours. */
  function palette(H, n) {
    const want = Math.max(1, Math.min(256, n | 0)) - (H.clear ? 1 : 0), out = [];
    if (H.clear) out.push([0, 0, 0, 0]);
    if (!H.n || want <= 0) return out.length ? out : [[0, 0, 0, 255]];
    const P = new Float64Array(H.n * 4);
    for (let j = 0; j < H.n; j++) point(H.r[j], H.g[j], H.b[j], H.a[j], P, j * 4);
    let boxes = [stats(H, P, Array.from({ length: H.n }, (_, j) => j))];
    while (boxes.length < want) {
      let pick = -1, most = 0;
      boxes.forEach((bx, i) => { if (bx.items.length > 1 && bx.err > most) { most = bx.err; pick = i; } });
      if (pick < 0) break;
      const [x, y] = split(H, P, boxes[pick]);
      boxes.splice(pick, 1, x, y);
    }
    let cents = boxes.map((bx) => bx.mean);
    for (let round = 0; round < 3 && cents.length > 1; round++) cents = kmeans(H, P, cents);
    for (const c of cents) out.push(colourOf(c));
    return out;
  }
  /** A box: its items, weighted mean (in compared space) and total squared error. */
  function stats(H, P, items) {
    const m = [0, 0, 0, 0];
    let wt = 0;
    for (const j of items) { const w = H.w[j]; wt += w; for (let c = 0; c < 4; c++) m[c] += P[j * 4 + c] * w; }
    for (let c = 0; c < 4; c++) m[c] /= wt || 1;
    let err = 0;
    const v = [0, 0, 0, 0];
    for (const j of items) for (let c = 0; c < 4; c++) { const d = P[j * 4 + c] - m[c]; v[c] += d * d * H.w[j]; }
    for (let c = 0; c < 4; c++) err += v[c];
    return { items, mean: m, err, v };
  }
  /** Splits a box at the weighted median of the axis with the most spread. */
  function split(H, P, bx) {
    const axis = bx.v.indexOf(Math.max(...bx.v));
    const items = bx.items.slice().sort((x, y) => P[x * 4 + axis] - P[y * 4 + axis]);
    let total = 0;
    for (const j of items) total += H.w[j];
    let acc = 0, cut = 1;
    for (let i = 0; i < items.length - 1; i++) { acc += H.w[items[i]]; if (acc >= total / 2) { cut = i + 1; break; } cut = i + 1; }
    return [stats(H, P, items.slice(0, cut)), stats(H, P, items.slice(cut))];
  }
  function nearest(cents, P, o) {
    let best = 0, bd = Infinity;
    for (let k = 0; k < cents.length; k++) {
      const c = cents[k], d0 = P[o] - c[0], d1 = P[o + 1] - c[1], d2 = P[o + 2] - c[2], d3 = P[o + 3] - c[3];
      const d = d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3;
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }
  function kmeans(H, P, cents) {
    const sum = cents.map(() => [0, 0, 0, 0, 0]);
    for (let j = 0; j < H.n; j++) {
      const s = sum[nearest(cents, P, j * 4)], w = H.w[j];
      for (let c = 0; c < 4; c++) s[c] += P[j * 4 + c] * w;
      s[4] += w;
    }
    return sum.map((s, k) => (s[4] ? [s[0] / s[4], s[1] / s[4], s[2] / s[4], s[3] / s[4]] : cents[k]));
  }
  /** Back from the compared space to straight RGBA; nearly opaque becomes opaque (no tRNS entry for it). */
  function colourOf(c) {
    let a = Math.round(c[3] / W[3]);
    if (a > 250) a = 255;
    a = Math.max(1, Math.min(255, a));
    const k = 255 / Math.max(1, c[3] / W[3]), ch = (v, i) => Math.max(0, Math.min(255, Math.round((v / W[i]) * k)));
    return [ch(c[0], 0), ch(c[1], 1), ch(c[2], 2), a];
  }

  /** The palette index of every pixel; dither 0..1 spreads each pixel's error to the next ones (Floyd–Steinberg). */
  function remap(rgba, w, h, pal, dither = 1) {
    const idx = new Uint8Array(w * h), clearAt = pal.findIndex((c) => c[3] === 0);
    const opaque = pal.every((c) => c[3] === 255 || c[3] === 0);
    const cents = pal.map((c) => { const o = [0, 0, 0, 0]; point(c[0], c[1], c[2], c[3], o, 0); return o; });
    const solid = cents.map((c, k) => (pal[k][3] ? c : [1e9, 1e9, 1e9, 1e9]));   // the see-through entry is only for see-through pixels
    // nearest colours by cell: 6 bits of R, G, B and 3 of alpha (alpha left out when the palette is opaque)
    const cache = new Int16Array(opaque ? 1 << 18 : 1 << 21).fill(-1), q = [0, 0, 0, 0];
    const look = (r, gr, b, a) => {
      const key = opaque ? ((r >> 2) << 12) | ((gr >> 2) << 6) | (b >> 2) : ((r >> 2) << 15) | ((gr >> 2) << 9) | ((b >> 2) << 3) | (a >> 5);
      let k = cache[key];
      if (k < 0) { point(r, gr, b, opaque ? 255 : a, q, 0); k = cache[key] = nearest(solid, q, 0); }
      return k;
    };
    const d = Math.max(0, Math.min(1, dither));
    let cur = new Float32Array((w + 2) * 4), next = new Float32Array((w + 2) * 4);
    for (let y = 0; y < h; y++) {
      const ltr = (y & 1) === 0, dir = ltr ? 1 : -1;
      for (let s = 0; s < w; s++) {
        const x = ltr ? s : w - 1 - s, p = y * w + x, i = p << 2, e = (x + 1) * 4;
        if (rgba[i + 3] === 0 && clearAt >= 0) { idx[p] = clearAt; continue; }
        const r = clamp(rgba[i] + cur[e]), gr = clamp(rgba[i + 1] + cur[e + 1]), b = clamp(rgba[i + 2] + cur[e + 2]), a = clamp(rgba[i + 3] + cur[e + 3]);
        const k = look(r, gr, b, a);
        idx[p] = k;
        if (!d) continue;
        const c = pal[k], er = [(r - c[0]) * d, (gr - c[1]) * d, (b - c[2]) * d, (a - c[3]) * d];
        for (let ch = 0; ch < 4; ch++) {
          const v = Math.max(-48, Math.min(48, er[ch]));
          cur[e + dir * 4 + ch] += v * 7 / 16;
          next[e - dir * 4 + ch] += v * 3 / 16;
          next[e + ch] += v * 5 / 16;
          next[e + dir * 4 + ch] += v / 16;
        }
      }
      const t0 = cur; cur = next; next = t0; next.fill(0);
    }
    return idx;
  }
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

  function quantise(rgba, w, h, o = {}) {
    const H = o.hist || histogram(rgba), pal = palette(H, o.colours || 256);
    return { palette: pal, idx: remap(rgba, w, h, pal, o.dither == null ? 1 : o.dither) };
  }
  function error(rgba, pal, idx) {
    let sum = 0;
    for (let p = 0; p < idx.length; p++) { const c = pal[idx[p]]; for (let ch = 0; ch < 4; ch++) { const dd = rgba[p * 4 + ch] - c[ch]; sum += dd * dd; } }
    return sum / (idx.length * 4);
  }

  S.quant = { histogram, palette, remap, quantise, error };
})(typeof window !== 'undefined' ? window : globalThis);
