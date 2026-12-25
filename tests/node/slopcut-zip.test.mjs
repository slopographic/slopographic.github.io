// Node tests for SlopCut's .slopedit zip (slopcut/js/core/zip.js, run in a vm context as the page runs it): a round
// trip, the ZIP64 records that keep sizes and offsets past 4 GiB from wrapping, and a Blob entry that is not copied.
// Run with: node tests/run.mjs slopcut-zip
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ctx = { console, Blob, TextEncoder, TextDecoder, SE: {} };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(path.join(ROOT, 'slopcut/js/core/zip.js'), 'utf8'), ctx, { filename: 'slopcut/js/core/zip.js' });
const Z = ctx.SE.zip;
const u64 = (dv, p) => dv.getUint32(p, true) + dv.getUint32(p + 4, true) * 2 ** 32;
const files = () => [{ name: 'project.json', data: new TextEncoder().encode('{"a":1}') }, { name: 'media/m1.mp4', data: new Blob([new Uint8Array(300000).map((_, i) => i % 251)]) }];

async function roundTrip(o) {
  const blob = await Z.write(files(), o);
  const out = await Z.read(blob);
  assert.deepEqual([...out.keys()], ['project.json', 'media/m1.mp4']);
  assert.equal(await out.get('project.json').text(), '{"a":1}');
  const b = new Uint8Array(await out.get('media/m1.mp4').arrayBuffer());
  assert.equal(b.length, 300000);
  assert.equal(b[260], 260 % 251);
  return blob;
}

test('a project zip reads back as written, plain and with the ZIP64 records', async () => {
  const plain = await roundTrip();
  const z64 = await roundTrip({ zip64: true });
  assert.ok(z64.size > plain.size);
});

test('the CRC of a Blob read in slices is the CRC of its bytes', async () => {
  const bytes = new Uint8Array(20 << 20).map((_, i) => (i * 7) & 255);
  const blob = await Z.write([{ name: 'a', data: new Blob([bytes]) }]);
  const h = new DataView(await blob.slice(0, 30).arrayBuffer());
  assert.equal(h.getUint32(14, true), Z.crc32(bytes));
});

test('past 4 GiB the sizes and offsets go into ZIP64 fields instead of wrapping', () => {
  const name = new TextEncoder().encode('media/big.mp4'), size = 5 * 2 ** 30, off = 4831838208;
  const r = Z.headers(name, size, 0x1234, off);
  const l = new DataView(r.local), c = new DataView(r.central);
  assert.equal(l.getUint32(18, true), 0xffffffff);
  assert.equal(l.getUint16(28, true), 20);
  assert.equal(u64(l, 30 + name.length + 4), size);
  assert.equal(c.getUint32(42, true), 0xffffffff);
  assert.equal(u64(c, 46 + name.length + 4), size);
  assert.equal(u64(c, 46 + name.length + 20), off);
  const small = Z.headers(name, 10, 0, 20);
  assert.equal(new DataView(small.central).getUint32(42, true), 20);
  assert.equal(small.central.byteLength, 46 + name.length);
  const end = new DataView(Z.end(3, 200, off));
  assert.equal(end.getUint32(0, true), 0x06064b50);
  assert.equal(u64(end, 48), off);
  assert.equal(end.getUint32(56, true), 0x07064b50);
  assert.equal(u64(end, 64), off + 200);
  assert.equal(end.getUint32(76 + 16, true), 0xffffffff);
  assert.equal(Z.end(3, 200, 1000).byteLength, 22);
});
