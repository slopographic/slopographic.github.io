// File convert: animated GIFs (core/anim.js). The frame count read block by block (a 0x2C byte inside the picture data
// or a colour table is not a frame), the warning a still picture's status line gets, and the Animated WebP entry.
// Covers: convert/js/core/anim.js, tests/convert/fixtures.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gifFrames, stillInfo, ANIM } from '../../convert/js/core/anim.js';
import { CONVERSIONS } from '../../convert/js/core/catalog.js';
import { gifBytes } from '../convert/fixtures.js';

test('a GIF\'s frames are counted, up to a stop if given; not a GIF is 0', () => {
  assert.equal(gifFrames(gifBytes(1)), 1);
  assert.equal(gifFrames(gifBytes(3)), 3);
  assert.equal(gifFrames(gifBytes(40), 2), 2);
  assert.equal(gifFrames(new TextEncoder().encode('not a gif at all')), 0);
  // a colour table full of 0x2C and a comment holding 0x2C bytes are skipped, not read as frames
  const b = gifBytes(2), comma = new Uint8Array([0x21, 0xfe, 3, 0x2c, 0x2c, 0x2c, 0]);
  const withComment = new Uint8Array([...b.subarray(0, 13 + 6), ...comma, ...b.subarray(13 + 6)]);
  withComment[13] = 0x2c;   // red becomes 2C 00 00
  assert.equal(gifFrames(withComment), 2);
});

test('a still picture of an animated GIF says only the first frame is kept; a one-frame GIF says nothing', async () => {
  assert.match(await stillInfo(new Blob([gifBytes(3)]), 'spin.gif'), /^spin\.gif has 3 frames: only the first/);
  assert.equal(await stillInfo(new Blob([gifBytes(1)]), 'dot.gif'), '');
});

test('Animated GIF to animated WebP is in the catalogue, from GIF, with the ffmpeg engine', () => {
  const c = CONVERSIONS.find((x) => x.id === 'gif-to-webp-anim');
  assert.equal(c, ANIM[0]);
  assert.deepEqual([c.engine, c.from, c.ext, c.label], ['ffmpeg', ['gif'], 'webp', 'Animated GIF to animated WebP']);
});
