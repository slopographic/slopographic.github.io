// File convert: Compress video (core/media-compress.js), the parts that need no browser: the bitrate for a target size,
// the ffmpeg arguments, the length read from ffmpeg's log, and the catalogue entry; and To MP4 / To MOV encoding again
// once the quality is moved off its default (core/catalog.js).
// Covers: convert/js/core/media-compress.js, convert/js/core/catalog.js, convert/js/core/ffmpeg-engine.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { targetKbps, compressArgs, parseDuration, MIN_KBPS, MEDIA_COMPRESS } from '../../convert/js/core/media-compress.js';
import { CONVERSIONS } from '../../convert/js/core/catalog.js';

test('the video bitrate for a target size leaves room for the sound and the container, never under the floor', () => {
  // 10 MiB over 60 s is 1398 kbps in all; 95 % of it less 96 kbps of sound
  assert.equal(targetKbps(10, 60, 96), Math.floor((10 * 8 * 1048576 * 0.95) / 60 / 1000 - 96));
  assert.ok(targetKbps(10, 60, 0) > targetKbps(10, 60, 128));
  assert.equal(targetKbps(1, 3600, 128), MIN_KBPS);   // an hour in 1 MB cannot be: the floor
  const kbps = targetKbps(8, 30, 64), bytes = ((kbps + 64) * 1000 * 30) / 8;
  assert.ok(bytes < 8 * 1048576 && bytes > 7 * 1048576, 'the aim is just under the target');
});

test('the ffmpeg arguments: a bitrate or a CRF, the height capped and even, the sound kept or dropped', () => {
  const a = compressArgs({ kbps: 500, height: 720, audio: 64 })('in.mov', 'out.mp4');
  assert.deepEqual(a.slice(a.indexOf('-b:v'), a.indexOf('-b:v') + 6), ['-b:v', '500k', '-maxrate', '500k', '-bufsize', '1000k']);
  assert.equal(a[a.indexOf('-vf') + 1], 'scale=-2:trunc(min(720\\,ih)/2)*2');
  assert.deepEqual(a.slice(a.indexOf('-c:a'), a.indexOf('-c:a') + 4), ['-c:a', 'aac', '-b:a', '64k']);
  assert.equal(a.includes('-crf'), false);
  const q = compressArgs({ crf: 32, audio: 0 })('in.mp4', 'out.mp4');
  assert.equal(q[q.indexOf('-crf') + 1], '32');
  assert.ok(q.includes('-an') && !q.includes('-c:a'));
  assert.equal(q[q.indexOf('-vf') + 1], 'scale=trunc(iw/2)*2:trunc(ih/2)*2');
  assert.deepEqual([q[0], q[1], q.at(-1)], ['-i', 'in.mp4', 'out.mp4']);
});

test('the length comes from ffmpeg\'s Duration line', () => {
  assert.equal(parseDuration('Input #0, mov,mp4\n  Duration: 00:01:02.50, start: 0.000000, bitrate: 1205 kb/s'), 62.5);
  assert.equal(parseDuration('  Duration: 01:00:00.00,'), 3600);
  assert.equal(parseDuration('Duration: N/A'), null);
});

test('Compress video takes MP4, WebM and MOV, by size first; To MP4 and To MOV say when they copy', () => {
  const c = CONVERSIONS.find((x) => x.id === 'video-compress');
  assert.equal(c, MEDIA_COMPRESS[0]);
  assert.deepEqual([c.engine, c.ext, c.mode, c.from], ['ffmpeg', 'mp4', 'each', ['mp4', 'webm', 'mov']]);
  assert.deepEqual(c.options.map((o) => o.key), ['method', 'mb', 'percent', 'crf', 'height', 'audio']);
  assert.equal(c.options[0].value, 'size');
  assert.equal(c.label, 'Compress video');
  for (const id of ['to-mp4', 'to-mov']) assert.match(CONVERSIONS.find((x) => x.id === id).options[0].hint, /copied/);
});
