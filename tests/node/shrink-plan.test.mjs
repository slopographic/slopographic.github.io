// Slop Shrink's plan (the bitrate from the goal, the length and the sound; the picture size and frame rate picked for it;
// too small; another pass) and the video engine's arguments and its look at a file.
// Covers: shrink/js/core/plan.js, shrink/js/core/args.js
// Run: node --test tests/node/shrink-plan.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const P = require('../../shrink/js/core/plan.js');
const A = require('../../shrink/js/core/args.js');
const HD = { duration: 60, width: 1920, height: 1080, fps: 30, hasAudio: true, size: 120e6 };

test('settings are checked: unknown values fall back, the custom size is kept within 0.2 to 4000 MB', () => {
  assert.deepEqual(P.clean({}), P.DEFAULTS);
  const s = P.clean({ target: 'huge', size: '9999', fps: 7, audio: 'loud', format: 'avi', engine: 'gpu', custom: -5, mono: 1, twoPass: 0 });
  assert.equal(s.target, '10'); assert.equal(s.size, 'auto'); assert.equal(s.fps, 'auto'); assert.equal(s.audio, 'auto');
  assert.equal(s.format, 'mp4'); assert.equal(s.engine, 'auto'); assert.equal(s.custom, 0.2); assert.equal(s.mono, true); assert.equal(s.twoPass, false);
  assert.equal(P.clean({ custom: 99999 }).custom, 4000);
  assert.equal(P.targetBytes({ target: '10' }), 10e6);
  assert.equal(P.targetBytes({ target: '25' }), 25e6);
  assert.equal(P.targetBytes({ target: 'custom', custom: 7.5 }), 7.5e6);
});

test('the bitrate: the goal a little under, less the container and the sound, over the length', () => {
  const p = P.make(HD, { target: '10' });
  assert.equal(p.ok, true);
  assert.equal(p.target, 10e6);
  const room = 10e6 * P.SAFETY - P.overhead(60, 30, true);
  assert.equal(p.audioKbps, 96, 'about 1.3 Mbps in all: 96 kbps of sound');
  assert.equal(p.videoKbps, Math.floor((room * 8) / 60 / 1000 - 96));
  assert.ok(p.expected <= 10e6 && p.expected > 9e6, `expected ${p.expected}`);
  // twice the length, half the bitrate
  const long = P.make(Object.assign({}, HD, { duration: 120 }), { target: '10', audio: '64' });
  assert.equal(long.audioKbps, 64);
  assert.ok(Math.abs(long.videoKbps - ((10e6 * P.SAFETY - P.overhead(120, 30, true)) * 8 / 120 / 1000 - 64)) < 1);
});

test('the sound: Auto gives less as the room shrinks; No sound and a silent video give it none', () => {
  assert.equal(P.make(Object.assign({}, HD, { duration: 10 }), { target: '50' }).audioKbps, 128);
  assert.equal(P.make(Object.assign({}, HD, { duration: 600 }), { target: '25' }).audioKbps, 48);
  assert.equal(P.make(HD, { audio: 'off' }).audioKbps, 0);
  assert.equal(P.make(Object.assign({}, HD, { hasAudio: false }), {}).audioKbps, 0);
  assert.equal(P.make(HD, { audio: 'off', mono: true }).mono, false, 'mono means nothing without sound');
});

test('Auto picture size: the sharpest that still gets enough bits a pixel; never bigger than the video', () => {
  const p10 = P.make(HD, { target: '10' });
  assert.equal(Math.min(p10.w, p10.h), 720, `10 MB a minute: ${p10.w}×${p10.h}`);
  assert.equal(p10.w, 1280);
  const p50 = P.make(HD, { target: '50' });
  assert.deepEqual([p50.w, p50.h], [1920, 1080]);
  const small = P.make(Object.assign({}, HD, { duration: 600 }), { target: '10' });
  assert.ok(Math.min(small.w, small.h) <= 360, `${small.w}×${small.h}`);
  const tiny = P.make({ duration: 5, width: 320, height: 240, fps: 15, hasAudio: false, size: 2e6 }, { target: '50' });
  assert.deepEqual([tiny.w, tiny.h], [320, 240], 'not made bigger');
  const portrait = P.make({ duration: 60, width: 1080, height: 1920, fps: 30, hasAudio: true, size: 1e8 }, { target: '10' });
  assert.deepEqual([portrait.w, portrait.h], [720, 1280], 'a phone video keeps standing up');
  const odd = P.fitShort(1001, 563, 0);
  assert.equal(odd.w % 2 + odd.h % 2, 0, 'even sizes for the encoders');
  assert.deepEqual(P.fitShort(1920, 1200, 1080), { w: 1728, h: 1080 });
});

test('the frame rate: Auto keeps up to 30 when space is short, else the video\'s own; a cap never raises it', () => {
  const v60 = Object.assign({}, HD, { fps: 60 });
  assert.equal(P.make(v60, { target: '10' }).fps, 30);
  assert.equal(P.make(Object.assign({}, v60, { duration: 5 }), { target: '50' }).fps, 60);
  assert.equal(P.make(v60, { target: '10', fps: 'orig' }).fps, 60);
  assert.equal(P.make(HD, { fps: '60' }).fps, 30);
  assert.equal(P.make(HD, { fps: '24' }).fps, 24);
});

