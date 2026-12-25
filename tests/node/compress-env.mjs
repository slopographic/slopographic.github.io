// Slop Compress' pure modules for the Node tests: SlopClean's core (clean/js/core, the metadata parsers it reuses), then
// compress/js/core/*.js, run as classic scripts in this process (they set globalThis.SlopCompress), as the page and the
// worker load them; tests/clean/fixtures.js builds metadata-laden files. Also a small PNG reader (inflate and unfilter)
// so the tests can check every pixel the writer wrote.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
globalThis.window = globalThis;
const run = (rel) => vm.runInThisContext(readFileSync(path.join(ROOT, rel), 'utf8'), { filename: rel });
for (const f of ['bytes', 'tags', 'tiff', 'xmp', 'jpeg', 'png', 'webp', 'index']) run(`clean/js/core/${f}.js`);
for (const f of ['png', 'quant', 'settings', 'size', 'meta', 'avif']) run(`compress/js/core/${f}.js`);
run('tests/clean/fixtures.js');
export const S = globalThis.SlopCompress, CL = globalThis.SlopClean, FX = globalThis.CleanFixtures;

/** Decodes a PNG the writer made: { w, h, type, depth, rgba, palette, chunks } (no interlace, 8 bits or a palette). */
export function readPng(u8) {
  const ch = S.png.chunks(u8), head = ch[0].data, dv = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const w = dv.getUint32(0), h = dv.getUint32(4), depth = head[8], type = head[9];
  const plte = ch.find((c) => c.type === 'PLTE'), trns = ch.find((c) => c.type === 'tRNS');
  const raw = zlib.inflateSync(Buffer.concat(ch.filter((c) => c.type === 'IDAT').map((c) => Buffer.from(c.data))));
  const ch0 = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], bpp = Math.max(1, (ch0 * depth) >> 3), rowBytes = Math.ceil((w * ch0 * depth) / 8);
  const out = new Uint8Array(rowBytes * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (rowBytes + 1)], src = raw.subarray(y * (rowBytes + 1) + 1, (y + 1) * (rowBytes + 1));
    for (let i = 0; i < rowBytes; i++) {
      const a = i >= bpp ? out[y * rowBytes + i - bpp] : 0, b = y ? out[(y - 1) * rowBytes + i] : 0, c = y && i >= bpp ? out[(y - 1) * rowBytes + i - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      out[y * rowBytes + i] = (src[i] + pred) & 255;
    }
  }
  const rgba = new Uint8Array(w * h * 4), palette = [];
  if (plte) for (let i = 0; i < plte.data.length / 3; i++) palette.push([plte.data[i * 3], plte.data[i * 3 + 1], plte.data[i * 3 + 2], trns && i < trns.data.length ? trns.data[i] : 255]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, row = y * rowBytes;
    let px;
    if (type === 3) { const per = 8 / depth, byte = out[row + Math.floor(x / per)], v = (byte >> (8 - depth * (1 + (x % per)))) & ((1 << depth) - 1); px = palette[v]; }
    else if (type === 0) { const v = out[row + x]; px = [v, v, v, 255]; }
    else if (type === 4) { const v = out[row + x * 2]; px = [v, v, v, out[row + x * 2 + 1]]; }
    else if (type === 2) px = [out[row + x * 3], out[row + x * 3 + 1], out[row + x * 3 + 2], 255];
    else px = [out[row + x * 4], out[row + x * 4 + 1], out[row + x * 4 + 2], out[row + x * 4 + 3]];
    rgba.set(px, o);
  }
  return { w, h, type, depth, rgba, palette, chunks: ch };
}

/** A test picture: a smooth gradient (noise: ± that much grain, like a photo) with a soft see-through edge (alpha: true) or opaque. */
export function gradient(w, h, alpha = false, noise = 0) {
  const px = new Uint8Array(w * h * 4);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise;
  const c = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    px[o] = c((x / (w - 1)) * 255 + rnd()); px[o + 1] = c((y / (h - 1)) * 255 + rnd()); px[o + 2] = c(128 + Math.sin(x / 5) * 60 + rnd());
    px[o + 3] = alpha ? c(255 - (x - w * 0.6) * 30) : 255;
  }
  return px;
}
/** A flat picture of a few colours (a chart or a screenshot), one colour per block. */
export function blocks(w, h, colours) {
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(colours[(Math.floor(x / 8) + Math.floor(y / 8)) % colours.length], (y * w + x) * 4);
  return px;
}
