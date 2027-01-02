// Slop Shrink reads videos with its WebM/MKV demuxer (files made by vendor/webm-muxer, and a live recording written by hand:
// unknown sizes, block groups, the three lacings) and SlopCut's MP4 demuxer (the rotation and the AAC config it now reads,
// from files made by vendor/mp4-muxer); the sound is mixed down, resampled as one stream, and interleaved with the picture.
// Covers: shrink/js/media/webm.js, shrink/js/core/mix.js, slopcut/js/media/demux.js
// Run: node --test tests/node/shrink-media.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ROOT = new URL('../../', import.meta.url);
const read = (f) => readFileSync(new URL(f, ROOT), 'utf8');
const Wm = require('../../shrink/js/media/webm.js');
const M = require('../../shrink/js/core/mix.js');
const ctx = vm.createContext({ console, Uint8Array, DataView, ArrayBuffer, Math, Number, TextEncoder, Map, Set, Error, TypeError, Promise, Blob, String, BigInt });
vm.runInContext(read('vendor/webm-muxer/webm-muxer.js') + '\n;globalThis.WebMMuxer = WebMMuxer;', ctx);
vm.runInContext(read('vendor/mp4-muxer/mp4-muxer.js') + '\n;globalThis.Mp4Muxer = Mp4Muxer;', ctx);
ctx.window = { SE: {} };
vm.runInContext(read('slopcut/js/media/demux.js'), ctx);
const D = ctx.window.SE.demux;
const reader = (b) => (off, len) => Promise.resolve(b.subarray(off, off + len));

test('a WebM from webm-muxer: VP9 and Opus tracks, every frame at its place, time and key flag', async () => {
  const t = new ctx.WebMMuxer.ArrayBufferTarget();
  const m = new ctx.WebMMuxer.Muxer({ target: t, video: { codec: 'V_VP9', width: 320, height: 240, frameRate: 30 }, audio: { codec: 'A_OPUS', sampleRate: 48000, numberOfChannels: 2 } });
  for (let i = 0; i < 12; i++) { m.addVideoChunkRaw(new Uint8Array([i, 1, 2, 3, 4]), i % 5 ? 'delta' : 'key', i * 33333); m.addAudioChunkRaw(new Uint8Array([9, i, 7]), 'key', i * 20000); }
  m.finalize();
  const b = new Uint8Array(t.buffer);
  assert.equal(Wm.isWebm(b), true);
  const d = await Wm.demux(reader(b), b.length);
  const v = d.tracks.find((x) => x.type === 'video'), a = d.tracks.find((x) => x.type === 'audio');
  assert.equal(v.codec, 'vp09.00.10.08'); assert.equal(v.width, 320); assert.equal(v.height, 240);
  assert.equal(v.samples.length, 12);
  assert.deepEqual(v.samples.map((s) => s.key), [true, false, false, false, false, true, false, false, false, false, true, false]);
  v.samples.forEach((s, i) => { assert.ok(Math.abs(s.pts - i / 30) < 0.002, `pts ${s.pts}`); assert.deepEqual([...b.subarray(s.offset, s.offset + s.size)], [i, 1, 2, 3, 4]); });
  assert.equal(a.codec, 'opus'); assert.equal(a.sampleRate, 48000); assert.equal(a.channels, 2);
  assert.deepEqual(a.samples.map((s) => b[s.offset + 1]), [...Array(12).keys()]);
  assert.ok(d.duration > 0.35 && d.duration < 0.45, `duration ${d.duration}`);
});

// A live recording, written by hand: unknown sizes (as MediaRecorder writes them), a block group, and laced sound
const idb = (n) => { const out = []; for (let x = n; x; x = Math.floor(x / 256)) out.unshift(x % 256); return out; };
const len = (n) => (n < 127 ? [0x80 | n] : [0x01, ...[6, 5, 4, 3, 2, 1, 0].map((k) => Math.floor(n / 256 ** k) % 256)]);
const UNKNOWN = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
const el = (id, body, unknown) => [...idb(id), ...(unknown ? UNKNOWN : len(body.length)), ...body];
const uint = (n, k = 1) => Array.from({ length: k }, (_, i) => Math.floor(n / 256 ** (k - 1 - i)) % 256);
const str = (s) => [...s].map((c) => c.charCodeAt(0));
const f64 = (x) => { const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, x); return [...new Uint8Array(d.buffer)]; };
const block = (track, tc, flags, body) => [0x80 | track, ...uint(tc & 0xffff, 2), flags, ...body];
const frames = (n, size, seed) => Array.from({ length: n }, (_, k) => Array.from({ length: size + k }, (_, j) => (seed + k * 16 + j) % 256));

