// Slop Stems' pure parts around the DSP: the mixer's rules (solo, mute, the mix, never clipped, its file name), undo and
// redo, the WAV writer and the MP3 path (with a stand-in encoder), tap tempo, and the stem model's entry in the site's model
// index (licence on the list, Hugging Face at one pinned revision, sizes and SHA-256 of the four files).
// Covers: stems/js/core/mixer.js, stems/js/core/history.js, stems/js/core/wav.js, stems/js/core/tempo.js, stems/js/model.js
// Run: node --test tests/node/stems-app.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const M = require('../../stems/js/core/mixer.js');
const H = require('../../stems/js/core/history.js');
const W = require('../../stems/js/core/wav.js');
const T = require('../../stems/js/core/tempo.js');
const Model = require('../../stems/js/model.js');
const R = require('../../aitools/model-registry.js');

test('mixer: solo wins over the rest, mute always silences, gains stay in 0..150 %', () => {
  const s = M.fresh(M.SETS.ai, 'ai');
  assert.deepEqual(M.heard(s), [1, 1, 1, 1]);
  s[1].solo = true; s[2].solo = true; s[2].mute = true; s[0].gain = 3;
  assert.deepEqual(M.heard(s), [0, 1, 0, 0]);
  s[1].solo = false; s[2].solo = false;
  assert.deepEqual(M.heard(s), [1.5, 1, 0, 1]);
  const k = M.fresh(M.SETS.instant, 'instant');
  assert.deepEqual(k.map((x) => x.mute), [true, false], 'the instant split starts as karaoke');
});

test('mixer: the mix adds the stems at their gains, and fit keeps it under full scale', () => {
  const a = [Float32Array.of(0.5, -0.5, 0.2), Float32Array.of(0.1, 0.1, 0.1)], b = [Float32Array.of(0.4, 0.6, 0), Float32Array.of(0, 0, 0)];
  const out = M.mix([a, b], [1, 0.5], 3);
  assert.deepEqual(Array.from(out[0], (v) => Math.round(v * 100) / 100), [0.7, -0.2, 0.2]);
  assert.deepEqual(Array.from(out[1], (v) => Math.round(v * 100) / 100), [0.1, 0.1, 0.1]);
  assert.equal(M.fit(out), 1);
  assert.ok(Math.abs(M.fit([Float32Array.of(0, -1.96)]) - 0.5) < 1e-6);
  assert.equal(M.mix([a], [0], 3)[0][0], 0, 'a silent stem adds nothing');
});

test('mixer: what the mix is called, and its file name', () => {
  const ai = M.fresh(M.SETS.ai, 'ai');
  assert.equal(M.label(ai, 'ai'), 'mix');
  ai[0].mute = true;
  assert.equal(M.label(ai, 'ai'), 'no_vocals');
  ai[1].solo = true;
  assert.equal(M.label(ai, 'ai'), 'drums');
  const k = M.fresh(M.SETS.instant, 'instant');
  assert.equal(M.label(k, 'instant'), 'karaoke');
  k[0].mute = false; k[1].mute = true;
  assert.equal(M.label(k, 'instant'), 'vocals');
  k[0].mute = true;
  assert.equal(M.label(k, 'instant'), 'silence');
  assert.equal(M.label(M.fresh(['original'], 'original'), 'original'), 'original');
  assert.equal(M.fileName('My song.mp3', 'karaoke', 'wav'), 'My song (karaoke).wav');
  assert.equal(M.fileName('', 'drums', 'mp3'), 'Song (drums).mp3');
  assert.deepEqual([0, 65.4, 3600 + 62].map(M.clock), ['0:00', '1:05', '1:01:02']);
});

test('history: undo and redo, a dragged slider is one step, a new edit clears redo', () => {
  let now = 0;
  const h = H.create({ now: () => now });
  assert.equal(h.undo({ v: 1 }), null);
  h.record({ v: 1 }, 'gain:0'); now += 100;
  h.record({ v: 2 }, 'gain:0'); now += 100;   // the same slider, moments later: the same step
  h.record({ v: 3 }, 'mute');
  assert.deepEqual(h.undo({ v: 4 }), { v: 3 });
  assert.deepEqual(h.undo({ v: 3 }), { v: 1 });
  assert.equal(h.canUndo(), false);
  assert.deepEqual(h.redo({ v: 1 }), { v: 3 });
  h.record({ v: 3 }, null);
  assert.equal(h.canRedo(), false);
  now += 5000; h.record({ v: 5 }, 'gain:0'); now += 5000; h.record({ v: 6 }, 'gain:0');
  assert.deepEqual(h.undo({ v: 7 }), { v: 6 }, 'a second apart: two steps');
  const s = { mix: [{ gain: 1 }] };
  h.record(s, null); s.mix[0].gain = 0;
  assert.equal(h.undo(s).mix[0].gain, 1, 'states are copied, not kept by reference');
});

