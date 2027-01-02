// Slop Audio's effects on plain numbers: volume, normalise, fades, reverse, crossfade and resampling (audio/js/core/dsp.js),
// the equaliser's filters and curve (core/eq.js), speed and pitch by WSOLA (core/stretch.js), the FFT (core/fft.js), noise
// reduction (core/denoise.js) and the pacing of long work (core/pace.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PC = require('../../audio/js/core/pace.js');
const D = require('../../audio/js/core/dsp.js');
const EQ = require('../../audio/js/core/eq.js');
const S = require('../../audio/js/core/stretch.js');
const F = require('../../audio/js/core/fft.js');
const N = require('../../audio/js/core/denoise.js');

const RATE = 44100;
const sine = (hz, sec, amp = 0.5, rate = RATE) => Float32Array.from({ length: Math.round(sec * rate) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));
const rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
/** The strongest frequency of x, by counting the rising zero crossings. */
const pitch = (x, rate = RATE) => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) n++; return (n * rate) / x.length; };
const noise = (n, amp, seed = 3) => Float32Array.from({ length: n }, () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1) * amp);

test('volume, peak and normalise: dB in, the loudest sample where it was asked', () => {
  const x = [sine(440, 0.1, 0.25)];
  assert.ok(Math.abs(D.peak(D.gain(x, 6)) - 0.25 * 1.9953) < 1e-3);
  assert.ok(Math.abs(D.toDb(D.peak(D.normalise(x, -1))) + 1) < 1e-3);
  assert.equal(D.peak(D.normalise([new Float32Array(10)])), 0, 'silence stays silent');
  assert.equal(D.clip(D.gain(x, 18)), D.gain(x, 18)[0].filter((v) => Math.abs(v) > 1).length);
  assert.notEqual(D.gain(x, 0)[0], x[0], 'a new array');
});

test('fades: in from silence, out to silence, the curve shapes the middle; short fades at the ends of a cut', () => {
  const x = [new Float32Array(101).fill(1)];
  const lin = D.fade(x, 'in', 'linear')[0], smooth = D.fade(x, 'in', 'smooth')[0], out = D.fade(x, 'out', 'slow')[0];
  assert.equal(lin[0], 0); assert.equal(lin[100], 1); assert.ok(Math.abs(lin[50] - 0.5) < 1e-6);
  assert.ok(Math.abs(smooth[50] - Math.SQRT1_2) < 1e-6, 'equal power at the middle');
  assert.equal(out[0], 1); assert.equal(out[100], 0); assert.ok(Math.abs(out[50] - 0.25) < 1e-6);
  const ends = D.fadeEnds(x, 10)[0];
  assert.equal(ends[0], 0); assert.equal(ends[100], 0); assert.equal(ends[50], 1);
});

test('reverse, mono, silence and crossfade', () => {
  assert.deepEqual([...D.reverse([Float32Array.from([1, 2, 3])])[0]], [3, 2, 1]);
  assert.deepEqual([...D.mono([Float32Array.from([1, 0]), Float32Array.from([0, 1])])[0]], [0.5, 0.5]);
  assert.equal(D.silence(5, 2).length, 2);
  const a = [new Float32Array(100).fill(1)], b = [new Float32Array(50).fill(-1)];
  const x = D.crossfade(a, b, 'linear')[0];
  assert.equal(x.length, 50);
  assert.equal(x[0], 1); assert.equal(x[49], -1); assert.ok(Math.abs(x[24] + x[25]) < 0.05);
});

test('resample: twice as fast is half as long and an octave up; nothing above the new Nyquist folds back', async () => {
  const x = [sine(440, 1)];
  const up = (await D.resample(x, 2, RATE))[0];
  assert.equal(up.length, RATE / 2);
  assert.ok(Math.abs(pitch(up) - 880) < 6, 'pitch ' + pitch(up));
  const slow = (await D.resample(x, 0.5, RATE))[0];
  assert.equal(slow.length, RATE * 2);
  assert.ok(Math.abs(pitch(slow) - 220) < 4);
  const high = (await D.resample([sine(15000, 0.5)], 2, RATE))[0];   // 15 kHz played twice as fast would be 30 kHz
  assert.ok(rms(high, 1000, high.length - 1000) < 0.02, 'filtered, not folded to 14.1 kHz: ' + rms(high));
});

test('equaliser: bands checked, flat is flat, the curve shows each band where it is, and the filter does what the curve says', () => {
  assert.deepEqual(EQ.clean({ bass: 40, mid: 'x', treble: -3, lowcut: 'true' }), { bass: 12, mid: 0, treble: -3, lowcut: true });
  assert.ok(EQ.flat({}) && !EQ.flat(EQ.PRESETS.voice));
  const fs = EQ.filters({ bass: 6, treble: -6, lowcut: true });
  assert.deepEqual(fs.map((f) => f.type), ['highpass', 'lowshelf', 'highshelf']);
  const [mid, hi, rumble] = EQ.response(fs, RATE, [1000, 15000, 20]);
  const lo = EQ.response(EQ.filters({ bass: 6 }), RATE, [60])[0];
  assert.ok(lo > 4 && lo < 6.1, 'bass up ' + lo);
  assert.ok(Math.abs(mid) < 1, 'middle about flat ' + mid);
  assert.ok(hi < -5, 'treble down ' + hi);
  assert.ok(rumble < -15, 'rumble cut ' + rumble);
  const peak = EQ.response(EQ.filters({ mid: 9 }), RATE, [1000])[0];
  assert.ok(Math.abs(peak - 9) < 0.01, 'a peak filter gives its gain at its centre');
  const y = EQ.run(sine(15000, 0.3), EQ.filters({ treble: -6 }), RATE);
  assert.ok(Math.abs(20 * Math.log10(rms(y, 2000) / rms(sine(15000, 0.3), 2000)) - hi) < 0.6);
});

