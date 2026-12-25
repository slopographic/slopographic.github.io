/* SlopTrace, the pictures: RGBA pixels in, one-bit bitmaps out. Pure (no DOM), so Node tests load it (module.exports); a
 * page or a worker gets window.SlopTrace.bitmap. A picture is { data: RGBA bytes, width, height } (an ImageData or the
 * same shape); a bitmap is { w, h, data: Uint8Array of 0 and 1 } (1 = ink), row by row from the top.
 *   gray(img) → Uint8Array            the luminance of each pixel, laid on white paper where it is transparent
 *   otsu(gray) → level                Otsu's threshold: the level that splits the histogram into the two tightest classes
 *   threshold(img, { level, invert, alpha }) → { bitmap, level }   ink where darker than level (lighter with invert);
 *                                      level null: Otsu. alpha: true counts opaque pixels as ink (a logo on a transparent
 *                                      background), whatever their colour
 *   resample(channel, w, h, scale) → { data, w, h }   one channel scaled: bilinear up, box means down
 *   cut(channel, level, invert) → bitmap   ink below level;  alpha(img) → the alpha channel
 *   create(w, h), get(bm, x, y), copy(bm), count(bm)   the bitmap helpers (outside the picture reads as paper) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTrace = root.SlopTrace || {}).bitmap = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const create = (w, h) => ({ w, h, data: new Uint8Array(w * h) });
  const get = (bm, x, y) => (x >= 0 && y >= 0 && x < bm.w && y < bm.h ? bm.data[y * bm.w + x] : 0);
  const copy = (bm) => ({ w: bm.w, h: bm.h, data: new Uint8Array(bm.data) });
  function count(bm) { let n = 0; for (let i = 0; i < bm.data.length; i++) n += bm.data[i]; return n; }

  function gray(img) {
    const d = img.data, n = img.width * img.height, out = new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const a = d[j + 3] / 255, lum = 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2];
      out[i] = Math.round(255 - (255 - lum) * a);
    }
    return out;
  }
  function otsu(g) {
    const hist = new Float64Array(256);
    for (let i = 0; i < g.length; i++) hist[g[i]]++;
    let sum = 0;
    for (let i = 0; i < 256; i++) sum += i * hist[i];
    let wB = 0, sumB = 0, best = -1, level = 128;
    for (let i = 0; i < 255; i++) {
      wB += hist[i];
      if (!wB) continue;
      const wF = g.length - wB;
      if (!wF) break;
      sumB += i * hist[i];
      const mB = sumB / wB, mF = (sum - sumB) / wF, between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; level = i + 1; }
    }
    return level;
  }
  /** True when the picture has transparent pixels to speak of (a logo cut out): 1% or more below half opacity. */
  function hasAlpha(img) {
    const d = img.data, n = img.width * img.height;
    let clear = 0;
    for (let j = 3; j < d.length; j += 4) if (d[j] < 128) clear++;
    return clear >= n * 0.01;
  }
  function threshold(img, o = {}) {
    const n = img.width * img.height, bm = create(img.width, img.height);
    if (o.alpha) {
      const d = img.data;
      for (let i = 0, j = 3; i < n; i++, j += 4) bm.data[i] = (d[j] >= 128) !== !!o.invert ? 1 : 0;
      return { bitmap: bm, level: null };
    }
    const g = gray(img), level = o.level == null ? otsu(g) : Math.max(0, Math.min(256, Math.round(o.level)));
    if (o.invert) for (let i = 0; i < n; i++) bm.data[i] = g[i] >= level ? 1 : 0;
    else for (let i = 0; i < n; i++) bm.data[i] = g[i] < level ? 1 : 0;
    return { bitmap: bm, level };
  }

  /** One channel (grey levels, or a mask of 0 and 255) w × h at scale: bilinear when it grows, the mean of each source
   *  box when it shrinks. Returns { data: Float32Array, w, h }, the new size round(w · scale) × round(h · scale). */
  function resample(src, sw, sh, scale) {
    const w = Math.max(1, Math.round(sw * scale)), h = Math.max(1, Math.round(sh * scale)), out = new Float32Array(w * h);
    if (w === sw && h === sh) { out.set(src); return { data: out, w, h }; }
    const fx = sw / w, fy = sh / h;
    if (w > sw) {
      for (let y = 0; y < h; y++) {
        const v = Math.max(0, Math.min(sh - 1, (y + 0.5) * fy - 0.5)), y0 = Math.floor(v), y1 = Math.min(sh - 1, y0 + 1), ty = v - y0;
        for (let x = 0; x < w; x++) {
          const u = Math.max(0, Math.min(sw - 1, (x + 0.5) * fx - 0.5)), x0 = Math.floor(u), x1 = Math.min(sw - 1, x0 + 1), tx = u - x0;
          const top = src[y0 * sw + x0] * (1 - tx) + src[y0 * sw + x1] * tx, bot = src[y1 * sw + x0] * (1 - tx) + src[y1 * sw + x1] * tx;
          out[y * w + x] = top * (1 - ty) + bot * ty;
        }
      }
      return { data: out, w, h };
    }
    for (let y = 0; y < h; y++) {
      const ya = y * fy, yb = ya + fy;
      for (let x = 0; x < w; x++) {
        const xa = x * fx, xb = xa + fx;
        let sum = 0, area = 0;
        for (let sy = Math.floor(ya); sy < Math.min(sh, Math.ceil(yb)); sy++) {
          const wy = Math.min(yb, sy + 1) - Math.max(ya, sy);
          for (let sx = Math.floor(xa); sx < Math.min(sw, Math.ceil(xb)); sx++) {
            const wgt = wy * (Math.min(xb, sx + 1) - Math.max(xa, sx));
            sum += src[sy * sw + sx] * wgt; area += wgt;
          }
        }
        out[y * w + x] = area ? sum / area : 0;
      }
    }
    return { data: out, w, h };
  }
  /** A channel as a bitmap: ink where the value is below level (at or above it with invert). */
  function cut(ch, level, invert) {
    const bm = create(ch.w, ch.h), d = ch.data;
    if (invert) for (let i = 0; i < d.length; i++) bm.data[i] = d[i] >= level ? 1 : 0;
    else for (let i = 0; i < d.length; i++) bm.data[i] = d[i] < level ? 1 : 0;
    return bm;
  }
  /** The alpha channel of a picture (0 clear … 255 opaque). */
  function alpha(img) {
    const n = img.width * img.height, out = new Uint8Array(n), d = img.data;
    for (let i = 0, j = 3; i < n; i++, j += 4) out[i] = d[j];
    return out;
  }

  return { create, get, copy, count, gray, otsu, hasAlpha, threshold, resample, cut, alpha };
});