test('a live recording: unknown sizes, a block group without and with a reference, Xiph, EBML and fixed lacing', async () => {
  const xiph = frames(3, 5, 0x10), ebml = frames(3, 4, 0x40), fixed = [[1, 2, 3], [4, 5, 6]];
  const tracks = el(0x1654AE6B, [
    ...el(0xAE, [...el(0xD7, [1]), ...el(0x83, [1]), ...el(0x86, str('V_VP8')), ...el(0xE0, [...el(0xB0, uint(640, 2)), ...el(0xBA, uint(360, 2))])]),
    ...el(0xAE, [...el(0xD7, [2]), ...el(0x83, [2]), ...el(0x86, str('A_OPUS')), ...el(0x23E383, uint(20000000, 4)), ...el(0xE1, [...el(0xB5, f64(48000)), ...el(0x9F, [2])])]),
  ]);
  const c1 = el(0x1F43B675, [
    ...el(0xE7, [0]),
    ...el(0xA3, block(1, 0, 0x80, [0xA0, 0xA1])),
    ...el(0xA3, block(2, 0, 0x80 | 0x02, [2, xiph[0].length, xiph[1].length, ...xiph.flat()])),
    ...el(0xA0, [...el(0xA1, block(1, 33, 0, [0xB0])), ...el(0xFB, [0xdf])]),
    ...el(0xA0, [...el(0xA1, block(1, 66, 0, [0xC0, 0xC1, 0xC2])), ...el(0x9B, [33])]),
  ], true);
  const c2 = el(0x1F43B675, [
    ...el(0xE7, [100]),
    ...el(0xA3, block(1, 0, 0x80, [0xD0])),
    ...el(0xA3, block(2, 0, 0x80 | 0x06, [2, 0x80 | ebml[0].length, 0xBF + 1, ...ebml.flat()])),   // sizes 4, then +1 (EBML lacing)
    ...el(0xA3, block(2, 40, 0x80 | 0x04, [1, ...fixed.flat()])),
  ], true);
  const file = new Uint8Array([...el(0x1A45DFA3, el(0x4282, str('webm'))), ...el(0x18538067, [...el(0x1549A966, el(0x2AD7B1, uint(1000000, 3))), ...tracks, ...c1, ...c2], true)]);
  const d = await Wm.demux(reader(file), file.length);
  const v = d.tracks.find((x) => x.type === 'video'), a = d.tracks.find((x) => x.type === 'audio');
  assert.equal(v.codec, 'vp8'); assert.equal(v.width, 640); assert.equal(v.height, 360);
  assert.deepEqual(v.samples.map((s) => Math.round(s.pts * 1000)), [0, 33, 66, 100]);
  assert.deepEqual(v.samples.map((s) => s.key), [true, false, true, true], 'a group with a ReferenceBlock is not a key frame');
  assert.deepEqual([...file.subarray(v.samples[2].offset, v.samples[2].offset + v.samples[2].size)], [0xC0, 0xC1, 0xC2]);
  assert.equal(a.samples.length, 3 + 3 + 2);
  const bytes = a.samples.map((s) => [...file.subarray(s.offset, s.offset + s.size)]);
  assert.deepEqual(bytes.slice(0, 3), xiph);
  assert.deepEqual(bytes.slice(3, 6), ebml);
  assert.deepEqual(bytes.slice(6), fixed);
  assert.deepEqual(a.samples.slice(0, 3).map((s) => Math.round(s.pts * 1000)), [0, 20, 40], 'laced frames are spaced by the default duration');
  assert.deepEqual(a.samples.slice(6).map((s) => Math.round(s.pts * 1000)), [140, 160]);
  assert.equal(await Wm.demux(reader(new Uint8Array([1, 2, 3, 4, 5, 6])), 6), null);
});

