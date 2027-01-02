// Node tests for SlopCut's green screen key (slopcut/js/core/chroma.js): the key colour goes transparent with a soft
// edge, other colours stay, spill is pulled down, and a loaded key is cleaned (slopcut/js/core/model.js keeps it on a clip).
// Loaded in a vm context so the browser files run unchanged. Covers: slopcut/js/core/chroma.js, slopcut/js/core/model.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ctx = { console };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['shared/video/presets.js', 'slopcut/js/core/util.js', 'slopcut/js/core/chroma.js', 'slopcut/js/core/model.js']) {
  vm.runInContext(readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
}
const { SE } = ctx, CH = SE.chroma, M = SE.model;
const plain = (x) => JSON.parse(JSON.stringify(x));

test('a green key: pure green is transparent, red, skin, white and blue stay opaque', () => {
  const P = CH.params(CH.make('#00ff00'));
  assert.equal(CH.pixel([0, 255, 0], P)[3], 0);
  assert.equal(CH.pixel([20, 230, 30], P)[3], 0);                           // near the key colour
  for (const rgb of [[255, 0, 0], [224, 172, 140], [255, 255, 255], [0, 0, 255]]) assert.equal(CH.pixel(rgb, P)[3], 1, String(rgb));
});

test('softness gives a partial edge between the key and the rest; a blue key keys blue and keeps green', () => {
  const P = CH.params({ color: '#00ff00', threshold: 10, softness: 100, spill: 0 });
  const mid = CH.pixel([90, 200, 90], P)[3];
  assert.ok(mid > 0 && mid < 1, String(mid));
  const B = CH.params(CH.make('#0000ff'));
  assert.equal(CH.pixel([0, 0, 255], B)[3], 0);
  assert.equal(CH.pixel([0, 255, 0], B)[3], 1);
});

test('spill pulls the key channel down to the larger of the others, in proportion', () => {
  const full = CH.params({ color: '#00ff00', threshold: 0, softness: 1, spill: 100 }), none = CH.params({ color: '#00ff00', threshold: 0, softness: 1, spill: 0 });
  assert.deepEqual(plain(CH.pixel([200, 240, 100], full).slice(0, 3)), [200, 200, 100]);
  assert.deepEqual(plain(CH.pixel([200, 240, 100], none).slice(0, 3)), [200, 240, 100]);
  const half = CH.params({ color: '#00ff00', threshold: 0, softness: 1, spill: 50 });
  assert.equal(CH.pixel([200, 240, 100], half)[1], 220);
  const d = new Uint8ClampedArray([0, 255, 0, 255, 255, 0, 0, 128]);
  CH.pixels(d, CH.params(CH.make()));
  assert.deepEqual([...d].filter((v, i) => i % 4 === 3), [0, 128]);         // the red pixel keeps its own alpha
});

test('clean: a bad key is fixed, none stays none; a clip carries its key through the model', () => {
  assert.equal(CH.clean(null), null);
  assert.equal(CH.clean('green'), null);
  assert.deepEqual(plain(CH.clean({ color: 'nope', threshold: 400, softness: -2, spill: 'x' })), { color: '#00ff00', threshold: 100, softness: 0, spill: 50 });
  assert.equal(M.newClip({ kind: 'video' }).key, null);
  const c = M.newClip({ kind: 'video', key: { color: '#0000FF', threshold: 12 } });
  assert.deepEqual(plain(c.key), { color: '#0000ff', threshold: 12, softness: 20, spill: 50 });
  const p = M.normalize(plain({ tracks: [], clips: [c] }));
  assert.deepEqual(plain(p.clips[0].key), plain(c.key));
});
