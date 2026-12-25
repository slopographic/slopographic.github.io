// Slop Audio's document (audio/js/core/doc.js): cut, delete, insert, replace and read without copying sound, the files'
// joins kept through edits; Undo and Redo with a memory budget (core/history.js); times, ranges and names (core/time.js);
// the wave's columns (core/peaks.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const D = require('../../audio/js/core/doc.js');
const H = require('../../audio/js/core/history.js');
const T = require('../../audio/js/core/time.js');
const P = require('../../audio/js/core/peaks.js');

const ramp = (n, from = 0) => Float32Array.from({ length: n }, (_, i) => (from + i) / 1000);
const frames = (d) => [...D.read(d, 0, d.len)[0]].map((v) => Math.round(v * 1000));

test('a document of a file reads back what it holds; slice, remove, keep and insert move segments, not sound', () => {
  const src = D.source([ramp(10)]), d = D.whole(src, 8000, 'a.wav');
  assert.equal(d.len, 10);
  assert.deepEqual(frames(d), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const cut = D.remove(d, 2, 5);
  assert.deepEqual(frames(cut), [0, 1, 5, 6, 7, 8, 9]);
  assert.equal(cut.segs.length, 2);
  assert.ok(cut.segs.every((s) => s.src === src), 'the same source, no copy');
  assert.deepEqual(frames(D.keep(d, 3, 6)), [3, 4, 5]);
  const piece = D.slice(d, 7, 9);
  const pasted = D.insert(cut, 1, piece);
  assert.deepEqual(frames(pasted), [0, 7, 8, 1, 5, 6, 7, 8, 9]);
  assert.deepEqual(frames(D.insert(D.remove(d, 4, 6), 4, D.slice(d, 4, 6))), frames(d));
  assert.equal(D.insert(D.remove(d, 4, 6), 4, D.slice(d, 4, 6)).segs.length, 1, 'pieces that continue each other join again');
  assert.ok(Object.isFrozen(d) && Object.isFrozen(d.segs));
});

test('ranges outside the document are clamped; a read of nothing is empty', () => {
  const d = D.whole(D.source([ramp(5)]), 8000, 'x');
  assert.deepEqual(frames(D.remove(d, -10, 2)), [2, 3, 4]);
  assert.deepEqual(frames(D.keep(d, 3, 99)), [3, 4]);
  assert.equal(D.read(d, 4, 2)[0].length, 0);
  assert.equal(D.empty(8000, 2).len, 0);
});

test('replace puts an effect\'s result over a range, longer or shorter, and spreads the files\' joins over it', () => {
  const a = D.whole(D.source([ramp(10)]), 8000, 'a.mp3'), b = D.whole(D.source([ramp(10, 100)]), 8000, 'b.mp3');
  const both = D.append(a, b.segs);
  assert.deepEqual(D.parts(both), [{ a: 0, b: 10, tag: 'a.mp3' }, { a: 10, b: 20, tag: 'b.mp3' }]);
  const half = D.source([new Float32Array(5)]);   // frames 5..15 (across the join) made half as long
  const r = D.replace(both, 5, 15, half);
  assert.equal(r.len, 15);
  assert.deepEqual(D.parts(r), [{ a: 0, b: 8, tag: 'a.mp3' }, { a: 8, b: 15, tag: 'b.mp3' }]);
  const same = D.replace(both, 8, 12, D.source([Float32Array.from([9, 9, 9, 9])]));
  assert.deepEqual(D.parts(same).map((p) => [p.a, p.b]), [[0, 10], [10, 20]], 'the join stays at frame 10');
  assert.equal(D.tagAt(both, 12), 'b.mp3');
  assert.equal(D.tagAt(both, 20), 'b.mp3');
});

test('a mono file in a stereo document reads on both channels; bytes count each source once', () => {
  const m = D.source([ramp(4)]), s = D.source([ramp(4, 10), ramp(4, 20)]);
  const d = D.append(D.whole(m, 8000, 'mono'), D.whole(s, 8000, 'stereo').segs);
  assert.equal(d.ch, 2);
  const [l, r] = D.read(d, 0, d.len);
  assert.deepEqual([...r].slice(0, 4).map((v) => Math.round(v * 1000)), [0, 1, 2, 3]);
  assert.deepEqual([...r].slice(4).map((v) => Math.round(v * 1000)), [20, 21, 22, 23]);
  assert.equal(l.length, 8);
  assert.equal(D.bytes([d, D.remove(d, 0, 2), D.stereo(D.whole(m, 8000))]), 4 * 4 + 8 * 4);
});

test('history: undo and redo step through states with their labels; a new step drops the redo', () => {
  const h = H.create();
  h.reset('s0');
  h.push('s1', 'Cut'); h.push('s2', 'Fade in');
  assert.equal(h.undoLabel, 'Fade in');
  assert.deepEqual(h.undo(), { state: 's1', label: 'Fade in' });
  assert.equal(h.redoLabel, 'Fade in');
  assert.deepEqual(h.redo(), { state: 's2', label: 'Fade in' });
  h.undo(); h.undo();
  assert.equal(h.current, 's0');
  assert.equal(h.undo(), null);
  h.push('t1', 'Delete');
  assert.equal(h.canRedo, false);
  assert.equal(h.current, 't1');
  h.push('t2', 'Fade', 't1 with a selection');   // the state moved on (a selection) since the last step
  assert.deepEqual(h.undo(), { state: 't1 with a selection', label: 'Fade' });
});

test('history: the oldest steps go past the step limit, and past the memory budget (the newest is kept)', () => {
  const h = H.create({ limit: 3 });
  h.reset(0); for (let i = 1; i <= 6; i++) h.push(i, 'step ' + i);
  assert.equal(h.steps, 3);
  const big = (n) => ({ doc: D.whole(D.source([new Float32Array(n)]), 8000, 'x') });
  const m = H.create({ budget: 4 * 2500, size: (states) => D.bytes(states.map((s) => s.doc)) });
  m.reset(big(1000));
  for (let i = 0; i < 5; i++) m.push(big(1000), 'gain');
  assert.equal(m.steps, 1, 'two states of 4000 bytes fit 10000 bytes; a third does not');
  const huge = H.create({ budget: 10, size: (states) => D.bytes(states.map((s) => s.doc)) });
  huge.reset(big(100)); huge.push(big(100), 'one');
  assert.equal(huge.steps, 1, 'one step back is kept, whatever it costs');
});

test('time: clocks, typed times in several ways, ringtone ranges, names', () => {
  assert.equal(T.clock(62.3456), '1:02.346');
  assert.equal(T.clock(3723.4, 1), '1:02:03.4');
  assert.equal(T.clock(59.9996), '1:00.000');
  assert.equal(T.clock(5, 0), '0:05');
  for (const [s, v] of [['75', 75], ['75.5', 75.5], ['1:15', 75], ['1:15,5', 75.5], ['0:01:15.500', 75.5], ['1m 15s', 75], ['90 s', 90], ['.5', 0.5]]) assert.equal(T.parse(s), v, s);
  for (const s of ['', 'abc', '1:75', '-3', '1:2:3:4']) assert.ok(Number.isNaN(T.parse(s)), s);
  assert.equal(T.span(30), '30.0 s');
  assert.equal(T.span(125), '2:05.0');
  assert.deepEqual(T.ringtone(10, 30, 100), [10, 40]);
  assert.deepEqual(T.ringtone(90, 30, 100), [70, 100], 'moved back to fit');
  assert.deepEqual(T.ringtone(0, 30, 12), [0, 12], 'a short file is all of it');
  assert.deepEqual(T.range(8, 3, 5), [3, 5]);
  assert.equal(T.baseName('My song.final.mp3'), 'My song.final');
  assert.equal(T.outName('a/b: c?', 'mp3'), 'a b c.mp3');
  assert.equal(T.outName('  ', 'wav'), 'Audio.wav');
});

test('peaks: columns zoomed out read the block summary, zoomed in the samples; across segments and past the end', () => {
  const n = 256 * 40, x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = Math.sin(i / 10) * (i < n / 2 ? 0.5 : 1);
  const d = D.whole(D.source([x]), 8000, 'x');
  const wide = P.columns(d, 0, n / 10, 10);
  assert.ok(Math.abs(wide.max[0] - 0.5) < 0.01 && Math.abs(wide.min[0] + 0.5) < 0.01);
  assert.ok(Math.abs(wide.max[9] - 1) < 0.01);
  assert.ok(Math.abs(wide.rms[9] - Math.SQRT1_2) < 0.02, 'rms of a sine');
  const close = P.columns(d, 100, 0.5, 4);
  assert.equal(close.max[0], close.max[1]);
  assert.ok(Math.abs(close.max[0] - x[100]) < 1e-6);
  const cut = D.remove(d, 0, n / 2), c2 = P.columns(cut, 0, n / 4, 4);
  assert.ok(c2.max[0] > 0.9, 'after the cut the loud half comes first');
  assert.equal(c2.max[3], c2.max[3]);
  const past = P.columns(d, n - 10, 5, 4);
  assert.equal(past.max[3], 0, 'past the end is flat');
  assert.equal(P.blocks(d.segs[0].src), P.blocks(d.segs[0].src), 'the summary is made once');
});
