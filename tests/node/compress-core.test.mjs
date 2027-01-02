// Slop Compress: the settings (normalised, the type each picture is written as, the signature that decides when a result
// is out of date, output names) and sizes (resize on the way, file sizes in words, the search that fits a file size).
// Covers: compress/js/core/settings.js, compress/js/core/size.js
// Run: node --test tests/node/compress-core.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { S } from './compress-env.mjs';

const ST = S.settings, SZ = S.size;

test('normalize fills in the defaults and keeps every value in range', () => {
  assert.deepEqual(ST.normalize({}), { ...ST.DEFAULTS });
  const s = ST.normalize({ format: 'gif', quality: 500, colours: 1, dither: -4, resize: 'huge', scale: 300, meta: 'some', bg: 'red', target: 'x', smaller: 0 });
  assert.equal(s.format, 'auto'); assert.equal(s.quality, 100); assert.equal(s.colours, 2); assert.equal(s.dither, 0);
  assert.equal(s.resize, 'none'); assert.equal(s.scale, 100); assert.equal(s.meta, 'strip'); assert.equal(s.bg, '#ffffff');
  assert.equal(s.target, 200); assert.equal(s.smaller, true, 'only false turns it off');
  assert.equal(ST.normalize({ smaller: false }).smaller, false);
  assert.equal(ST.normalize({ bg: '#AABBCC' }).bg, '#aabbcc');
});

test('auto keeps each picture\'s type where the browser can write it', () => {
  const s = ST.normalize({}), all = { webp: true, avif: true }, none = {};
  assert.equal(ST.outFormat(s, 'image/jpeg', all, false), 'jpeg');
  assert.equal(ST.outFormat(s, 'image/png', all, true), 'png');
  assert.equal(ST.outFormat(s, 'image/webp', all, true), 'webp');
  assert.equal(ST.outFormat(s, 'image/webp', none, true), 'png', 'no WebP writer: a see-through WebP becomes PNG');
  assert.equal(ST.outFormat(s, 'image/webp', none, false), 'jpeg');
  assert.equal(ST.outFormat(s, 'image/avif', { webp: true }, false), 'webp');
  assert.equal(ST.outFormat(s, 'image/heic', all, false), 'jpeg', 'an iPhone photo becomes JPEG');
  assert.equal(ST.outFormat(s, 'image/gif', all, false), 'png');
  assert.equal(ST.outFormat(s, 'image/bmp', all, false), 'png');
});

test('a chosen type the browser cannot write falls back', () => {
  assert.equal(ST.outFormat(ST.normalize({ format: 'webp' }), 'image/png', {}, true), 'png');
  assert.equal(ST.outFormat(ST.normalize({ format: 'avif' }), 'image/jpeg', { webp: true }, false), 'webp');
  assert.equal(ST.outFormat(ST.normalize({ format: 'avif' }), 'image/jpeg', {}, false), 'jpeg');
  assert.equal(ST.outFormat(ST.normalize({ format: 'jpeg' }), 'image/png', {}, true), 'jpeg', 'JPEG is always there');
  assert.equal(ST.ext('jpeg'), 'jpg'); assert.equal(ST.mime('avif'), 'image/avif');
});

test('the signature changes with what changes the file, and only that', () => {
  const a = ST.normalize({}), sig = (o, f = 'jpeg') => ST.signature(ST.normalize(o), f);
  assert.equal(sig({}), ST.signature(a, 'jpeg'));
  assert.notEqual(sig({ quality: 60 }), sig({}));
  assert.equal(sig({ colours: 64 }), sig({}), 'PNG colours do not change a JPEG');
  assert.notEqual(sig({ colours: 64 }, 'png'), sig({}, 'png'));
  assert.equal(sig({ quality: 10 }, 'png'), sig({}, 'png'), 'the quality slider does not change a PNG');
  assert.notEqual(sig({ resize: 'long', long: 800 }), sig({}));
  assert.equal(sig({ long: 800 }), sig({}), 'the long edge only counts when resizing by it');
  assert.notEqual(sig({ meta: 'keep' }), sig({}));
  assert.notEqual(sig({ mode: 'size', target: 100 }), sig({ mode: 'size', target: 200 }));
  assert.notEqual(sig({}, 'webp'), sig({}, 'jpeg'));
});

