// Slop Audio's files: WAV out in 16 and 24 bits and float (audio/js/core/wav.js), the sample rate read from the first bytes
// of WAV, FLAC, MP3, Ogg and AIFF files, and MP3 out through the real lamejs (core/mp3.js, vendor/lamejs/lame.min.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const W = require('../../audio/js/core/wav.js');
const M = require('../../audio/js/core/mp3.js');
const PC = require('../../audio/js/core/pace.js');

const lame = (() => { const box = {}; vm.createContext(box); vm.runInContext(readFileSync(new URL('../../vendor/lamejs/lame.min.js', import.meta.url), 'utf8'), box); return box.lamejs; })();
const sine = (hz, sec, rate, amp = 0.5) => Float32Array.from({ length: Math.round(sec * rate) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));
const str = (u, at, n) => String.fromCharCode(...u.subarray(at, at + n));

test('WAV: a 16-bit stereo file has its header, its frames interleaved and full scale clipped', () => {
  const l = Float32Array.from([0, 0.5, -1, 2]), r = Float32Array.from([1, -0.5, 0, -2]);
  const u = W.encode([l, r], 48000, 16), v = new DataView(u.buffer);
  assert.equal(str(u, 0, 4), 'RIFF'); assert.equal(str(u, 8, 4), 'WAVE'); assert.equal(str(u, 36, 4), 'data');
  assert.equal(v.getUint32(4, true), u.length - 8);
  assert.equal(v.getUint16(20, true), 1); assert.equal(v.getUint16(22, true), 2); assert.equal(v.getUint32(24, true), 48000);
  assert.equal(v.getUint32(40, true), 4 * 2 * 2);
  const s = [...Array(8)].map((_, i) => v.getInt16(44 + i * 2, true));
  assert.deepEqual(s, [0, 32767, 16384, -16384, -32768, 0, 32767, -32768]);
  assert.deepEqual(W.sniff(u), { kind: 'wav', rate: 48000, channels: 2 });
});

test('WAV: 24-bit PCM and 32-bit float, each read back', () => {
  const x = Float32Array.from([0.25, -0.75, 1]);
  const u24 = W.encode([x], 44100, 24), v24 = new DataView(u24.buffer);
  assert.equal(v24.getUint16(34, true), 24);
  const s24 = (at) => { const n = u24[at] | (u24[at + 1] << 8) | (u24[at + 2] << 16); return n & 0x800000 ? n - 0x1000000 : n; };
  assert.deepEqual([s24(44), s24(47), s24(50)], [Math.round(0.25 * 8388607), Math.round(-0.75 * 8388608), 8388607]);
  assert.equal(u24.length % 2, 0, 'an odd data chunk is padded');
  const f = W.encode([x], 44100, 32), vf = new DataView(f.buffer);
  assert.equal(vf.getUint16(20, true), 3);
  assert.equal(str(f, 38, 4), 'fact'); assert.equal(vf.getUint32(46, true), 3);
  assert.equal(str(f, 50, 4), 'data');
  assert.equal(vf.getFloat32(58, true), 0.25); assert.equal(vf.getFloat32(62, true), -0.75);
  assert.deepEqual(W.sniff(f), { kind: 'wav', rate: 44100, channels: 1 });
});

