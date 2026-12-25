/* Slop Audio: the equaliser's bands and their maths (pure, Node-tested: tests/node/audio-dsp.test.mjs). Classic script:
 * SlopAudio.eq; also a CommonJS module.
 * The sound itself goes through the browser's own filters (BiquadFilterNode in an OfflineAudioContext, js/render.js); this
 * file says which filters (the same RBJ cookbook formulas the Web Audio spec uses), draws the curve the panel shows, and
 * filters in plain code where no audio context is wanted (the anti-alias filter before a faster speed, core/dsp.js).
 *   BANDS, PRESETS, DEFAULTS   bass (low shelf 150 Hz), middle (peak 1 kHz), treble (high shelf 5 kHz), each -12..+12 dB,
 *                              and the low cut (high pass 80 Hz) that takes out rumble and handling noise
 *   clean(o)                   the settings with every value checked; flat(o) true when nothing changes
 *   filters(o)                 [{ type, freq, gain, q }] for BiquadFilterNode (q: the node's Q value; dB for highpass)
 *   coef(f, rate)              the normalised biquad { b0, b1, b2, a1, a2 }
 *   response(fs, rate, freqs)  the gain in dB at each frequency
 *   run(x, fs, rate)           filters one channel (a new Float32Array) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopAudio = root.SlopAudio || {}).eq = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const BANDS = [
    { id: 'bass', type: 'lowshelf', freq: 150 },
    { id: 'mid', type: 'peaking', freq: 1000, q: 0.7 },
    { id: 'treble', type: 'highshelf', freq: 5000 },
  ];
  const DEFAULTS = Object.freeze({ bass: 0, mid: 0, treble: 0, lowcut: false });
  const PRESETS = {
    flat: { bass: 0, mid: 0, treble: 0, lowcut: false },
    bass_boost: { bass: 6, mid: 0, treble: 1, lowcut: false },
    bass_cut: { bass: -8, mid: 0, treble: 0, lowcut: true },
    voice: { bass: -2, mid: 3, treble: 2, lowcut: true },
    bright: { bass: 0, mid: 1, treble: 5, lowcut: false },
    warm: { bass: 3, mid: 0, treble: -4, lowcut: false },
  };
  const LOWCUT = 80, BUTTERWORTH_DB = 20 * Math.log10(Math.SQRT1_2);   // Web Audio reads a high pass Q in dB
  const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : 0; };
  function clean(o = {}) {
    return { bass: num(o.bass, -12, 12), mid: num(o.mid, -12, 12), treble: num(o.treble, -12, 12), lowcut: o.lowcut === true || o.lowcut === 'true' };
  }
  const flat = (o) => { const c = clean(o); return !c.bass && !c.mid && !c.treble && !c.lowcut; };
  function filters(o) {
    const c = clean(o), out = [];
    if (c.lowcut) out.push({ type: 'highpass', freq: LOWCUT, gain: 0, q: BUTTERWORTH_DB });
    for (const b of BANDS) if (c[b.id]) out.push({ type: b.type, freq: b.freq, gain: c[b.id], q: b.q || 1 });
    return out;
  }
  /** The RBJ cookbook biquad, as the Web Audio spec computes it (shelves with slope 1; a pass filter's Q in dB). */
  function coef(f, rate) {
    const w = 2 * Math.PI * Math.min(f.freq, rate * 0.49) / rate, cs = Math.cos(w), sn = Math.sin(w), A = Math.pow(10, (f.gain || 0) / 40);
    let b0, b1, b2, a0, a1, a2;
    if (f.type === 'lowpass' || f.type === 'highpass') {
      const q = Math.pow(10, (f.q == null ? BUTTERWORTH_DB : f.q) / 20), al = sn / (2 * q), lp = f.type === 'lowpass';
      b0 = lp ? (1 - cs) / 2 : (1 + cs) / 2; b1 = lp ? 1 - cs : -(1 + cs); b2 = b0;
      a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al;
    } else if (f.type === 'peaking') {
      const al = sn / (2 * (f.q || 1));
      b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A;
    } else {
      const al = (sn / 2) * Math.SQRT2, r = 2 * Math.sqrt(A) * al, lo = f.type === 'lowshelf';
      if (lo) {
        b0 = A * ((A + 1) - (A - 1) * cs + r); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - r);
        a0 = (A + 1) + (A - 1) * cs + r; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - r;
      } else {
        b0 = A * ((A + 1) + (A - 1) * cs + r); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - r);
        a0 = (A + 1) - (A - 1) * cs + r; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - r;
      }
    }
    return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
  }
  function response(fs, rate, freqs) {
    const cs = fs.map((f) => coef(f, rate));
    return freqs.map((hz) => {
      const w = 2 * Math.PI * hz / rate, c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
      let db = 0;
      for (const k of cs) {
        const nr = k.b0 + k.b1 * c1 + k.b2 * c2, ni = -(k.b1 * s1 + k.b2 * s2);
        const dr = 1 + k.a1 * c1 + k.a2 * c2, di = -(k.a1 * s1 + k.a2 * s2);
        db += 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
      }
      return db;
    });
  }
  /** One channel through the filters, in order (transposed direct form II). */
  function run(x, fs, rate) {
    let y = Float32Array.from(x);
    for (const f of fs) {
      const k = coef(f, rate);
      let z1 = 0, z2 = 0;
      for (let i = 0; i < y.length; i++) {
        const v = y[i], o = k.b0 * v + z1;
        z1 = k.b1 * v - k.a1 * o + z2;
        z2 = k.b2 * v - k.a2 * o;
        y[i] = o;
      }
    }
    return y;
  }
  return { BANDS, PRESETS, DEFAULTS, LOWCUT, clean, flat, filters, coef, response, run };
});
