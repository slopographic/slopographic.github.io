// Slop Compress: the AVIF file around AV1 frames. A hand-made sequence header is read back (profile, level, tier,
// bit depth, chroma), a chunk becomes an item (temporal delimiter dropped, av1C from its header), and the file's boxes
// are where AVIF puts them, with iloc pointing at each frame's bytes and the alpha frame linked as an auxiliary item.
// Covers: compress/js/core/avif.js
// Run: node --test tests/node/compress-avif.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { S } from './compress-env.mjs';

const A = S.avif;

function bits() {
  const out = [];
  const w = (n, v) => { for (let i = n - 1; i >= 0; i--) out.push(Math.floor(v / 2 ** i) % 2); };
  w.bytes = () => { while (out.length % 8) out.push(0); const b = new Uint8Array(out.length / 8); out.forEach((x, i) => { b[i >> 3] |= x << (7 - (i & 7)); }); return b; };
  return w;
}
/** A full sequence header: profile 0, one operating point at level 8 (4.0), 8 bits, 4:2:0, BT.709/sRGB/BT.601 full range. */
function fullHeader() {
  const w = bits();
  w(3, 0); w(1, 0); w(1, 0);            // profile, still_picture, reduced
  w(1, 0); w(1, 0); w(5, 0);            // timing info, initial display delay, one operating point
  w(12, 0); w(5, 8); w(1, 0);           // idc, level 8, tier 0
  w(4, 10); w(4, 9); w(11, 1279); w(10, 719);
  w(1, 0); w(3, 0);                     // frame ids, sb128 / filter intra / edge filter
  w(4, 0); w(1, 1); w(2, 0);            // interintra, masked, warped, dual; order hint + jnt, ref mvs
  w(1, 1); w(1, 1); w(3, 6);            // choose screen tools, choose integer mv, order hint bits
  w(3, 0);                              // superres, cdef, restoration
  w(1, 0); w(1, 0); w(1, 1); w(8, 1); w(8, 13); w(8, 6); w(1, 1); w(2, 1); w(1, 0);   // colour config
  w(1, 0);                              // film grain
  return w.bytes();
}
function reducedHeader() {
  const w = bits();
  w(3, 0); w(1, 1); w(1, 1); w(5, 4);
  w(4, 7); w(4, 7); w(8, 32); w(8, 16);
  w(3, 0); w(3, 0);
  w(1, 0); w(1, 1); w(1, 0); w(1, 0); w(1, 0); w(1, 0);   // 8 bits, mono, no description, range: mono reads 1 bit
  return w.bytes();
}
const obu = (type, payload) => Uint8Array.from([(type << 3) | 2, payload.length, ...payload]);   // has_size_field, size < 128
const chunk = (seq) => Uint8Array.from([...obu(2, []), ...obu(1, seq), ...obu(6, [9, 8, 7, 6, 5])]);

test('a sequence header is read: profile, level, tier, depth and chroma', () => {
  assert.deepEqual(A.sequence(fullHeader()), { profile: 0, level: 8, tier: 0, high: 0, twelve: 0, mono: 0, ssx: 1, ssy: 1, csp: 1 });
  assert.deepEqual(A.sequence(reducedHeader()), { profile: 0, level: 4, tier: 0, high: 0, twelve: 0, mono: 1, ssx: 1, ssy: 1, csp: 0 });
});

test('an item drops the temporal delimiter and carries av1C with the sequence header', () => {
  const c = chunk(fullHeader()), it = A.item(c);
  assert.deepEqual(A.obus(c).map((o) => o.type), [2, 1, 6]);
  assert.deepEqual(A.obus(it.data).map((o) => o.type), [1, 6]);
  const [av1C] = A.boxes(it.av1C);
  assert.equal(av1C.type, 'av1C');
  assert.deepEqual([...av1C.body.subarray(0, 4)], [0x81, 8, 0b00001101, 0]);
  assert.deepEqual([...av1C.body.subarray(4)], [...obu(1, fullHeader())]);
  assert.throws(() => A.item(obu(6, [1, 2])), /sequence header/);
});

