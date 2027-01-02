// Slop Stems' signal processing: the FFT against a plain DFT, the STFT's exact round trip, the instant karaoke (the middle
// taken out, the bass and the sides kept, the two stems adding up to the song) and the stem model's glue with a fake
// network (masks that add up to one, the four stems adding up to the song, the bins above 11 kHz kept).
// Covers: stems/js/core/fft.js, stems/js/core/stft.js, stems/js/core/karaoke.js, stems/js/core/spleeter.js, stems/js/core/sample.js
// Run: node --test tests/node/stems-dsp.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const F = require('../../stems/js/core/fft.js');
const S = require('../../stems/js/core/stft.js');
const K = require('../../stems/js/core/karaoke.js');
const P = require('../../stems/js/core/spleeter.js');
const Sm = require('../../stems/js/core/sample.js');

const rnd = (seed = 9) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const energy = (chs) => chs.reduce((n, c) => n + c.reduce((x, v) => x + v * v, 0), 0);
const dot = (a, b) => a.reduce((n, c, k) => n + c.reduce((x, v, i) => x + v * b[k][i], 0), 0);
const maxDiff = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);
const tone = (len, rate, f, gain = 0.5) => Float32Array.from({ length: len }, (_, i) => gain * Math.sin((2 * Math.PI * f * i) / rate));

test('fft: forward matches a plain DFT, and inverse gives the samples back', () => {
  for (const n of [4, 16, 256, 4096]) {
    const r = rnd(n), x = Array.from({ length: n }, r), f = F.create(n), re = new Float64Array(n / 2 + 1), im = new Float64Array(n / 2 + 1);
    f.forward(x, re, im);
    for (const k of [0, 1, n / 4, n / 2]) {
      let a = 0, b = 0;
      for (let j = 0; j < n; j++) { a += x[j] * Math.cos((2 * Math.PI * j * k) / n); b -= x[j] * Math.sin((2 * Math.PI * j * k) / n); }
      assert.ok(Math.abs(a - re[k]) < 1e-8 && Math.abs(b - im[k]) < 1e-8, `n ${n}, bin ${k}`);
    }
    const out = new Float64Array(n);
    f.inverse(re, im, out);
    assert.ok(maxDiff(out, x) < 1e-12, `round trip at ${n}`);
  }
  assert.equal(F.create(64), F.create(64), 'a size is made once');
  assert.throws(() => F.create(100), /power of two/);
});

test('stft: a periodic Hann window, every sample under four frames, and the signal back to float precision', () => {
  const w = S.hann(8);
  assert.equal(w[0], 0);
  assert.ok(Math.abs(w[4] - 1) < 1e-15 && Math.abs(w[2] - 0.5) < 1e-15, 'periodic, not symmetric');
  const st = S.create(4096, 1024), len = 30000, r = rnd(3), x = Float32Array.from({ length: len }, () => r() * 0.5);
  assert.equal(st.frames(len), Math.ceil((3072 + len) / 1024));
  const re = new Float64Array(st.bins), im = new Float64Array(st.bins), out = new Float32Array(len);
  for (let i = 0; i < st.frames(len); i++) { st.analyse(x, i, re, im); st.synthesise(re, im, i, out); }
  assert.ok(maxDiff(out, x) < 1e-6, 'round trip, the ends included');
  assert.throws(() => S.create(1000, 300), /divide/);
});

test('karaoke: a centred voice goes, the bass below the cut-off and a sound on one side stay', () => {
  const rate = 44100, len = rate * 2;
  const voice = tone(len, rate, 440), bass = tone(len, rate, 55), side = tone(len, rate, 660);
  const v = K.split(voice, voice, rate, {});
  assert.ok(energy(v.instrumental) / energy([voice, voice]) < 1e-4, 'the middle is taken out');
  const b = K.split(bass, bass, rate, {});
  assert.ok(energy(b.instrumental) / energy([bass, bass]) > 0.95, 'the bass is kept (low cut-off 120 Hz)');
  const off = K.split(bass, bass, rate, { low: 0 });
  assert.ok(energy(off.instrumental) / energy([bass, bass]) < 1e-3, 'with no low cut-off it goes too');
  const zero = new Float32Array(len), s = K.split(side, zero, rate, {});
  assert.ok(energy(s.instrumental) / energy([side, zero]) > 0.99, 'a sound on the left only stays');
  const half = K.split(voice, voice, rate, { strength: 0.5 });
  assert.ok(Math.abs(energy(half.instrumental) / energy([voice, voice]) - 0.25) < 0.01, 'half strength: half the amplitude');
  const air = tone(len, rate, 6000), high = K.split(air, air, rate, { high: 3000 });
  assert.ok(energy(high.instrumental) / energy([air, air]) > 0.95, 'above the high cut-off nothing is taken');
});