test('stretch: the same pitch at another speed; speedPitch moves the pitch by semitones and keeps the length', async () => {
  const x = [sine(330, 2), sine(330, 2, 0.3)];
  const fast = await S.stretch(x, 1.5, RATE);
  assert.equal(fast[0].length, Math.round((2 * RATE) / 1.5));
  assert.ok(Math.abs(pitch(fast[0]) - 330) < 8, 'pitch kept ' + pitch(fast[0]));
  assert.ok(Math.abs(rms(fast[0], 5000, fast[0].length - 5000) - 0.5 / Math.SQRT2) < 0.03, 'no dips at the joins');
  assert.ok(Math.abs(rms(fast[1], 5000, fast[1].length - 5000) / rms(fast[0], 5000, fast[0].length - 5000) - 0.6) < 0.02, 'the channels keep their balance');
  const slow = await S.stretch(x, 0.75, RATE);
  assert.ok(Math.abs(pitch(slow[0]) - 330) < 8);
  const up = await S.speedPitch(x, RATE, { speed: 1, semitones: 12 });
  assert.ok(Math.abs(up[0].length - 2 * RATE) <= 1);
  assert.ok(Math.abs(pitch(up[0]) - 660) < 14, 'an octave up ' + pitch(up[0]));
  const tape = await S.speedPitch(x, RATE, { speed: 2, keepPitch: false });
  assert.ok(Math.abs(pitch(tape[0]) - 660) < 10 && tape[0].length === RATE, 'like a tape: faster and higher');
  assert.ok(S.same({ speed: 1 }) && !S.same({ semitones: -2 }));
  assert.deepEqual(S.clean({ speed: 9, semitones: -40, keepPitch: 'false' }), { speed: 4, keepPitch: false, semitones: -12 });
  assert.equal(S.frameSize(44100), 2048);
});

test('fft: a sine has one line; forward then inverse gives the input back', () => {
  const n = 1024, re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = Math.cos((2 * Math.PI * 64 * i) / n);
  F.forward(re, im);
  const mag = (k) => Math.hypot(re[k], im[k]);
  assert.ok(Math.abs(mag(64) - n / 2) < 1e-6 && mag(63) < 1e-6 && Math.abs(mag(n - 64) - n / 2) < 1e-6);
  const x = Float64Array.from({ length: 256 }, (_, i) => Math.sin(i * 0.37) + (i % 7) / 9), r = Float64Array.from(x), z = new Float64Array(256);
  F.forward(r, z); F.inverse(r, z);
  assert.ok(r.every((v, i) => Math.abs(v - x[i]) < 1e-9));
  assert.throws(() => F.forward(new Float64Array(100), new Float64Array(100)));
});

test('noise reduction: hiss under a tone goes down by about the amount, the tone stays; a learned profile works too', async () => {
  const n = 2 * RATE, tone = sine(500, 2, 0.4), hiss = noise(n, 0.05);
  const mixed = new Float32Array(n);
  for (let i = 0; i < n; i++) mixed[i] = i < RATE / 2 ? hiss[i] : hiss[i] + tone[i];   // half a second of hiss alone first
  const out = (await N.reduce([mixed], RATE, { amount: 18 }))[0];
  const before = rms(mixed, 2000, RATE / 2 - 2000), after = rms(out, 2000, RATE / 2 - 2000);
  assert.ok(20 * Math.log10(after / before) < -12, `the hiss alone: ${(20 * Math.log10(after / before)).toFixed(1)} dB`);
  const keep = rms(out, RATE, n - 4000) / rms(tone, RATE, n - 4000);
  assert.ok(keep > 0.9 && keep < 1.1, 'the tone is kept: ' + keep);
  const prof = await N.learn([hiss.subarray(0, RATE / 2)], RATE);
  assert.equal(prof.n, 2048);
  const st = await N.reduce([mixed, mixed], RATE, { amount: 12, profile: prof });
  assert.equal(st.length, 2);
  assert.ok(Math.abs(st[0][30000] - st[1][30000]) < 1e-6, 'one gain for both channels');
  assert.ok(20 * Math.log10(rms(st[0], 2000, RATE / 2 - 2000) / before) < -8);
  assert.equal(await N.learn([new Float32Array(RATE)], RATE), null, 'silence teaches nothing');
  assert.deepEqual(N.clean({ amount: 99, sensitivity: 0 }), { amount: 36, sensitivity: 1 });
  const same = (await N.reduce([mixed], RATE, { amount: 0 }))[0];
  assert.deepEqual([...same.subarray(0, 50)], [...mixed.subarray(0, 50)]);
});

test('pace: long work reports progress, gives the page a turn, and stops when cancelled', async () => {
  const seen = [], ac = new AbortController(), tick = PC.pace({ progress: (p) => seen.push(p), signal: ac.signal, every: 0 });
  await tick(0.25); await tick(0.5);
  assert.deepEqual(seen, [0.25, 0.5]);
  tick.done();
  assert.equal(seen.pop(), 1);
  ac.abort();
  await assert.rejects(tick(0.6), (e) => e.name === 'AbortError');
  const x = new Float32Array(RATE * 3);
  const ac2 = new AbortController();
  const job = S.stretch([x], 1.3, RATE, PC.pace({ signal: ac2.signal, every: 0 }));
  ac2.abort();
  await assert.rejects(job, (e) => e.name === 'AbortError');
});