function meta(u8) {
  const top = A.boxes(u8), m = top.find((b) => b.type === 'meta');
  const kids = A.boxes(u8, m.start + 12, m.end);
  return { top, kids, find: (t) => kids.find((b) => b.type === t) };
}
test('an AVIF file: ftyp, meta, mdat; iloc points at the frame; ispe, av1C, pixi and colr belong to it', () => {
  const colour = A.item(chunk(fullHeader())), u8 = A.mux({ w: 1280, h: 720, colour });
  const { top, kids, find } = meta(u8);
  assert.deepEqual(top.map((b) => b.type), ['ftyp', 'meta', 'mdat']);
  assert.equal(String.fromCharCode(...top[0].body.subarray(0, 4)), 'avif');
  assert.deepEqual(kids.map((b) => b.type), ['hdlr', 'pitm', 'iloc', 'iinf', 'iprp']);
  const il = find('iloc').body, dv = new DataView(il.buffer, il.byteOffset);
  assert.equal(dv.getUint16(6), 1, 'one item');
  const off = dv.getUint32(14), len = dv.getUint32(18);
  assert.deepEqual([...u8.subarray(off, off + len)], [...colour.data]);
  const iprp = find('iprp'), [ipco, ipma] = A.boxes(u8, iprp.start + 8, iprp.end);
  assert.deepEqual(A.boxes(u8, ipco.start + 8, ipco.end).map((b) => b.type), ['ispe', 'av1C', 'pixi', 'colr']);
  const ispe = A.boxes(u8, ipco.start + 8, ipco.end)[0].body, sv = new DataView(ispe.buffer, ispe.byteOffset);
  assert.equal(sv.getUint32(4), 1280); assert.equal(sv.getUint32(8), 720);
  assert.deepEqual([...ipma.body.subarray(8)], [0, 1, 4, 1, 0x82, 3, 4], 'item 1: ispe, av1C (essential), pixi, colr');
  const colr = A.boxes(u8, ipco.start + 8, ipco.end)[3].body;
  assert.deepEqual([...colr], [110, 99, 108, 120, 0, 1, 0, 13, 0, 6, 0x80], 'nclx: BT.709 primaries, sRGB, BT.601 matrix, full range');
});

test('a see-through AVIF: the alpha frame is item 2, an auxiliary item with auxC, linked by auxl', () => {
  const colour = A.item(chunk(fullHeader())), alpha = A.item(chunk(reducedHeader())), u8 = A.mux({ w: 640, h: 480, colour, alpha });
  const { kids, find } = meta(u8);
  assert.deepEqual(kids.map((b) => b.type), ['hdlr', 'pitm', 'iloc', 'iinf', 'iref', 'iprp']);
  assert.deepEqual([...find('iref').body.subarray(4)], [0, 0, 0, 14, 97, 117, 120, 108, 0, 2, 0, 1, 0, 1]);
  const il = find('iloc').body, dv = new DataView(il.buffer, il.byteOffset);
  assert.equal(dv.getUint16(6), 2);
  const o2 = dv.getUint32(14 + 14), l2 = dv.getUint32(18 + 14);
  assert.deepEqual([...u8.subarray(o2, o2 + l2)], [...alpha.data]);
  const iprp = find('iprp'), [ipco, ipma] = A.boxes(u8, iprp.start + 8, iprp.end);
  const props = A.boxes(u8, ipco.start + 8, ipco.end);
  assert.deepEqual(props.map((b) => b.type), ['ispe', 'av1C', 'pixi', 'colr', 'av1C', 'pixi', 'auxC']);
  assert.equal(String.fromCharCode(...props[6].body.subarray(4, 4 + A.ALPHA_URN.length)), A.ALPHA_URN);
  assert.deepEqual([...ipma.body.subarray(4, 8)], [0, 0, 0, 2]);
  assert.deepEqual([...ipma.body.subarray(15)], [0, 2, 4, 1, 0x85, 6, 0x87], 'item 2: ispe, its av1C, pixi, auxC');
  assert.equal(A.boxes(u8).find((b) => b.type === 'mdat').body.length, colour.data.length + alpha.data.length);
});
