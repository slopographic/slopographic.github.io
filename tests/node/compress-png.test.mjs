// Slop Compress: the PNG writer (lossless in the smallest colour type, palettes, filters, eXIf) and the quantiser (lossy
// PNG: median cut, k-means, dithering), read back pixel by pixel with an independent reader (inflate and unfilter).
// Covers: compress/js/core/png.js, compress/js/core/quant.js
// Run: node --test tests/node/compress-png.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { S, readPng, gradient, blocks } from './compress-env.mjs';

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
/** The pixels, with every fully see-through pixel's colour set to black (the writer may do that: it is never seen). */
const seen = (px) => { const o = px.slice(); for (let i = 0; i < o.length; i += 4) if (!o[i + 3]) o[i] = o[i + 1] = o[i + 2] = 0; return o; };

test('every chunk has the right CRC and the file starts with the signature', async () => {
  const u8 = await S.png.encode(gradient(40, 30), 40, 30);
  assert.deepEqual([...u8.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const ch = S.png.chunks(u8);
  assert.deepEqual(ch.map((c) => c.type), ['IHDR', 'IDAT', 'IEND']);
  for (const c of ch) {
    const want = new DataView(u8.buffer, u8.byteOffset + c.end - 4, 4).getUint32(0);
    assert.equal(S.png.crc32(u8.subarray(c.start + 4, c.end - 4)), want, c.type + ' CRC');
  }
});

test('lossless: a photo-like picture comes back exactly, as RGB when opaque and RGBA when not', async () => {
  for (const alpha of [false, true]) {
    const px = gradient(64, 48, alpha), u8 = await S.png.encode(px, 64, 48), r = readPng(u8);
    assert.equal(r.type, alpha ? 6 : 2);
    assert.ok(same(r.rgba, seen(px)), 'pixels round-trip (alpha ' + alpha + ')');
  }
});

test('lossless: few colours become a palette of 1, 2, 4 or 8 bits; grey becomes grey', async () => {
  const two = blocks(33, 17, [[0, 0, 0, 255], [255, 255, 255, 255]]);
  let r = readPng(await S.png.encode(two, 33, 17));
  assert.equal(r.type, 3); assert.equal(r.depth, 1); assert.ok(same(r.rgba, two));
  const five = blocks(40, 24, [[10, 20, 30, 255], [200, 0, 0, 255], [0, 200, 0, 255], [0, 0, 200, 255], [255, 255, 0, 128]]);
  r = readPng(await S.png.encode(five, 40, 24));
  assert.equal(r.type, 3); assert.equal(r.depth, 4); assert.ok(same(r.rgba, five));
  assert.equal(r.chunks.find((c) => c.type === 'tRNS').data.length, 1, 'only the see-through entry is in tRNS (it comes first)');
  const grey = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++) grey.set([i % 251, i % 251, i % 251, 255], i * 4);
  r = readPng(await S.png.encode(grey, 64, 64));
  assert.ok(r.type === 0 || r.type === 3, 'grey or a palette, never RGB'); assert.ok(same(r.rgba, grey));
});

test('lossless: see-through pixels keep their alpha, their hidden colour is dropped', async () => {
  const px = gradient(30, 20, true);
  for (let i = 0; i < px.length; i += 4) if (!px[i + 3]) { px[i] = 77; px[i + 1] = 1; px[i + 2] = 200; }
  const r = readPng(await S.png.encode(px, 30, 20));
  assert.ok(same(r.rgba, seen(px)));
});

test('lossless re-encode is smaller than the raw pixels and a flat picture much smaller', async () => {
  const flat = blocks(256, 256, [[240, 240, 240, 255], [30, 120, 220, 255], [20, 20, 20, 255]]);
  const u8 = await S.png.encode(flat, 256, 256);
  assert.ok(u8.length < 256 * 256 * 4 / 50, 'flat: ' + u8.length + ' bytes');
});

test('eXIf comes before the picture data', async () => {
  const exif = Uint8Array.of(0x49, 0x49, 42, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  const types = S.png.chunks(await S.png.encode(gradient(8, 8), 8, 8, { exif })).map((c) => c.type);
  assert.ok(types.indexOf('eXIf') > 0 && types.indexOf('eXIf') < types.indexOf('IDAT'), types.join(' '));
});

test('quantise: a picture with fewer colours than asked comes back exactly', () => {
  const cols = [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [250, 250, 250, 255], [0, 0, 0, 0]];
  const px = blocks(48, 32, cols), q = S.quant.quantise(px, 48, 32, { colours: 16, dither: 0 });
  assert.ok(q.palette.length <= 16);
  const out = new Uint8Array(px.length);
  q.idx.forEach((k, i) => out.set(q.palette[k], i * 4));
  assert.ok(same(out, px), 'every block keeps its colour, the see-through one too');
});

test('quantise: a gradient to 16 colours stays close, dithering keeps the average colour', () => {
  const w = 96, h = 64, px = gradient(w, h);
  const plain = S.quant.quantise(px, w, h, { colours: 16, dither: 0 }), dith = S.quant.quantise(px, w, h, { colours: 16, dither: 1 });
  assert.ok(plain.palette.length <= 16 && dith.palette.length <= 16);
  const more = S.quant.quantise(px, w, h, { colours: 128, dither: 0 }), e16 = S.quant.error(px, plain.palette, plain.idx), e128 = S.quant.error(px, more.palette, more.idx);
  assert.ok(e16 < 900 && e128 < e16 / 4, `mean squared error: 16 colours ${e16}, 128 colours ${e128}`);
  const mean = (q) => { let s = 0; q.idx.forEach((k, i) => { s += q.palette[k][0] - px[i * 4]; }); return Math.abs(s / q.idx.length); };
  assert.ok(mean(dith) <= mean(plain) + 0.5, 'dithered drift ' + mean(dith) + ' vs plain ' + mean(plain));
});

test('quantise: see-through pixels share one entry and are never dithered into', () => {
  const w = 40, h = 30, px = gradient(w, h, true), q = S.quant.quantise(px, w, h, { colours: 8, dither: 1 });
  const clear = q.palette.findIndex((c) => c[3] === 0);
  assert.ok(clear >= 0, 'a see-through entry');
  q.idx.forEach((k, i) => { if (!px[i * 4 + 3]) assert.equal(k, clear); else assert.notEqual(q.palette[k][3], 0); });
});

test('lossy PNG end to end: fewer colours, much smaller, every pixel a palette colour', async () => {
  const w = 160, h = 120, px = gradient(w, h, true, 12);
  const lossless = await S.png.encode(px, w, h), q = S.quant.quantise(px, w, h, { colours: 64 });
  const u8 = await S.png.encodeIndexed(q.idx, q.palette, w, h), r = readPng(u8);
  assert.equal(r.type, 3);
  assert.ok(u8.length < lossless.length * 0.8, `lossy ${u8.length} vs lossless ${lossless.length}`);
  const pal = new Set(q.palette.map((c) => c.join()));
  for (let i = 0; i < w * h; i++) assert.ok(pal.has([...r.rgba.subarray(i * 4, i * 4 + 4)].join()));
});

test('the histogram counts a very colourful picture with fewer bits and stays small', () => {
  const w = 512, h = 512, px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) px.set([i & 255, (i >> 8) & 255, (i * 29 + (i >> 5)) & 255, 255], i * 4);
  const H = S.quant.histogram(px);
  assert.ok(H.n > 256 && H.n <= 1 << 20, H.n + ' entries');
  assert.equal(S.quant.palette(H, 32).length, 32);
});