test('karaoke on the sample song: the lead falls by 9 dB or more, the rest stays, and the stems add up to the song', () => {
  const s = Sm.make(), k = K.split(s.left, s.right, s.rate, {});
  const gain = (p) => dot(k.instrumental, s.parts[p]) / energy(s.parts[p]);
  assert.ok(gain('lead') < 0.36, `lead ${gain('lead').toFixed(3)}`);
  assert.ok(gain('bass') > 0.9 && gain('keys') > 0.85 && gain('drums') > 0.9, `bass ${gain('bass')}, keys ${gain('keys')}, drums ${gain('drums')}`);
  for (let c = 0; c < 2; c++) {
    const mix = c ? s.right : s.left;
    assert.ok(maxDiff(Float32Array.from(mix, (_, i) => k.vocals[c][i] + k.instrumental[c][i]), mix) < 1e-6);
  }
  assert.deepEqual(k.vocals[0], k.vocals[1], 'the centre is the same on both sides');
});

test('karaoke: the settings are checked, the band edges are soft, and a mono song reads as all middle', () => {
  assert.deepEqual(K.clean({ strength: 4, low: -5, high: 'x', focus: 99 }), { strength: 1, low: 0, high: 16000, focus: 8 });
  assert.deepEqual(K.clean({}), K.DEFAULTS);
  assert.equal(K.clean({ low: 900, high: 1000 }).high, 1800, 'the band is at least an octave');
  assert.equal(K.bandWeight(40, 120, 16000), 0);
  assert.equal(K.bandWeight(1000, 120, 16000), 1);
  const edge = K.bandWeight(120, 120, 16000);
  assert.ok(edge > 0.4 && edge < 0.6, 'half way at the cut-off');
  assert.equal(K.bandWeight(20000, 120, 16000), 0);
  const x = tone(5000, 44100, 300), y = tone(5000, 44100, 300).map((v, i) => (i % 2 ? v : -v));
  assert.equal(K.sameness(x, x), 1);
  assert.ok(K.sameness(x, y) < 0.1);
  assert.equal(K.sameness(x, new Float32Array(5000)), 0, 'one side silent');
});

test('the stem model glue: masks add up to one, stems add up to the song, the top of the spectrum is kept', async () => {
  const est = [Float32Array.of(1, 0, 3), Float32Array.of(1, 0, 0), Float32Array.of(2, 0, 4)];
  P.masks(est, 3);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(est[0][i] + est[1][i] + est[2][i] - 1) < 1e-6);
  assert.ok(Math.abs(est[2][0] - 4 / 6) < 1e-6 && Math.abs(est[0][1] - 1 / 3) < 1e-6, 'e² over Σe², an even share of silence');
  const rate = 44100, len = 3 * 512 * 1024 + 777, r = rnd(5);
  const left = Float32Array.from({ length: len }, () => r() * 0.3), right = Float32Array.from(tone(len, rate, 15000), (v, i) => v + left[i] * 0.5);
  assert.equal(P.splits(len), 4);
  const calls = [];
  // a fake network: vocals hear the low bins, drums the rest, bass and other almost nothing
  const infer = async (stem, x) => {
    calls.push(stem);
    assert.equal(x.length, 2 * 512 * 1024);
    return Float32Array.from(x, (v, i) => (stem === 'vocals' ? ((i % 1024) < 200 ? v : 0) : stem === 'drums' ? ((i % 1024) >= 200 ? v : 0) : v * 1e-3));
  };
  let last = 0;
  const out = await P.separate(left, right, infer, { progress: (p) => { assert.ok(p >= last - 1e-9 && p <= 1); last = p; } });
  assert.equal(last, 1);
  assert.deepEqual(calls.slice(0, 4), ['vocals', 'drums', 'bass', 'other']);
  assert.equal(calls.length, 16);
  const sum = [0, 1].map((c) => Float32Array.from({ length: len }, (_, i) => P.STEMS.reduce((n, s) => n + out[s][c][i], 0)));
  assert.ok(maxDiff(sum[0], left) < 1e-5 && maxDiff(sum[1], right) < 1e-5, 'the four stems are the song');
  assert.ok(energy([out.bass[1]]) / energy([right]) < 1e-3, 'a stem the network did not hear is near silent');
  assert.ok(energy([out.drums[1]]) > energy([out.vocals[1]]), 'the 15 kHz tone follows the frame\'s mask (average extension), not zeros');
  await assert.rejects(P.separate(left.subarray(0, 5000), right.subarray(0, 5000), async () => new Float32Array(3)), /wrong size/);
});
