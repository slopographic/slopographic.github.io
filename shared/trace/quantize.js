/* SlopTrace, colour: the few colours a picture is made of, and which one each pixel takes. The opaque pixels go into a
 * histogram of 32 768 boxes (5 bits a channel, each box keeping the mean of its pixels); median cut picks k starting
 * colours, k-means moves them to the middle of their pixels, and colours that end up nearly the same, or that only a
 * sliver of the picture uses, are merged. Distances weigh the channels the way the eye does (the "redmean" formula).
 * Pure and deterministic (no DOM, no randomness): module.exports in Node, window.SlopTrace.quantize.
 *   quantize(img, k, { minShare = 0.003, near = 300, clean = true, blends = true }) → { colors: [[r, g, b]], counts, labels, w, h }
 *     labels: Uint8Array, the colour index of each pixel, or 255 where it is transparent (alpha below 128); the colours
 *     are sorted by how many pixels have them. blends: a colour that is only the anti-aliased edge between two others
 *     (few pixels, almost none inside a patch of their own, on the way from one to the other) is dropped. clean: a pixel that two or fewer of its 3 × 3 neighbourhood share
 *     (itself counted) takes the colour most of them have, so lone pixels and JPEG crumbs do not become shapes.
 *   border(labels, w, h) → the colour most common along the edge of the picture (the background), or -1
 *   outside(labels, w, h, c) → Uint8Array, 1 where colour c reaches the edge of the picture through itself
 *   membership(img, colors, inSet, alt?) → Uint8Array 0 … 255: how much each pixel is of the colours inSet(i) picks
 *     (edge pixels in between, so a traced edge keeps its place within a pixel); alt: { near, inSet } another set for
 *     the pixels marked in near.  grow(mask, w, h) → the mask and the pixels touching it
 *   distance(a, b) → the weighted squared distance of two [r, g, b] colours */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTrace = root.SlopTrace || {}).quantize = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const BINS = 32768, CLEAR = 255;
  const keyOf = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  function distance(a, b) {
    const rm = (a[0] + b[0]) / 2, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
  }
  function histogram(img) {
    const d = img.data, cnt = new Float64Array(BINS), sr = new Float64Array(BINS), sg = new Float64Array(BINS), sb = new Float64Array(BINS);
    for (let j = 0; j < d.length; j += 4) {
      if (d[j + 3] < 128) continue;
      const k = keyOf(d[j], d[j + 1], d[j + 2]);
      cnt[k]++; sr[k] += d[j]; sg[k] += d[j + 1]; sb[k] += d[j + 2];
    }
    const keys = [];
    for (let k = 0; k < BINS; k++) if (cnt[k]) keys.push(k);
    const mean = keys.map((k) => [sr[k] / cnt[k], sg[k] / cnt[k], sb[k] / cnt[k]]);
    return { keys, mean, weight: keys.map((k) => cnt[k]) };
  }
  /** Weighted means of groups of histogram entries: [[r, g, b, weight]]. */
  function centroid(H, idx) {
    let r = 0, g = 0, b = 0, w = 0;
    for (const i of idx) { const c = H.mean[i], v = H.weight[i]; r += c[0] * v; g += c[1] * v; b += c[2] * v; w += v; }
    return w ? [r / w, g / w, b / w, w] : null;
  }
  function medianCut(H, k) {
    const boxes = [H.keys.map((x, i) => i)];
    const span = (box) => {
      let best = -1, ch = 0;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const i of box) { const v = H.mean[i][c]; if (v < lo) lo = v; if (v > hi) hi = v; }
        const s = (hi - lo) * (c === 1 ? 1.2 : 1);
        if (s > best) { best = s; ch = c; }
      }
      return { s: best, ch };
    };
    while (boxes.length < k) {
      let pick = -1, ps = 0, pch = 0;
      boxes.forEach((b, n) => { if (b.length < 2) return; const { s, ch } = span(b); const sc = s * Math.sqrt(b.reduce((a, i) => a + H.weight[i], 0)); if (sc > ps) { ps = sc; pick = n; pch = ch; } });
      if (pick < 0 || ps <= 0) break;
      const box = boxes[pick].sort((a, b) => H.mean[a][pch] - H.mean[b][pch]), total = box.reduce((a, i) => a + H.weight[i], 0);
      let acc = 0, cut = 1;
      for (let n = 0; n < box.length - 1; n++) { acc += H.weight[box[n]]; cut = n + 1; if (acc >= total / 2) break; }
      boxes.splice(pick, 1, box.slice(0, cut), box.slice(cut));
    }
    return boxes.map((b) => centroid(H, b)).filter(Boolean);
  }
  function nearest(c, cents) {
    let best = 0, bd = Infinity;
    for (let n = 0; n < cents.length; n++) { const d = distance(c, cents[n]); if (d < bd) { bd = d; best = n; } }
    return best;
  }
  function kmeans(H, cents, rounds = 8) {
    for (let r = 0; r < rounds; r++) {
      const groups = cents.map(() => []);
      H.mean.forEach((c, i) => groups[nearest(c, cents)].push(i));
      const next = groups.map((g) => centroid(H, g)).filter(Boolean);
      const moved = next.length !== cents.length || next.some((c, n) => distance(c, cents[n]) > 0.25);
      cents = next;
      if (!moved) break;
    }
    return cents;
  }
  /** Merges colours closer than near, then folds the ones under minShare of the pixels into their nearest. */
  function tidy(cents, total, near, minShare) {
    const fold = (a, b) => { const w = a[3] + b[3]; return [(a[0] * a[3] + b[0] * b[3]) / w, (a[1] * a[3] + b[1] * b[3]) / w, (a[2] * a[3] + b[2] * b[3]) / w, w]; };
    let list = cents.slice();
    for (let again = true; again && list.length > 1;) {
      again = false;
      for (let i = 0; i < list.length && !again; i++) for (let j = i + 1; j < list.length; j++) {
        if (distance(list[i], list[j]) < near) { list[i] = fold(list[i], list[j]); list.splice(j, 1); again = true; break; }
      }
    }
    list.sort((a, b) => a[3] - b[3]);
    while (list.length > 2 && list[0][3] < total * minShare) {
      const small = list.shift(), into = nearest(small, list);
      list[into] = fold(list[into], small);
      list.sort((a, b) => a[3] - b[3]);
    }
    return list.sort((a, b) => b[3] - a[3]);
  }
  function clean(labels, w, h) {
    const out = new Uint8Array(labels), tally = new Int32Array(256);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, own = labels[i];
      if (own === CLEAR) continue;
      let same = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h && labels[yy * w + xx] === own) same++;
      }
      if (same > 2) continue;
      let best = own, bn = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const l = labels[yy * w + xx];
        if (l !== CLEAR && ++tally[l] > bn) { bn = tally[l]; best = l; }
      }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) tally[labels[yy * w + xx]] = 0; }
      out[i] = best;
    }
    return out;
  }
  /** The colours that are only the edges between two others (anti-aliasing): few pixels, hardly any of them inside a
   *  patch of their own, and the colour on the way from one neighbour colour to another. Their indices. */
  function blends(labels, w, h, cents) {
    const k = cents.length, total = new Float64Array(k), inner = new Float64Array(k);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, l = labels[i];
      if (l === CLEAR) continue;
      total[l]++;
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && labels[i - 1] === l && labels[i + 1] === l && labels[i - w] === l && labels[i + w] === l) inner[l]++;
    }
    const all = total.reduce((a, v) => a + v, 0), out = [];
    const between = (c, a, b) => {   // the distance of c from the segment a–b, against the segment's length (plain RGB)
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
      if (!l2) return Infinity;
      const u = (ab[0] * ac[0] + ab[1] * ac[1] + ab[2] * ac[2]) / l2;
      if (u < 0.1 || u > 0.9) return Infinity;
      return Math.hypot(ac[0] - ab[0] * u, ac[1] - ab[1] * u, ac[2] - ab[2] * u) / Math.sqrt(l2);
    };
    for (let c = 0; c < k; c++) {
      if (!total[c] || total[c] > all * 0.1 || inner[c] > total[c] * 0.2) continue;
      let blend = false;
      for (let a = 0; a < k && !blend; a++) for (let b = a + 1; b < k && !blend; b++) if (a !== c && b !== c && !out.includes(a) && !out.includes(b) && between(cents[c], cents[a], cents[b]) < 0.2) blend = true;
      if (blend && k - out.length > 2) out.push(c);
    }
    return out;
  }
  function quantize(img, k, o = {}) {
    const w = img.width, h = img.height, d = img.data, n = w * h, H = histogram(img);
    const labels = new Uint8Array(n).fill(CLEAR);
    if (!H.keys.length) return { colors: [], counts: [], labels, w, h };
    const want = Math.max(1, Math.min(64, Math.round(k) || 1)), total = H.weight.reduce((a, v) => a + v, 0);
    let cents = kmeans(H, medianCut(H, want));
    cents = tidy(cents, total, o.near == null ? 300 : o.near, o.minShare == null ? 0.003 : o.minShare);
    const lut = new Uint8Array(BINS), label = () => {
      H.keys.forEach((key, i) => { lut[key] = nearest(H.mean[i], cents); });
      for (let p = 0, j = 0; p < n; p++, j += 4) if (d[j + 3] >= 128) labels[p] = lut[keyOf(d[j], d[j + 1], d[j + 2])];
    };
    label();
    const edge = o.blends === false ? [] : blends(labels, w, h, cents);
    if (edge.length) { cents = cents.filter((c, i) => !edge.includes(i)); label(); }
    const final = o.clean === false ? labels : clean(labels, w, h);
    // each colour the exact mean of the pixels that took it; colours no pixel took are dropped
    const sum = cents.map(() => [0, 0, 0, 0]);
    for (let p = 0, j = 0; p < n; p++, j += 4) { const l = final[p]; if (l === CLEAR) continue; const s = sum[l]; s[0] += d[j]; s[1] += d[j + 1]; s[2] += d[j + 2]; s[3]++; }
    const order = sum.map((s, i) => i).filter((i) => sum[i][3] > 0).sort((a, b) => sum[b][3] - sum[a][3]), map = new Uint8Array(256).fill(CLEAR);
    order.forEach((i, rank) => { map[i] = rank; });
    for (let p = 0; p < n; p++) final[p] = map[final[p]];
    return { colors: order.map((i) => sum[i].slice(0, 3).map((v) => Math.round(v / sum[i][3]))), counts: order.map((i) => sum[i][3]), labels: final, w, h };
  }
  /** The table of how much each colour (64 levels a channel) belongs to the colours inSet(i) picks, 0 … 255: its
   *  distance to the nearest colour outside the set over the sum of that and its distance to the nearest inside, so an
   *  edge pixel blended half and half reads 128. */
  function table(colors, inSet, keys) {
    const lut = new Uint8Array(262144), ins = colors.filter((c, i) => inSet(i)), outs = colors.filter((c, i) => !inSet(i));
    if (!ins.length) return lut;
    if (!outs.length) return lut.fill(255);
    const c = [0, 0, 0];
    for (const key of keys) {
      c[0] = ((key >> 12) << 2) + 2; c[1] = (((key >> 6) & 63) << 2) + 2; c[2] = ((key & 63) << 2) + 2;
      let a = Infinity, b = Infinity;
      for (const q of ins) { const v = distance(c, q); if (v < a) a = v; }
      for (const q of outs) { const v = distance(c, q); if (v < b) b = v; }
      a = Math.sqrt(a); b = Math.sqrt(b);
      lut[key] = Math.round(255 * b / (a + b || 1));
    }
    return lut;
  }
  /** How much each pixel belongs to the colours inSet(i) picks (a layer of the stack): a Uint8Array mask 0 … 255, the
   *  colour's share (table above) times the pixel's opacity. alt: { near: Uint8Array, inSet } gives the pixels marked
   *  in near another set (the background taken away: those pixels and the ones touching them read without it, so the
   *  outline against the cleared background keeps its edge pixels too). */
  /** The 64-level colour keys a picture has, each once (what table() needs to fill). */
  function keys(img) {
    const d = img.data, seen = new Uint8Array(262144), out = [];
    for (let j = 0; j < d.length; j += 4) {
      const key = ((d[j] >> 2) << 12) | ((d[j + 1] >> 2) << 6) | (d[j + 2] >> 2);
      if (!seen[key]) { seen[key] = 1; out.push(key); }
    }
    return out;
  }
  function membership(img, colors, inSet, alt, present = keys(img)) {
    const d = img.data, n = img.width * img.height, out = new Uint8Array(n), lut = table(colors, inSet, present), lut2 = alt ? table(colors, alt.inSet, present) : null;
    for (let p = 0, j = 0; p < n; p++, j += 4) {
      const key = ((d[j] >> 2) << 12) | ((d[j + 1] >> 2) << 6) | (d[j + 2] >> 2);
      out[p] = ((lut2 && alt.near[p] ? lut2[key] : lut[key]) * d[j + 3] + 127) / 255;
    }
    return out;
  }
  /** The pixels of mask and the ones touching them (8 around). */
  function grow(mask, w, h) {
    const out = new Uint8Array(mask);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) out[yy * w + xx] = 1;
      }
    }
    return out;
  }
  function border(labels, w, h) {
    const tally = new Map(), add = (l) => { if (l !== CLEAR) tally.set(l, (tally.get(l) || 0) + 1); };
    for (let x = 0; x < w; x++) { add(labels[x]); add(labels[(h - 1) * w + x]); }
    for (let y = 1; y < h - 1; y++) { add(labels[y * w]); add(labels[y * w + w - 1]); }
    let best = -1, bn = 0;
    for (const [l, c] of tally) if (c > bn) { bn = c; best = l; }
    return best;
  }
  function outside(labels, w, h, c) {
    const out = new Uint8Array(w * h), stack = [];
    const push = (i) => { if (!out[i] && labels[i] === c) { out[i] = 1; stack.push(i); } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (stack.length) {
      const i = stack.pop(), x = i % w;
      if (x > 0) push(i - 1);
      if (x < w - 1) push(i + 1);
      if (i >= w) push(i - w);
      if (i < (h - 1) * w) push(i + w);
    }
    return out;
  }

  return { quantize, membership, keys, grow, border, outside, distance, CLEAR };
});