test('too small: the plan says so and names the least that works; already small is noted', () => {
  const p = P.make(Object.assign({}, HD, { duration: 3600 }), { target: '8' });
  assert.equal(p.ok, false); assert.equal(p.why, 'too_small');
  assert.ok(p.minBytes > 8e6, `min ${p.minBytes}`);
  const at = P.make(Object.assign({}, HD, { duration: 3600 }), { target: 'custom', custom: P.mb(p.minBytes) + 0.5 });
  assert.equal(at.ok, true, 'the least it names works');
  assert.equal(P.make(Object.assign({}, HD, { size: 4e6 }), { target: '10' }).already, true);
  assert.equal(P.make(HD, { target: '10' }).already, false);
  assert.ok(['great', 'good', 'fair', 'low'].includes(P.make(HD, {}).look));
  assert.equal(P.lookOf(0.2, 'mp4'), 'great'); assert.equal(P.lookOf(0.01, 'mp4'), 'low'); assert.equal(P.lookOf(0.05, 'webm'), 'good');
});

test('another pass: scaled by how far the last one missed, a little under, at most twice', () => {
  assert.equal(P.retry(1000, 11e6, 10e6), Math.floor(1000 * (10 / 11) * 0.97));
  assert.equal(P.retry(1000, 1e6, 10e6), 2000);
  assert.equal(P.retry(1000, 0, 10e6), 1000);
  assert.equal(P.retry(70, 1e9, 1e6), P.MIN_VIDEO);
});

test('names, lengths and sizes', () => {
  assert.equal(P.outName('holiday clip.MOV', { target: '10' }, 'mp4'), 'holiday clip-10mb.mp4');
  assert.equal(P.outName('a.b.webm', { target: 'custom', custom: 7.5 }, 'webm'), 'a.b-7.5mb.webm');
  assert.equal(P.outName('', { target: '25' }, 'mp4'), 'video-25mb.mp4');
  assert.equal(P.clock(65), '1:05'); assert.equal(P.clock(3723), '1:02:03'); assert.equal(P.clock(0), '0:00');
  assert.equal(P.mb(9_621_000), 9.62); assert.equal(P.mb(48_240_000), 48.2); assert.equal(P.mb(512_400_000), 512);
});

test('the video engine: two passes for MP4 (the first writes only its log), one for WebM, the sound mapped only when there is one', () => {
  const p = P.make(HD, { target: '10' });
  const two = A.steps(p, 'input.mov', { hasAudio: true, twoPass: true });
  assert.equal(two.length, 2);
  assert.deepEqual(two[0].args.slice(-3), ['-f', 'null', '/dev/null']);
  assert.ok(two[0].args.includes('-an') && two[0].args.includes('1') && !two[0].output);
  assert.equal(two[1].output, 'output.mp4');
  const a2 = two[1].args.join(' ');
  assert.match(a2, /-i input\.mov -map 0:v:0 -map 0:a:0\? -c:a aac -b:a 96k -ac 2/);
  assert.match(a2, new RegExp(`-c:v libx264 -preset veryfast -b:v ${p.videoKbps}k -pass 2 -passlogfile shrinkpass -movflags \\+faststart output\\.mp4$`));
  assert.match(a2, /scale=1280:720:flags=bicubic,fps=30,format=yuv420p/);
  assert.ok(two[0].weight + two[1].weight === 1);
  const one = A.steps(p, 'in.mp4', { hasAudio: false, twoPass: false, videoKbps: 800 });
  assert.equal(one.length, 1);
  assert.match(one[0].args.join(' '), /-an .*-b:v 800k -maxrate 1200k -bufsize 1600k/);
  const webm = A.steps(Object.assign({}, p, { format: 'webm', mono: true }), 'in.mkv', { hasAudio: true, twoPass: true });
  assert.equal(webm.length, 1);
  assert.match(webm[0].args.join(' '), /-c:a opus -strict -2 -ar 48000 -b:a 96k -ac 1 .*-c:v libvpx .*output\.webm$/);
  assert.ok(A.LOGS.includes('shrinkpass-0.log') && A.LOGS.includes('shrinkpass-0.log.mbtree'));
});

test('the video engine\'s look at a file: length, size, frame rate, sound, and a phone video turned', () => {
  const log = [
    'Input #0, mov,mp4,m4a,3gp,3g2,mj2, from \'input.mov\':',
    '  Duration: 00:01:02.50, start: 0.000000, bitrate: 15001 kb/s',
    '  Stream #0:0[0x1](und): Video: hevc (Main) (hvc1 / 0x31637668), yuv420p(tv, bt709), 1920x1080, 14800 kb/s, 29.97 fps, 29.97 tbr, 600 tbn (default)',
    '      displaymatrix: rotation of -90.00 degrees',
    '  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 44100 Hz, stereo, fltp, 128 kb/s (default)',
  ].join('\n');
  assert.deepEqual(A.probe(log), { duration: 62.5, width: 1080, height: 1920, fps: 29.97, hasAudio: true });
  const silent = 'Duration: 00:00:05.00, start\n  Stream #0:0: Video: vp8, yuv420p, 640x360, SAR 1:1 DAR 16:9, 25 tbr, 1k tbn';
  assert.deepEqual(A.probe(silent), { duration: 5, width: 640, height: 360, fps: 25, hasAudio: false });
  assert.equal(A.probe('not a video'), null);
});