test('output names keep the name, change the extension and never repeat in a batch', () => {
  const used = new Set();
  assert.equal(ST.outName('IMG_0001.HEIC', 'jpg', used), 'IMG_0001.jpg');
  assert.equal(ST.outName('img_0001.png', 'jpg', used), 'img_0001-2.jpg');
  assert.equal(ST.outName('a/b:c.png', 'png'), 'a_b_c.png');
  assert.equal(ST.outName('.png', 'webp'), 'picture.webp');
  assert.equal(ST.outName('', 'png'), 'picture.png');
});

test('resize on the way: long edge, width, percent; never bigger', () => {
  const s = (o) => ST.normalize(o);
  assert.deepEqual(SZ.dims(4000, 3000, s({})), { w: 4000, h: 3000 });
  assert.deepEqual(SZ.dims(4000, 3000, s({ resize: 'long', long: 1920 })), { w: 1920, h: 1440 });
  assert.deepEqual(SZ.dims(3000, 4000, s({ resize: 'long', long: 1920 })), { w: 1440, h: 1920 });
  assert.deepEqual(SZ.dims(800, 600, s({ resize: 'long', long: 1920 })), { w: 800, h: 600 }, 'smaller pictures stay as they are');
  assert.deepEqual(SZ.dims(4000, 3000, s({ resize: 'width', width: 1000 })), { w: 1000, h: 750 });
  assert.deepEqual(SZ.dims(4000, 3000, s({ resize: 'scale', scale: 25 })), { w: 1000, h: 750 });
  assert.deepEqual(SZ.dims(3, 1, s({ resize: 'scale', scale: 5 })), { w: 1, h: 1 }, 'at least one pixel');
  const big = SZ.dims(30000, 20000, s({}));
  assert.ok(big.w <= SZ.MAX_SIDE && big.w * big.h <= SZ.MAX_PIXELS, 'a huge picture is brought within the canvas limits');
});

test('file sizes in words and the saving', () => {
  assert.equal(SZ.bytes(512), '512 B');
  assert.equal(SZ.bytes(1536), '1.5 KB');
  assert.equal(SZ.bytes(480 * 1024), '480 KB');
  assert.equal(SZ.bytes(1.5 * 1048576), '1.50 MB');
  assert.equal(SZ.bytes(25 * 1048576), '25.0 MB');
  assert.equal(SZ.bytes(2048, (x, d) => x.toFixed(d).replace('.', ',')), '2,0 KB');
  assert.equal(SZ.bytes(-1), '');
  assert.equal(SZ.saving(1000, 250), 0.75);
  assert.equal(SZ.saving(1000, 1200), -0.19999999999999996);
  assert.equal(SZ.saving(0, 10), 0);
});

test('fit a file size: the best quality that fits, or the lowest when none does', async () => {
  const calls = [], make = async (q) => { calls.push(q); return { size: q * 1000, q }; };
  let r = await SZ.search(make, 42500);
  assert.equal(r.fits, true); assert.ok(r.out.size <= 42500); assert.ok(r.q >= 40 && r.q <= 42, 'q ' + r.q);
  assert.ok(calls.length <= 9, calls.length + ' encodes');
  r = await SZ.search(make, 1e6);
  assert.equal(r.q, 95, 'the top quality fits: one encode'); assert.equal(r.fits, true);
  r = await SZ.search(make, 100);
  assert.equal(r.fits, false); assert.equal(r.q, 5);
});

test('fit a file size: smaller in pixels when even the lowest quality is too big', async () => {
  const make = async (q, scale) => ({ size: q * 1000 * scale * scale, scale });
  const r = await SZ.fit(make, 2000);
  assert.equal(r.fits, true); assert.ok(r.scale < 1 && r.out.size <= 2000, `scale ${r.scale}, size ${r.out.size}`);
  const none = await SZ.fit(make, 2000, { shrink: false });
  assert.equal(none.fits, false); assert.equal(none.scale, 1);
  const tiny = await SZ.fit(async () => ({ size: 1e9 }), 10, { minScale: 0.5 });
  assert.equal(tiny.fits, false); assert.ok(tiny.scale >= 0.5);
});
