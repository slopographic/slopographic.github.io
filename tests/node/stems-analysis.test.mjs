// Slop Stems' tempo and key finder, pure DSP: click tracks at known tempos (and where their beats fall), the sample song
// (120 BPM, A minor), chords in known keys (and a little out of tune), the Camelot wheel, and silence or noise (no answer).
// Covers: stems/js/core/tempo.js, stems/js/core/key.js, stems/js/core/analysis.js, stems/js/core/sample.js
// Run: node --test tests/node/stems-analysis.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const T = require('../../stems/js/core/tempo.js');
const K = require('../../stems/js/core/key.js');
const A = require('../../stems/js/core/analysis.js');
const Sm = require('../../stems/js/core/sample.js');

const rnd = (seed = 11) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
/** A click on every beat from `first` seconds, with an accent on each bar's first beat. */
function clicks(bpm, secs = 20, first = 0.3, rate = 44100) {
  const x = new Float32Array(Math.round(secs * rate));
  for (let b = first, n = 0; b < secs - 0.1; b += 60 / bpm, n++) {
    const s0 = Math.round(b * rate), g = n % 4 ? 0.5 : 1;
    for (let i = 0; i < 600; i++) x[s0 + i] += g * Math.sin(i * 0.3) * Math.exp(-i / 90);
  }
  return x;
}
/** Chords as sums of a few harmonics: [[midi notes], seconds] in turn, cents off A = 440 Hz. */
function chords(list, cents = 0, rate = 22050) {
  const total = list.reduce((n, [, s]) => n + s, 0), x = new Float32Array(Math.round(total * rate));
  let at = 0;
  for (const [notes, secs] of list) {
    const n = Math.round(secs * rate);
    for (const m of notes) {
      const f = 440 * Math.pow(2, (m - 69 + cents / 100) / 12);
      for (let i = 0; i < n; i++) for (let h = 1; h <= 4; h++) x[at + i] += (0.1 / h) * Math.sin((2 * Math.PI * f * h * i) / rate);
    }
    at += n;
  }
  return { x, rate };
}

test('tempo: click tracks from 70 to 160 BPM, and the first beat', () => {
  for (const bpm of [70, 85, 96, 100, 120, 128, 140, 160]) {
    const m = A.mono(clicks(bpm), null, 44100), r = T.detect(m.x, m.rate);
    assert.equal(r.bpm, bpm, `${bpm} BPM read as ${r.bpm}`);
    assert.ok(Math.abs(r.beat - 0.3) < 0.03, `${bpm}: first beat at ${r.beat}`);
    assert.equal(r.half, bpm / 2); assert.equal(r.double, bpm * 2);
    assert.ok(r.confidence > 0.5, `${bpm}: confidence ${r.confidence}`);
  }
});

test('tempo: a tempo between whole numbers keeps its tenth', () => {
  const m = A.mono(clicks(123.5, 30), null, 44100), r = T.detect(m.x, m.rate);
  assert.ok(Math.abs(r.bpm - 123.5) <= 0.1, `read ${r.bpm}`);
});

test('tempo: silence has none, and plain noise is not sure', () => {
  assert.equal(T.detect(new Float32Array(22050 * 10), 22050), null);
  const r = rnd(4), noise = Float32Array.from({ length: 22050 * 10 }, () => r() * 0.3), got = T.detect(noise, 22050);
  assert.ok(!got || got.confidence < 0.5, `noise: ${JSON.stringify(got)}`);
});

test('key: chords in C major, A minor, E♭ major and F♯ minor', () => {
  const C = [[[48, 60, 64, 67], 2], [[53, 65, 69, 72], 2], [[55, 67, 71, 74], 2], [[48, 60, 64, 67], 2]];   // C F G C
  const Am = [[[45, 57, 60, 64], 2], [[50, 62, 65, 69], 2], [[52, 64, 68, 71], 2], [[45, 57, 60, 64], 2]];  // Am Dm E Am
  const shift = (list, k) => list.map(([n, s]) => [n.map((m) => m + k), s]);
  const read = (list, cents) => { const c = chords(list, cents); return K.detect(c.x, c.rate); };
  let k = read(C);
  assert.equal(`${k.note} ${k.mode}`, 'C major'); assert.equal(k.camelot, '8B');
  assert.deepEqual([k.relative.note, k.relative.mode], ['A', 'minor']);
  k = read(Am);
  assert.equal(`${k.note} ${k.mode}`, 'A minor'); assert.equal(k.camelot, '8A');
  k = read(shift(C, 3));
  assert.equal(`${k.note} ${k.mode}`, 'E♭ major'); assert.equal(k.camelot, '5B');
  k = read(shift(Am, -3));
  assert.equal(`${k.note} ${k.mode}`, 'F♯ minor'); assert.equal(k.camelot, '11A');
  k = read(Am, 35);
  assert.equal(`${k.note} ${k.mode}`, 'A minor', 'a third of a semitone sharp still reads as A minor');
  assert.ok(k.confidence > 0.3 && k.ranked.length === 5);
});

test('key: names and the Camelot wheel', () => {
  assert.deepEqual([0, 1, 6, 8, 10].map((n) => K.noteName(n, 'major')), ['C', 'D♭', 'F♯', 'A♭', 'B♭']);
  assert.deepEqual([1, 3, 8].map((n) => K.noteName(n, 'minor')), ['C♯', 'E♭', 'G♯']);
  assert.deepEqual([0, 7, 2, 11, 6, 5].map((n) => K.camelot(n, 'major')), ['8B', '9B', '10B', '1B', '2B', '7B']);
  assert.deepEqual([9, 4, 0, 2].map((n) => K.camelot(n, 'minor')), ['8A', '9A', '5A', '7A']);
  assert.equal(K.estimate(new Float64Array(12)), null, 'silence');
  assert.equal(K.estimate(new Float64Array(12).fill(1)), null, 'every note at once');
});

test('the sample song: 120 BPM in A minor, stereo, its parts adding up to it, the same every time', () => {
  const s = Sm.make();
  assert.equal(s.rate, 44100);
  assert.equal(s.left.length, 16 * 44100);
  const a = A.analyse(s.left, s.right, s.rate);
  assert.equal(a.tempo.bpm, 120);
  assert.equal(`${a.key.note} ${a.key.mode}`, 'A minor');
  assert.equal(A.confidence(a.tempo.confidence), 'high');
  assert.equal(Math.round(a.seconds), 16);
  for (const i of [1000, 300000, 700000]) {
    const sum = Object.values(s.parts).reduce((n, p) => n + p[0][i], 0);
    assert.ok(Math.abs(sum - s.left[i]) < 1e-6);
  }
  assert.deepEqual(s.parts.lead[0], s.parts.lead[1], 'the lead is in the middle');
  assert.equal(Sm.make().left[123456], s.left[123456]);
  assert.ok(s.left.reduce((m, v) => Math.max(m, Math.abs(v)), 0) <= 0.9 + 1e-6);
});

test('analysis: mono at about 22 kHz, and the confidence words', () => {
  const l = Float32Array.from({ length: 48000 }, (_, i) => i % 2), m = A.mono(l, null, 48000);
  assert.equal(m.rate, 24000); assert.equal(m.x.length, 24000); assert.equal(m.x[5], 0.5);
  assert.equal(A.mono(l, l, 22050).rate, 22050);
  assert.deepEqual([0.9, 0.4, 0.1].map(A.confidence), ['high', 'medium', 'low']);
});