test('codec strings for WebCodecs from a track\'s CodecID and CodecPrivate', () => {
  const avcC = new Uint8Array([1, 0x64, 0x00, 0x1f, 0xff]);
  assert.deepEqual(Wm.codecOf('V_MPEG4/ISO/AVC', avcC), { codec: 'avc1.64001f', description: avcC });
  assert.equal(Wm.codecOf('A_AAC', new Uint8Array([0x12, 0x10])).codec, 'mp4a.40.2');
  assert.equal(Wm.codecOf('V_VP9', new Uint8Array([1, 1, 2, 3, 1, 10])).codec, 'vp09.02.10.10');
  assert.equal(Wm.codecOf('V_AV1', new Uint8Array([0x81, 0x08, 0x0c, 0])).codec, 'av01.0.08M.08');
  assert.equal(Wm.codecOf('A_VORBIS', null), null, 'Vorbis needs its headers');
  assert.equal(Wm.codecOf('S_TEXT/UTF8', null), null);
});

async function mp4(rotation, withAudio) {
  const t = new ctx.Mp4Muxer.ArrayBufferTarget();
  const m = new ctx.Mp4Muxer.Muxer({ target: t, fastStart: 'in-memory', video: { codec: 'avc', width: 320, height: 240, rotation },
    audio: withAudio ? { codec: 'aac', sampleRate: 44100, numberOfChannels: 2 } : undefined });
  const avcC = new Uint8Array([1, 0x64, 0, 0x1f, 0xff, 0xe0, 0, 0xe1, 0]);
  for (let i = 0; i < 6; i++) {
    m.addVideoChunkRaw(new Uint8Array([0, 0, 0, 1, i]), i % 3 ? 'delta' : 'key', i * 33333, 33333, i ? undefined : { decoderConfig: { codec: 'avc1.64001f', codedWidth: 320, codedHeight: 240, description: avcC } });
    if (withAudio) m.addAudioChunkRaw(new Uint8Array([7, i]), 'key', i * 23220, 23220, i ? undefined : { decoderConfig: { codec: 'mp4a.40.2', sampleRate: 44100, numberOfChannels: 2, description: new Uint8Array([0x12, 0x10]) } });
  }
  m.finalize();
  return D.mp4(new Blob([t.buffer]));
}
test('SlopCut\'s MP4 demuxer: the rotation from the track matrix, and the AAC AudioSpecificConfig from esds', async () => {
  for (const r of [0, 90, 180, 270]) assert.equal((await mp4(r, false)).tracks.find((x) => x.type === 'video').rotation, r);
  const d = await mp4(90, true), v = d.tracks.find((x) => x.type === 'video'), a = d.tracks.find((x) => x.type === 'audio');
  assert.equal(v.codec, 'avc1.64001f'); assert.equal(v.width, 320);
  assert.equal(v.samples.length, 6);
  assert.equal(a.codec, 'mp4a.40.2');
  assert.deepEqual([...a.description], [0x12, 0x10]);
  assert.equal(a.sampleRate, 44100); assert.equal(a.channels, 2);
});

test('sound: down to mono or stereo (5.1 folded in), resampled as one stream across blocks, interleaved by time', () => {
  const L = Float32Array.from([1, 0.5]), R = Float32Array.from([0, 0.5]);
  assert.deepEqual([...M.downmix([L, R], 1)[0]], [0.5, 0.5]);
  assert.equal(M.downmix([L, R], 2)[0], L, 'stereo stays as it is');
  const six = [1, 2, 3, 4, 5, 6].map((c) => Float32Array.from([c === 1 || c === 3 ? 1 : 0]));
  const [l, r] = M.downmix(six, 2);
  assert.ok(l[0] > r[0] && r[0] > 0, 'the centre goes to both sides, the front left to the left');
  const n = 44100, sine = Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / 44100));
  const rs = M.resampler(44100, 48000, 1), parts = [];
  for (let i = 0, k = 0; i < n; i += k) { k = 300 + ((i * 7) % 900); parts.push(rs.push([sine.slice(i, i + k)])[0]); }
  const out = Float32Array.from(parts.flatMap((p) => [...p]));
  assert.ok(Math.abs(out.length - 48000) <= 2, `length ${out.length}`);
  let worst = 0;
  for (let j = 0; j < out.length; j++) worst = Math.max(worst, Math.abs(out[j] - Math.sin((2 * Math.PI * 440 * j) / 48000)));
  assert.ok(worst < 0.02, `off by ${worst}`);
  assert.equal(M.resampler(48000, 48000, 1).push([sine])[0], sine);
  const mixed = M.interleave([{ ts: 0, a: 1 }, { ts: 20 }, { ts: 40 }], [{ ts: 0 }, { ts: 33 }]);
  assert.deepEqual(mixed.map((x) => x.ts), [0, 0, 20, 33, 40]);
  assert.equal(mixed[0].a, 1, 'sound first at the same time');
});