test('sniff: the rate of FLAC, Ogg Vorbis and Opus, AIFF and MP3 headers; nothing for MP4, WebM or text', () => {
  const flac = new Uint8Array(42); flac.set([0x66, 0x4c, 0x61, 0x43]);
  const rate = 96000; flac[18] = rate >> 12; flac[19] = (rate >> 4) & 255; flac[20] = ((rate & 15) << 4) | (1 << 1);
  assert.deepEqual(W.sniff(flac), { kind: 'flac', rate: 96000, channels: 2 });
  const ogg = new Uint8Array(64); ogg.set([0x4f, 0x67, 0x67, 0x53]); ogg.set([1, ...[...'vorbis'].map((c) => c.charCodeAt(0)), 0, 0, 0, 0, 2], 28);
  new DataView(ogg.buffer).setUint32(40, 22050, true);
  assert.deepEqual(W.sniff(ogg), { kind: 'vorbis', rate: 22050, channels: 2 });
  const opus = new Uint8Array(64); opus.set([0x4f, 0x67, 0x67, 0x53]); opus.set([...'OpusHead'].map((c) => c.charCodeAt(0)), 28); opus[37] = 1;
  assert.deepEqual(W.sniff(opus), { kind: 'opus', rate: 48000, channels: 1 });
  const aiff = new Uint8Array(64), av = new DataView(aiff.buffer);
  aiff.set([...'FORM'].map((c) => c.charCodeAt(0))); aiff.set([...'AIFFCOMM'].map((c) => c.charCodeAt(0)), 8);
  av.setUint32(16, 18); av.setUint16(20, 2); av.setUint16(28, 0x400e); av.setUint32(30, 0xac440000);   // 44100 as an 80-bit float
  assert.deepEqual(W.sniff(aiff), { kind: 'aiff', rate: 44100, channels: 2 });
  const mp4 = new Uint8Array(32); mp4.set([...'ftypM4A '].map((c) => c.charCodeAt(0)), 4); mp4[20] = 0xff; mp4[21] = 0xfb; mp4[22] = 0x90;
  assert.equal(W.sniff(mp4), null);
  assert.equal(W.sniff(new TextEncoder().encode('just some words here')), null);
});

test('MP3: lamejs writes frames at the rate and bit rate asked, about as long as the sound; a tag before them is skipped', async () => {
  const rate = 44100, x = sine(440, 2, rate);
  const parts = await M.encode(lame, [x, x], rate, 192);
  const u = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  parts.reduce((at, p) => { u.set(p, at); return at + p.length; }, 0);
  assert.equal(u[0], 0xff); assert.equal(u[1] & 0xe0, 0xe0);
  assert.equal((u[1] >> 3) & 3, 3, 'MPEG 1'); assert.equal((u[1] >> 1) & 3, 1, 'layer III');
  assert.equal(u[2] >> 4, 11, '192 kbps'); assert.equal((u[2] >> 2) & 3, 0, '44.1 kHz');
  const bytes = (192000 / 8) * 2;
  assert.ok(u.length > bytes * 0.95 && u.length < bytes * 1.1, `${u.length} bytes for 2 s at 192 kbps`);
  assert.deepEqual(W.sniff(u), { kind: 'mp3', rate: 44100, channels: 2 });
  const tagged = new Uint8Array(20 + u.length); tagged.set([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 10]); tagged.set(u, 20);
  assert.equal(W.sniff(tagged).rate, 44100);
  const mono = await M.encode(lame, [sine(300, 1, 22050)], 22050, 320);
  assert.equal((mono[0][1] >> 3) & 3, 2, 'MPEG 2 at 22.05 kHz');
  assert.equal((mono[0][3] >> 6), 3, 'mono');
});

test('MP3 rates and bit rates: a document\'s rate maps to one an MP3 can have; low rates carry less', async () => {
  assert.equal(M.rateFor(44100), 44100);
  assert.equal(M.rateFor(96000), 48000);
  assert.equal(M.rateFor(88200), 44100);
  assert.equal(M.rateFor(47999), 48000);
  assert.equal(M.kbpsFor(320, 22050), 160);
  assert.equal(M.kbpsFor(320, 11025), 64);
  assert.equal(M.kbpsFor('x', 44100), 192);
  await assert.rejects(M.encode(lame, [new Float32Array(10)], 96000, 128), /sample rate/);
  const ac = new AbortController(); ac.abort();
  await assert.rejects(M.encode(lame, [sine(440, 3, 44100)], 44100, 128, PC.pace({ signal: ac.signal, every: 0 })), (e) => e.name === 'AbortError');
});
