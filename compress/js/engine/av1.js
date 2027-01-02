/* Slop Compress: AVIF where the canvas cannot write it, with the browser's AV1 video encoder (WebCodecs). The picture
 * is turned into YUV here (BT.601, full range, 4:2:0: the values the AVIF's colr box then states, so every decoder shows
 * the same colours), one key frame is encoded at a quantizer from the quality (100 → 0, 1 → 62), and core/avif.js puts
 * it in an AVIF file; a see-through picture adds its alpha as a second frame. Whether this works is not assumed: the
 * first use encodes a small odd-sized picture with see-through corners and decodes it again, and AVIF (or its alpha) is
 * offered only when the colours and the corners come back. Classic script; sets SlopCompress.av1:
 *   supported() -> Promise<boolean>   (sets alpha: whether see-through AVIF comes back right)
 *   encode(canvas, quality 1–100, { alpha }) -> Promise<Blob> */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const CS = { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'smpte170m', fullRange: true };
  const NCLX = { cp: 1, tc: 13, mc: 6, full: 1 };
  // AV1 levels (Annex A): [max picture size, max width, max height, seq_level_idx]
  const LEVELS = [[147456, 2048, 1152, 0], [278784, 2816, 1584, 1], [665856, 4352, 2448, 4], [1065024, 5504, 3096, 5], [2359296, 6144, 3456, 8], [8912896, 8192, 4352, 12], [35651584, 16384, 8704, 16]];
  const level = (w, h) => { const l = LEVELS.find(([px, mw, mh]) => w * h <= px && w <= mw && h <= mh); return String(l ? l[3] : 31).padStart(2, '0'); };
  const codec = (w, h) => 'av01.0.' + level(w, h) + 'M.08';
  let probe = null;

  /** The I420 planes of RGBA pixels (alpha: the alpha as Y, mid grey chroma), padded to even sides by repeating the edge. */
  function planes(px, w, h, alpha) {
    const W = w + (w & 1), H = h + (h & 1), cw = W >> 1, ch = H >> 1, out = new Uint8Array(W * H + 2 * cw * ch);
    const at = (x, y) => (Math.min(y, h - 1) * w + Math.min(x, w - 1)) * 4;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = at(x, y);
      out[y * W + x] = alpha ? px[i + 3] : Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    }
    const u0 = W * H, v0 = u0 + cw * ch;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      if (alpha) { out[u0 + y * cw + x] = out[v0 + y * cw + x] = 128; continue; }
      let r = 0, gg = 0, b = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = at(x * 2 + dx, y * 2 + dy); r += px[i]; gg += px[i + 1]; b += px[i + 2]; }
      r /= 4; gg /= 4; b /= 4;
      out[u0 + y * cw + x] = Math.max(0, Math.min(255, Math.round(-0.168736 * r - 0.331264 * gg + 0.5 * b + 128)));
      out[v0 + y * cw + x] = Math.max(0, Math.min(255, Math.round(0.5 * r - 0.418688 * gg - 0.081312 * b + 128)));
    }
    return { data: out, W, H };
  }
  /** One key frame of AV1: the bytes of its chunk. */
  function frame(p, w, h, quantizer) {
    return new Promise((resolve, reject) => {
      const parts = [];
      let enc;
      try {
        enc = new VideoEncoder({ output: (chunk) => { const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); parts.push(b); }, error: reject });
        enc.configure({ codec: codec(w, h), width: w, height: h, bitrateMode: 'quantizer', latencyMode: 'quality' });
        const vf = new VideoFrame(p.data, { format: 'I420', codedWidth: p.W, codedHeight: p.H, visibleRect: { x: 0, y: 0, width: w, height: h }, timestamp: 0, colorSpace: CS });
        enc.encode(vf, { keyFrame: true, av1: { quantizer } });
        vf.close();
      } catch (e) { reject(e); return; }
      enc.flush().then(() => { enc.close(); resolve(S.png.concat(parts)); }, (e) => { try { enc.close(); } catch (x) { /* closed already */ } reject(e); });
    });
  }
  async function encode(cv, quality, o = {}) {
    const w = cv.width, h = cv.height, px = cv.getContext('2d').getImageData(0, 0, w, h).data;
    const q = Math.max(0, Math.min(63, Math.round((100 - quality) * 0.63)));
    let see = false;
    if (o.alpha && S.av1.alpha) for (let i = 3; i < px.length; i += 4) if (px[i] < 255) { see = true; break; }
    const colour = S.avif.item(await frame(planes(px, w, h, false), w, h, q));
    const alpha = see ? S.avif.item(await frame(planes(px, w, h, true), w, h, Math.max(0, q - 10))) : null;
    return new Blob([S.avif.mux({ w, h, colour, alpha, nclx: NCLX })], { type: 'image/avif' });
  }

  /** A 33 × 17 picture: red, green and blue bands, a see-through top left corner. */
  function sample() {
    const c = S.decode.canvas(33, 17), x = c.getContext('2d');
    [['#e01010', 0], ['#10c020', 11], ['#1030e0', 22]].forEach(([col, at]) => { x.fillStyle = col; x.fillRect(at, 0, 11, 17); });
    x.clearRect(0, 0, 6, 6);
    return c;
  }
  async function roundTrip(alpha) {
    const blob = await encode(sample(), 92, { alpha });
    const bmp = await createImageBitmap(blob), c = S.decode.canvas(33, 17), x = c.getContext('2d', { willReadFrequently: true });
    if (bmp.width !== 33 || bmp.height !== 17) return false;
    x.drawImage(bmp, 0, 0);
    const px = (X, Y) => x.getImageData(X, Y, 1, 1).data, near = (p, r, gg, b) => Math.abs(p[0] - r) + Math.abs(p[1] - gg) + Math.abs(p[2] - b) < 60;
    const bands = near(px(5, 12), 224, 16, 16) && near(px(16, 8), 16, 192, 32) && near(px(27, 8), 16, 48, 224);
    return alpha ? bands && px(1, 1)[3] < 40 && px(16, 12)[3] > 215 : bands;
  }
  function supported() {
    if (!probe) probe = (async () => {
      if (typeof g.VideoEncoder === 'undefined' || typeof g.VideoFrame === 'undefined' || typeof g.createImageBitmap === 'undefined') return false;
      try {
        const c = await g.VideoEncoder.isConfigSupported({ codec: codec(64, 64), width: 64, height: 64, bitrateMode: 'quantizer' });
        if (!c || !c.supported) return false;
        S.av1.alpha = true;
        if (await roundTrip(true).catch(() => false)) return true;
        S.av1.alpha = false;
        return await roundTrip(false).catch(() => false);
      } catch (e) { return false; }
    })();
    return probe;
  }

  S.av1 = { supported, encode, alpha: false, codec, planes };
})(window);
