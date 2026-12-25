/* Slop Compress core: the PNG writer. A lossless re-encode writes the pixels in the smallest colour type that holds them
 * exactly: a palette when the picture has 256 colours or fewer (1, 2, 4 or 8 bits a pixel), grey, grey with alpha, RGB
 * or RGBA; the colour of a fully see-through pixel is never seen, so it is set to black (it compresses better). Each row
 * gets the filter that leaves the least to compress (the smallest sum of absolute differences), and the zlib stream is
 * the platform's CompressionStream. A palette picture from quant.js is written the same way (its see-through colours
 * first, so tRNS stays short). eXIf carries the metadata the person kept (meta.js). Pure: no DOM; runs in the page, in
 * the worker (engine/worker.js) and in Node (tests/node/compress-png.test.mjs). Classic script; sets SlopCompress.png:
 *   encode(rgba, w, h, { exif }) -> Promise<Uint8Array>                  lossless, in the smallest colour type
 *   encodeIndexed(idx, palette, w, h, { exif }) -> Promise<Uint8Array>   palette: [[r, g, b, a], …], idx: one per pixel
 *   analyse(rgba) -> { opaque, grey, colours }                           colours: the count, or 257 for "more than 256"
 *   chunks(u8) -> [{ type, start, end, data }]                           a PNG's chunks (meta.js and the tests read them)
 *   crc32(u8), chunk(type, data), deflate(u8) */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const SIG = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8, c = 0xffffffff) { for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return c; }
  const ascii = (s) => Uint8Array.from(s, (ch) => ch.charCodeAt(0));

  /** One chunk: length, type, data, CRC of type and data. */
  function chunk(type, data) {
    const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    out.set(ascii(type), 4);
    out.set(data, 8);
    dv.setUint32(8 + data.length, (crc32(data, crc32(out.subarray(4, 8))) ^ 0xffffffff) >>> 0);
    return out;
  }
  function concat(parts) {
    let n = 0; for (const p of parts) n += p.length;
    const out = new Uint8Array(n); let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  /** zlib (RFC 1950) bytes of u8, as PNG's IDAT wants them, from the platform's compressor. */
  async function deflate(u8) {
    const stream = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  /** Opaque, grey, and how many colours (a see-through pixel counts as one colour, whatever its RGB). */
  function analyse(rgba) {
    let opaque = true, grey = true;
    const seen = new Map();
    for (let i = 0; i < rgba.length; i += 4) {
      const a = rgba[i + 3];
      if (a !== 255) opaque = false;
      if (a && (rgba[i] !== rgba[i + 1] || rgba[i] !== rgba[i + 2])) grey = false;
      if (seen.size <= 256) {
        const key = a ? ((rgba[i] << 24) | (rgba[i + 1] << 16) | (rgba[i + 2] << 8) | a) >>> 0 : 0;
        seen.set(key, (seen.get(key) || 0) + 1);
      }
    }
    return { opaque, grey, colours: seen.size > 256 ? 257 : seen.size, seen };
  }

  /** The filtered scanlines of raw rows (rowBytes each, bpp bytes a pixel): filter 0 for every row, or for each row the
   *  filter (0 None, 1 Sub, 2 Up, 3 Average, 4 Paeth) with the smallest sum of absolute differences. */
  function filterRows(raw, rowBytes, h, bpp, adaptive) {
    const out = new Uint8Array(h * (rowBytes + 1));
    const cand = adaptive ? [0, 1, 2, 3, 4].map(() => new Uint8Array(rowBytes)) : null;
    const zero = new Uint8Array(rowBytes);
    for (let y = 0; y < h; y++) {
      const cur = raw.subarray(y * rowBytes, (y + 1) * rowBytes), up = y ? raw.subarray((y - 1) * rowBytes, y * rowBytes) : zero;
      const at = y * (rowBytes + 1);
      if (!adaptive) { out[at] = 0; out.set(cur, at + 1); continue; }
      let best = 0, bestSum = Infinity;
      for (let f = 0; f < 5; f++) {
        const c = cand[f];
        let sum = 0;
        for (let i = 0; i < rowBytes; i++) {
          const left = i >= bpp ? cur[i - bpp] : 0, u = up[i], ul = i >= bpp ? up[i - bpp] : 0;
          let pred = 0;
          if (f === 1) pred = left;
          else if (f === 2) pred = u;
          else if (f === 3) pred = (left + u) >> 1;
          else if (f === 4) { const p = left + u - ul, pa = Math.abs(p - left), pb = Math.abs(p - u), pc = Math.abs(p - ul); pred = pa <= pb && pa <= pc ? left : pb <= pc ? u : ul; }
          const v = (cur[i] - pred) & 255;
          c[i] = v;
          sum += v < 128 ? v : 256 - v;
          if (sum >= bestSum) break;
        }
        if (sum < bestSum) { bestSum = sum; best = f; }
      }
      out[at] = best;
      if (best === 0) out.set(cur, at + 1);
      else {   // the candidate rows stop early once they lose, so the winner is filtered again in full
        const c = cand[best];
        for (let i = 0; i < rowBytes; i++) {
          const left = i >= bpp ? cur[i - bpp] : 0, u = up[i], ul = i >= bpp ? up[i - bpp] : 0;
          let pred = left;
          if (best === 2) pred = u;
          else if (best === 3) pred = (left + u) >> 1;
          else if (best === 4) { const p = left + u - ul, pa = Math.abs(p - left), pb = Math.abs(p - u), pc = Math.abs(p - ul); pred = pa <= pb && pa <= pc ? left : pb <= pc ? u : ul; }
          c[i] = (cur[i] - pred) & 255;
        }
        out.set(c, at + 1);
      }
    }
    return out;
  }

  function ihdr(w, h, depth, type) {
    const d = new Uint8Array(13), dv = new DataView(d.buffer);
    dv.setUint32(0, w); dv.setUint32(4, h);
    d[8] = depth; d[9] = type;   // compression, filter and interlace: 0
    return chunk('IHDR', d);
  }
  async function file(w, h, depth, type, filtered, extra, exif) {
    const parts = [SIG, ihdr(w, h, depth, type), ...extra];
    if (exif && exif.length) parts.push(chunk('eXIf', exif));
    parts.push(chunk('IDAT', await deflate(filtered)), chunk('IEND', new Uint8Array(0)));
    return concat(parts);
  }

  /** Indices packed at 1, 2, 4 or 8 bits a pixel, row by row. */
  function pack(idx, w, h, depth) {
    const rowBytes = Math.ceil((w * depth) / 8), out = new Uint8Array(rowBytes * h), per = 8 / depth;
    for (let y = 0; y < h; y++) {
      const row = y * rowBytes;
      for (let x = 0; x < w; x++) {
        const v = idx[y * w + x];
        if (depth === 8) out[row + x] = v;
        else out[row + ((x / per) | 0)] |= v << (8 - depth * (1 + (x % per)));
      }
    }
    return { raw: out, rowBytes };
  }
  /** A palette picture. The see-through colours go first (tRNS lists only those); unused entries are dropped. */
  async function encodeIndexed(idx, palette, w, h, o = {}) {
    const used = new Uint8Array(palette.length);
    for (let i = 0; i < idx.length; i++) used[idx[i]] = 1;
    const order = palette.map((c, i) => i).filter((i) => used[i]).sort((a, b) => (palette[a][3] === 255) - (palette[b][3] === 255) || a - b);
    const map = new Uint8Array(palette.length);
    order.forEach((old, i) => { map[old] = i; });
    const re = new Uint8Array(idx.length);
    for (let i = 0; i < idx.length; i++) re[i] = map[idx[i]];
    const n = Math.max(1, order.length), depth = n <= 2 ? 1 : n <= 4 ? 2 : n <= 16 ? 4 : 8;
    const plte = new Uint8Array(order.length * 3 || 3), alphas = [];
    order.forEach((old, i) => { const c = palette[old]; plte.set([c[0], c[1], c[2]], i * 3); if (c[3] !== 255) alphas.push(c[3]); });
    const extra = [chunk('PLTE', plte)];
    if (alphas.length) extra.push(chunk('tRNS', Uint8Array.from(alphas)));
    const { raw, rowBytes } = pack(re, w, h, depth);
    // a palette's indices are not smooth: no filter usually wins; Sub/Up still help a big flat picture, so both are tried
    const [a, b] = await Promise.all([file(w, h, depth, 3, filterRows(raw, rowBytes, h, 1, false), extra, o.exif),
      depth === 8 ? file(w, h, depth, 3, filterRows(raw, rowBytes, h, 1, true), extra, o.exif) : null]);
    return b && b.length < a.length ? b : a;
  }

  /** Lossless: the pixels in the smallest exact form, palette and truecolour both tried when both can hold them. */
  async function encode(rgba, w, h, o = {}) {
    const info = analyse(rgba), tries = [];
    if (info.colours <= 256) {
      const keys = [...info.seen.keys()], at = new Map(keys.map((k, i) => [k, i]));
      const palette = keys.map((k) => [k >>> 24, (k >>> 16) & 255, (k >>> 8) & 255, k & 255]);
      const idx = new Uint8Array(w * h);
      for (let p = 0, i = 0; i < rgba.length; i += 4, p++) {
        const a = rgba[i + 3];
        idx[p] = at.get(a ? ((rgba[i] << 24) | (rgba[i + 1] << 16) | (rgba[i + 2] << 8) | a) >>> 0 : 0);
      }
      tries.push(encodeIndexed(idx, palette, w, h, o));
    }
    if (info.colours > 16 || !tries.length) {
      const type = info.grey ? (info.opaque ? 0 : 4) : info.opaque ? 2 : 6, bpp = [1, 0, 3, 0, 2, 0, 4][type];
      const raw = new Uint8Array(w * h * bpp);
      for (let p = 0, i = 0; i < rgba.length; i += 4, p += bpp) {
        const a = rgba[i + 3], r = a ? rgba[i] : 0, gr = a ? rgba[i + 1] : 0, b = a ? rgba[i + 2] : 0;
        if (type === 0) raw[p] = r;
        else if (type === 4) { raw[p] = r; raw[p + 1] = a; }
        else if (type === 2) { raw[p] = r; raw[p + 1] = gr; raw[p + 2] = b; }
        else { raw[p] = r; raw[p + 1] = gr; raw[p + 2] = b; raw[p + 3] = a; }
      }
      tries.push(file(w, h, 8, type, filterRows(raw, w * bpp, h, bpp, true), [], o.exif));
    }
    const outs = await Promise.all(tries);
    return outs.reduce((a, b) => (b.length < a.length ? b : a));
  }

  /** The chunks of a PNG file: [{ type, start, end, data }] (start and end of the whole chunk). */
  function chunks(u8) {
    const out = [];
    if (u8.length < 8 || SIG.some((b, i) => u8[i] !== b)) return out;
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    for (let p = 8; p + 12 <= u8.length;) {
      const n = dv.getUint32(p), type = String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]), end = p + 12 + n;
      if (end > u8.length) break;
      out.push({ type, start: p, end, data: u8.subarray(p + 8, p + 8 + n) });
      p = end;
      if (type === 'IEND') break;
    }
    return out;
  }

  S.png = { encode, encodeIndexed, analyse, chunks, chunk, crc32: (u8) => (crc32(u8) ^ 0xffffffff) >>> 0, deflate, concat, filterRows };
})(typeof window !== 'undefined' ? window : globalThis);
