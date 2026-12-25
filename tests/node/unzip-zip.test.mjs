// Slop Unzip: the ZIP reader and writer (unzip/js/core/zip-read.js, zip-write.js, zip-crypt.js, bytes.js) on archives
// made by other tools (Python's zipfile, the libarchive test suite) and on its own, round trip.
// Covers: unzip/js/core/bytes.js, unzip/js/core/zip-read.js, unzip/js/core/zip-write.js, unzip/js/core/zip-crypt.js
// Run: node --test tests/node/unzip-zip.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { B, ZIP, CRYPT, ZW, fixture, bytesOf, text } from './unzip-env.mjs';

const open = (blob, e, o) => ZIP.open(blob, e, Object.assign({ crypt: CRYPT }, o)).then(text);
const code = async (p) => { try { await p; } catch (e) { return e.code; } return 'none'; };

test('CRC-32: the standard check value, and in pieces the same as at once', () => {
  assert.equal(B.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const big = new Uint8Array(100003).map((_, i) => (i * 31 + 7) & 255);
  assert.equal(B.crc32(big.subarray(50001), B.crc32(big.subarray(0, 50001))), B.crc32(big));
  let slow = ~0 >>> 0;   // the one-table loop, against the eight-table one
  for (const b of big) { slow ^= b; for (let k = 0; k < 8; k++) slow = slow & 1 ? 0xedb88320 ^ (slow >>> 1) : slow >>> 1; }
  assert.equal(B.crc32(big), ~slow >>> 0);
});

test('a ZIP with data descriptors: names, folders, sizes, times, the comment; Deflate and Store open and check', async () => {
  const z = fixture('descriptor'), r = await ZIP.list(z);
  assert.equal(r.comment, 'made for the tests');
  assert.deepEqual(r.entries.map((e) => [e.name, e.dir, e.methodName]), [['docs/', true, 'Store'], ['docs/readme.txt', false, 'Deflate'], ['stored.bin', false, 'Store']]);
  const readme = r.entries[1];
  assert.equal(readme.size, 31 * 40);
  assert.ok(readme.flags & 8, 'written with a data descriptor');
  assert.equal(new Date(readme.time).getFullYear(), 2024);
  assert.equal(await open(z, readme), 'Hello from inside the archive.\n'.repeat(40));
  assert.deepEqual([...(await bytesOf(await ZIP.open(z, r.entries[2])))], [...Array(256).keys()]);
});

test('a damaged entry fails its CRC check; a file that is no ZIP says so', async () => {
  const bytes = new Uint8Array(await fixture('cp437').arrayBuffer());
  const r = await ZIP.list(new Blob([bytes]));
  const start = 30 + 9;   // the local header, then the 9-byte name: the stored data
  bytes[start] ^= 1;
  await assert.rejects(open(new Blob([bytes]), r.entries[0]), (e) => e.code === 'crc');
  assert.equal(await code(ZIP.list(new Blob(['not a zip at all']))), 'notzip');
});

test('names: code page 437 without the UTF-8 flag, or the encoding chosen; Info-ZIP Unicode paths', async () => {
  let r = await ZIP.list(fixture('cp437'));
  assert.equal(r.entries[0].name, 'Grüße.txt');
  assert.equal(r.guessed, true, 'the page offers the encoding choice');
  r = await ZIP.list(fixture('cp437'), { encoding: 'windows-1252' });
  assert.equal(r.entries[0].name, 'Gráß'.slice(0, 2) + '\u0081áe.txt');
  r = await ZIP.list(fixture('utf7075'));   // code page 437 names (ö is 0x94) from the libarchive suite
  assert.deepEqual(r.entries.map((e) => e.name), ['File 1.txt', 'File 2 - ö.txt', 'File 3 - ä.txt', 'File 4 - å.txt']);
  const w = ZW.create();
  await w.add({ name: 'plain.txt', data: 'x' });
  const z = new Uint8Array(await w.finish().arrayBuffer()), enc = new TextEncoder(), name = enc.encode('plain.txt');
  const uni = enc.encode('räksmörgås.txt'), x = new Uint8Array(9 + uni.length), v = new DataView(x.buffer);   // a 0x7075 extra by hand
  v.setUint16(0, 0x7075, true); v.setUint16(2, 5 + uni.length, true); x[4] = 1; v.setUint32(5, B.crc32(name), true); x.set(uni, 9);
  const cd = z.length - 22 - (46 + name.length + 9), patched = new Uint8Array(z.length + x.length);
  patched.set(z.subarray(0, cd + 46 + name.length)); patched.set(x, cd + 46 + name.length); patched.set(z.subarray(cd + 46 + name.length), cd + 46 + name.length + x.length);
  const pv = new DataView(patched.buffer);
  pv.setUint16(cd + 30, 9 + x.length, true); pv.setUint16(cd + 8, 0, true);   // the longer extra, and no UTF-8 flag
  pv.setUint32(patched.length - 22 + 12, 46 + name.length + 9 + x.length, true);
  r = await ZIP.list(new Blob([patched]));
  assert.equal(r.entries[0].name, 'räksmörgås.txt', 'the Unicode Path extra wins over the plain name');
  assert.equal(r.guessed, false);
});

test('ZIP64 records, from Python and from a streamed Info-ZIP archive', async () => {
  let z = fixture('zip64'), r = await ZIP.list(z);
  assert.deepEqual(r.entries.map((e) => e.name), ['big/one.txt', 'two.txt']);
  assert.equal(await open(z, r.entries[0]), 'zip64 '.repeat(100));
  assert.equal(await open(z, r.entries[1]), 'second');
  z = fixture('zip64stream'); r = await ZIP.list(z);
  assert.equal(r.entries[0].name, '-');
  assert.equal(r.entries[0].size, 6);
  assert.equal(await open(z, r.entries[0]), 'file0\n');
});

test('a self-extracting ZIP: the program before the archive is skipped', async () => {
  const z = fixture('sfx'), r = await ZIP.list(z);
  assert.ok(r.prefix > 0);
  assert.ok(r.entries.length > 0);
  for (const e of r.entries.filter((x) => !x.dir)) assert.equal((await bytesOf(await ZIP.open(z, e))).length, e.size);
});

test('ZipCrypto: the right password opens, a wrong one is refused, none asks for one', async () => {
  const z = fixture('tradEnc'), r = await ZIP.list(z), bar = r.entries.find((e) => e.name === 'bar.txt');
  assert.equal(bar.encrypted, true);
  assert.equal(await code(open(z, bar)), 'password');
  assert.equal(await code(open(z, bar, { password: 'invalid_pass' })), 'badpass');
  const t = await open(z, bar, { password: '12345678' });
  assert.equal(t.length, 495);
});

test('the writer: Deflate when it helps, Store for photos and for what would not shrink; round trip with times', async () => {
  const w = ZW.create(), when = new Date(2023, 6, 14, 9, 41, 30).getTime();
  const longText = 'The same line again and again.\n'.repeat(500), noise = new Uint8Array(5000);
  for (let i = 0, x = 2463534242; i < noise.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; noise[i] = x & 255; }   // xorshift: no pattern to squeeze
  await w.add({ name: 'notes/a.txt', data: longText, time: when });
  await w.add({ name: 'photo.jpg', data: new Uint8Array(4000).fill(1), time: when });
  await w.add({ name: 'noise.bin', data: noise, time: when, compress: true });
  await w.add({ name: 'empty/', dir: true, time: when });
  await w.add({ name: 'räka/smörgås.txt', data: new Blob(['UTF-8 names']), time: when });
  const z = w.finish('a comment'), r = await ZIP.list(z);
  assert.equal(r.comment, 'a comment');
  assert.deepEqual(r.entries.map((e) => [e.name, e.methodName]), [['notes/a.txt', 'Deflate'], ['photo.jpg', 'Store'], ['noise.bin', 'Store'], ['empty/', 'Store'], ['räka/smörgås.txt', 'Store']]);
  assert.ok(r.entries[0].csize < longText.length / 10);
  assert.equal(await open(z, r.entries[0]), longText);
  assert.deepEqual(await bytesOf(await ZIP.open(z, r.entries[2])), noise);
  assert.equal(r.entries[3].dir, true);
  assert.equal(r.entries[0].time, Math.floor(when / 1000) * 1000, 'the Unix time extra keeps the second');
  assert.equal(await open(z, r.entries[4]), 'UTF-8 names');
});

test('the writer copies a ZIP entry as it is (raw), without unpacking it', async () => {
  const src = fixture('descriptor'), r = await ZIP.list(src), e = r.entries[1];
  const h = await B.at(src, e.offset, 30), start = e.offset + 30 + B.u16(h, 26) + B.u16(h, 28);
  const w = ZW.create();
  await w.add({ name: 'copy.txt', raw: { method: e.method, crc: e.crc, size: e.size, csize: e.csize, blob: src.slice(start, start + e.csize) }, time: e.time });
  const z = w.finish(), out = await ZIP.list(z);
  assert.equal(out.entries[0].csize, e.csize);
  assert.equal(await open(z, out.entries[0]), 'Hello from inside the archive.\n'.repeat(40));
});

test('the writer switches to ZIP64 records past 65 535 entries, and the reader reads them', async () => {
  const w = ZW.create();
  for (let i = 0; i < 65540; i++) await w.add({ name: 'f' + i, raw: { method: 0, crc: 0, size: 0, csize: 0, blob: new Blob([]) }, time: 0 });
  const z = w.finish(), tail = await B.at(z, z.size - 22 - 20 - 56, 4);
  assert.equal(B.u32(tail, 0), 0x06064b50, 'a ZIP64 end record');
  const r = await ZIP.list(z);
  assert.equal(r.entries.length, 65540);
  assert.equal(r.zip64, true);
  assert.equal(r.entries[65539].name, 'f65539');
});