test('wav: a 16-bit stereo RIFF file, the samples interleaved, scaled and clipped', () => {
  const b = W.wav([Float32Array.of(0, 1, -1, 2), Float32Array.of(0.5, -0.5, 0, -2)], 44100, 1);
  const v = new DataView(b.buffer);
  assert.equal(String.fromCharCode(...b.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...b.slice(8, 12)), 'WAVE');
  assert.equal(v.getUint16(22, true), 2); assert.equal(v.getUint32(24, true), 44100); assert.equal(v.getUint16(34, true), 16);
  assert.equal(v.getUint32(40, true), 16); assert.equal(b.length, 44 + 16);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((i) => v.getInt16(44 + 2 * i, true)), [0, 16383, 32767, -16384, -32768, 0, 32767, -32768]);
  assert.equal(new DataView(W.wav([Float32Array.of(1)], 8000, 0.5).buffer).getInt16(44, true), 16383, 'the gain applies');
});

test('mp3: the samples go to the encoder in 1152-sample blocks, as 16-bit, and the parts are joined', () => {
  const calls = [];
  const lamejs = { Mp3Encoder: function (ch, rate, kbps) {
    calls.push(['new', ch, rate, kbps]);
    this.encodeBuffer = (l, r) => { calls.push(['buf', l.length, r && r.length, l[0]]); return new Int8Array([1, 2]); };
    this.flush = () => new Int8Array([9]);
  } };
  const n = 1152 * 2 + 10, x = new Float32Array(n).fill(0.5);
  const out = W.mp3(lamejs, [x, x], 44100, 192, 1);
  assert.deepEqual(calls[0], ['new', 2, 44100, 192]);
  assert.deepEqual(calls.slice(1).map((c) => c[1]), [1152, 1152, 10]);
  assert.equal(calls[1][3], 16383);
  assert.deepEqual(Array.from(out), [1, 2, 1, 2, 1, 2, 9]);
});

test('tap tempo: the median of the last taps, a long pause starts again', () => {
  assert.equal(T.fromTaps([0, 500]), null);
  assert.equal(T.fromTaps([0, 500, 1000, 1500]), 120);
  assert.equal(T.fromTaps([0, 500, 1010, 1500, 2000]), 120, 'one late tap does not move it');
  assert.equal(T.fromTaps([0, 400, 800, 5000, 5600, 6200]), 100, 'after a pause of over 2 seconds only the new taps count');
  assert.equal(T.fromTaps([0, 461, 922, 1383]), 130.2);
});

test('the stem model: in the model index with an allowed licence, four files pinned to one Hugging Face revision', () => {
  const e = Model.ENTRY;
  assert.deepEqual(R.problems(R.MODELS.concat([e])), [], 'a sound entry beside every other model');
  assert.ok(R.LICENCES[e.licence], 'a licence the index allows');
  assert.equal(e.files.length, 4);
  assert.deepEqual(e.files.map((f) => f.name), ['vocals.fp16.onnx', 'drums.fp16.onnx', 'bass.fp16.onnx', 'other.fp16.onnx']);
  for (const f of e.files) {
    assert.ok(f.url.startsWith(`https://huggingface.co/Best-Practice/spleeter-4stems-onnx/resolve/${Model.REVISION}/`), f.url);
    assert.ok(R.allowedUrl(f.url));
    assert.ok(f.size > 19e6 && f.size < 20e6, 'under the 20 MB a file of the site may be');
  }
  assert.match(Model.REVISION, /^[0-9a-f]{40}$/, 'a commit, never a branch');
  assert.equal(Model.bytes(), 78856560);
  assert.equal(R.downloadBytes(e), Model.bytes());
  assert.equal(R.formatSize(Model.bytes()), '75 MB');
  assert.equal(typeof e.name, 'string'); assert.ok(e.arch.length > 20 && e.sourceNote.includes('Deezer'));
  assert.deepEqual(Model.FILES, { vocals: 'vocals.fp16.onnx', drums: 'drums.fp16.onnx', bass: 'bass.fp16.onnx', other: 'other.fp16.onnx' });
});
