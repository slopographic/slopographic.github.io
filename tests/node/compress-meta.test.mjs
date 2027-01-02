// Slop Compress: keep or strip metadata. The EXIF of a JPEG, WebP or PNG is read with SlopClean's parsers, rewritten
// (no thumbnail, upright, the new pixel size, the location only when kept) and written into a JPEG, PNG or WebP; an
// original kept because it was already smaller is cleaned byte for byte.
// Covers: compress/js/core/meta.js
// Run: node --test tests/node/compress-meta.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { S, CL, FX, gradient } from './compress-env.mjs';

const thumb = Uint8Array.of(0xff, 0xd8, 1, 2, 3, 4, 0xff, 0xd9);
const ENTRIES = [...FX.SAMPLE_ENTRIES, { tag: 0x0112, type: 3, value: [6] }];
ENTRIES.find((e) => e.tag === 0x8769).child.entries.push({ tag: 0xa002, type: 3, value: [4032] }, { tag: 0xa003, type: 3, value: [3024] });
const TIFF = FX.buildTiff({ entries: ENTRIES, thumb });
const PHOTO = FX.buildJpeg({ app1: [FX.seg(0xe1, FX.exifOf(TIFF))] });
const cats = (u8) => new Set(CL.inspect(u8).findings.map((f) => f.cat));
/** IFD0's orientation and the EXIF IFD's pixel size in a TIFF body. */
function facts(tiff) {
  const t = CL.tiff.parse(tiff, { exifMode: true }), out = {};
  for (const n of CL.tiff.nodesOf(t.root)) for (const e of n.entries) {
    if (n.kind === 'ifd0' && e.tag === 0x0112) out.orientation = CL.tiff.nums(e, t.le)[0];
    if (n.kind === 'exif' && e.tag === 0xa002) out.w = CL.tiff.nums(e, t.le)[0];
    if (n.kind === 'exif' && e.tag === 0xa003) out.h = CL.tiff.nums(e, t.le)[0];
    if (n.kind === 'gps') out.gps = true;
    if (n.kind === 'thumb') out.thumb = true;
  }
  return out;
}

test('the EXIF of a JPEG is found, and of a file without one none', () => {
  const tiff = S.meta.exifOf(PHOTO);
  assert.ok(tiff && tiff[0] === 0x49 && tiff[1] === 0x49, 'a TIFF body');
  assert.equal(S.meta.exifOf(FX.buildJpeg()), null);
  assert.equal(S.meta.exifOf(Uint8Array.of(1, 2, 3)), null);
});

test('prepare: upright, the new size, no thumbnail; the location only when asked', () => {
  const tiff = S.meta.exifOf(PHOTO);
  assert.deepEqual(facts(tiff), { orientation: 6, w: 4032, h: 3024, gps: true, thumb: true });
  const noGps = S.meta.prepare(tiff, { gps: false, w: 1920, h: 1440 });
  assert.deepEqual(facts(noGps), { orientation: 1, w: 1920, h: 1440 });
  const withGps = S.meta.prepare(tiff, { gps: true, w: 800, h: 600 });
  assert.deepEqual(facts(withGps), { orientation: 1, w: 800, h: 600, gps: true });
  assert.equal(S.meta.prepare(Uint8Array.of(9, 9, 9, 9, 9, 9, 9, 9), {}), null, 'damaged: nothing kept');
});

test('a JPEG gets the EXIF after its JFIF header and reads back with the camera and the date', () => {
  const tiff = S.meta.prepare(S.meta.exifOf(PHOTO), { gps: false, w: 10, h: 10 });
  const out = S.meta.inject(FX.buildJpeg(), 'jpeg', tiff);
  assert.equal(out[2], 0xff); assert.equal(out[3], 0xe0, 'JFIF stays first');
  const c = cats(out);
  assert.ok(c.has('camera') && c.has('date') && c.has('author'), [...c].join());
  assert.ok(!c.has('location') && !c.has('thumbnail'));
  assert.deepEqual(facts(S.meta.exifOf(out)), { orientation: 1, w: 10, h: 10 });
});

test('a PNG gets eXIf before its picture data; SlopClean reads it', async () => {
  const tiff = S.meta.prepare(S.meta.exifOf(PHOTO), { gps: true });
  const png = await S.png.encode(gradient(16, 16), 16, 16), out = S.meta.inject(png, 'png', tiff);
  const types = S.png.chunks(out).map((c) => c.type);
  assert.ok(types.indexOf('eXIf') < types.indexOf('IDAT'));
  assert.ok(cats(out).has('location') && cats(out).has('camera'));
  assert.ok(S.meta.exifOf(out), 'read back from the PNG');
});

test('a simple WebP becomes an extended one with an EXIF chunk; an extended one gets the flag', () => {
  const tiff = S.meta.prepare(S.meta.exifOf(PHOTO), { gps: false });
  const simple = FX.riffWebp([FX.webpChunk('VP8L', Uint8Array.of(0x2f, 1, 2, 3, 4, 5, 6))]);
  const out = S.meta.inject(simple, 'webp', tiff, { w: 300, h: 200, alpha: true });
  const ch = CL.webp.chunks(out);
  assert.deepEqual(ch.map((c) => c.type), ['VP8X', 'VP8L', 'EXIF']);
  const x = out.subarray(ch[0].d, ch[0].e);
  assert.equal(x[0], 0x18, 'EXIF and alpha flags');
  assert.equal(x[4] | (x[5] << 8) | (x[6] << 16), 299); assert.equal(x[7] | (x[8] << 8) | (x[9] << 16), 199);
  assert.equal(new DataView(out.buffer, out.byteOffset).getUint32(4, true), out.length - 8, 'RIFF size');
  assert.ok(cats(out).has('camera'));
  const ext = FX.riffWebp([FX.webpChunk('VP8X', new Uint8Array(10)), FX.webpChunk('VP8 ', Uint8Array.of(1, 2, 3))]);
  const out2 = S.meta.inject(ext, 'webp', tiff, {}), ch2 = CL.webp.chunks(out2);
  assert.deepEqual(ch2.map((c) => c.type), ['VP8X', 'VP8 ', 'EXIF']);
  assert.equal(out2[ch2[0].d] & 0x08, 0x08);
});

test('no EXIF, AVIF or an unknown type: the file is left as it is', () => {
  const jpg = FX.buildJpeg();
  assert.equal(S.meta.inject(jpg, 'jpeg', null), jpg);
  assert.equal(S.meta.inject(jpg, 'avif', Uint8Array.of(1)), jpg);
});

test('an original kept as it is: cleaned the way the setting says', () => {
  const strip = S.meta.cleaned(PHOTO, 'strip'), c1 = cats(strip);
  assert.ok(!c1.has('location') && !c1.has('camera') && !c1.has('author'), [...c1].join());
  const nogps = S.meta.cleaned(PHOTO, 'nogps'), c2 = cats(nogps);
  assert.ok(!c2.has('location') && c2.has('camera') && c2.has('date'), [...c2].join());
  assert.equal(S.meta.cleaned(PHOTO, 'keep'), PHOTO);
  assert.ok(strip.length < PHOTO.length);
});
