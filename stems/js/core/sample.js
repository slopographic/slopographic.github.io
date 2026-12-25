/* Slop Stems: the sample song, made in the page (the same 16 seconds every time, nothing to download): 120 BPM in A minor,
 * eight bars of Am, Dm, E and Am twice. A sung-sounding lead (a voice-like tone: harmonics shaped by the formants of a, o
 * and e, with vibrato) in the middle; a bass in the middle too (the karaoke keeps it, it is below the cut-off); chords on
 * the left and stabs on the right (wide, so they stay); a kick on every beat, a snare on 2 and 4 a little to the left and
 * hi-hats on the eighths to the right. The drop zone's "Try a sample song" and the tests use it; the tests also use its
 * parts (they add up to the song). Pure (no DOM): Node tests load it; a page gets SlopStems.sample.
 *   make(o) → { rate, left, right, parts: { lead, bass, drums, keys } (each [l, r]), bpm: 120, key: 'A minor' }
 *     o: { rate (44100), bars (8) } */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).sample = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const BPM = 120, TAU = 2 * Math.PI, SIZE = 2048;
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  // the chords (MIDI notes) and the bass root of each bar; the lead's notes as [beat, length in beats, MIDI note, vowel]
  const CHORDS = [[57, 60, 64], [62, 65, 69], [64, 68, 71], [57, 60, 64]];
  const ROOTS = [33, 38, 40, 33];
  const LEAD = [[0, 1, 69, 0], [1, 0.5, 72, 1], [1.5, 0.5, 71, 1], [2, 2, 69, 2], [4, 1, 74, 0], [5, 1, 72, 1], [6, 2, 69, 0],
    [8, 1, 71, 2], [9, 1, 68, 1], [10, 2, 64, 0], [12, 1, 69, 0], [13, 0.5, 71, 2], [13.5, 0.5, 72, 1], [14, 2, 69, 0]];
  const VOWELS = [[[800, 80, 1], [1150, 90, 0.5], [2900, 120, 0.25]], [[500, 70, 1], [900, 80, 0.45], [2600, 110, 0.15]], [[400, 60, 1], [2000, 100, 0.4], [2600, 120, 0.3]]];

  function rnd(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1; }
  const env = (t, len, a, r) => (t < 0 || t > len + r ? 0 : t < a ? t / a : t <= len ? 1 : 1 - (t - len) / r);

  /** One cycle of a waveform with these harmonic amplitudes (a table read at any pitch, much faster than a sine each). */
  function table(amps, phase) {
    const w = new Float32Array(SIZE + 1);
    for (let j = 0; j <= SIZE; j++) {
      let s = 0;
      for (let h = 0; h < amps.length; h++) s += amps[h] * Math.sin((TAU * (h + 1) * j) / SIZE + (phase ? h + 1 : 0));
      w[j] = s;
    }
    return w;
  }
  const read = (w, ph) => { const x = (ph - Math.floor(ph)) * SIZE, i = x | 0; return w[i] + (w[i + 1] - w[i]) * (x - i); };

  /** A voice-like note: harmonics of f0 (with vibrato), each as loud as the vowel's formants make it. */
  function voice(out, rate, start, secs, midi, vowel, gain) {
    const f0 = hz(midi), n = Math.ceil((secs + 0.12) * rate), s0 = Math.round(start * rate), V = VOWELS[vowel];
    const amps = [];
    for (let h = 1; h * f0 < 5000; h++) {
      const f = h * f0;
      let a = 0;
      for (const [F, B, g] of V) a += g / (1 + ((f - F) / B) * ((f - F) / B));
      amps.push((a + 0.02) / Math.sqrt(h));
    }
    const w = table(amps, false);
    let ph = 0;
    for (let i = 0; i < n && s0 + i < out.length; i++) {
      const tm = i / rate, vib = 1 + 0.006 * Math.sin(TAU * 5.2 * tm) * Math.min(1, tm / 0.3);
      ph += (f0 * vib) / rate;
      out[s0 + i] += read(w, ph) * gain * env(tm, secs, 0.03, 0.1);
    }
  }
  /** A soft saw (six harmonics) for the chords. */
  let SAW = null, SINE = null, BASS = null;
  function saw(out, rate, start, secs, f, gain, detune) {
    const n = Math.ceil((secs + 0.2) * rate), s0 = Math.round(start * rate), g = (f * (1 + detune)) / rate;
    SAW = SAW || table([1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6], true);
    for (let i = 0; i < n && s0 + i < out.length; i++) out[s0 + i] += read(SAW, i * g) * gain * env(i / rate, secs, 0.02, 0.2);
  }
  function kick(l, r, rate, start, gain) {
    SINE = SINE || table([1], false);
    const s0 = Math.round(start * rate), n = Math.round(0.35 * rate);
    let ph = 0;
    for (let i = 0; i < n && s0 + i < l.length; i++) {
      const tm = i / rate;
      ph += (48 + 90 * Math.exp(-tm * 30)) / rate;
      const v = read(SINE, ph) * Math.exp(-tm * 9) * gain;
      l[s0 + i] += v; r[s0 + i] += v;
    }
  }
  function noiseHit(l, r, rate, start, secs, gain, pan, tone, noise, bright) {
    const s0 = Math.round(start * rate), n = Math.round(secs * rate);
    let last = 0;
    for (let i = 0; i < n && s0 + i < l.length; i++) {
      const tm = i / rate, w = noise(), hp = bright ? w - last : w;
      last = w;
      const v = (hp * 0.8 + (tone ? Math.sin(TAU * tone * tm) * 0.5 : 0)) * Math.exp(-tm / (secs / 5)) * gain;
      l[s0 + i] += v * (1 - pan); r[s0 + i] += v * pan;
    }
  }

  function make(o = {}) {
    const rate = o.rate || 44100, bars = o.bars || 8, beat = 60 / BPM, len = Math.round(bars * 4 * beat * rate);
    const part = () => [new Float32Array(len), new Float32Array(len)];
    const lead = part(), bass = part(), drums = part(), keys = part(), noise = rnd(12345);
    for (let bar = 0; bar < bars; bar++) {
      const t0 = bar * 4 * beat, ch = CHORDS[bar % 4];
      for (const m of ch) saw(keys[0], rate, t0, 4 * beat - 0.05, hz(m), 0.05, 0);   // the chords on the left
      for (let e = 0; e < 8; e += 2) for (const m of ch) saw(keys[1], rate, t0 + (e + 1) * beat / 2, beat / 2 - 0.05, hz(m + 12), 0.04, 0.004);
      for (let e = 0; e < 8; e++) {   // the bass on the eighths, a sine with a little of its octave
        const s0 = Math.round((t0 + (e * beat) / 2) * rate), n = Math.round((beat / 2 - 0.02) * rate), f = hz(ROOTS[bar % 4]) / rate;
        BASS = BASS || table([1, 0.25], false);
        for (let i = 0; i < n && s0 + i < len; i++) {
          const v = read(BASS, i * f) * 0.32 * env(i / rate, beat / 2 - 0.06, 0.005, 0.04);
          bass[0][s0 + i] += v; bass[1][s0 + i] += v;
        }
      }
      for (let b = 0; b < 4; b++) {
        kick(drums[0], drums[1], rate, t0 + b * beat, 0.55);
        if (b % 2 === 1) noiseHit(drums[0], drums[1], rate, t0 + b * beat, 0.2, 0.3, 0.2, 190, noise, false);
      }
      for (let e = 0; e < 8; e++) noiseHit(drums[0], drums[1], rate, t0 + (e * beat) / 2, 0.05, 0.12, 0.85, 0, noise, true);
    }
    for (let rep = 0; rep * 16 < bars * 4; rep++) {
      for (const [b, d, m, v] of LEAD) if (rep * 16 + b < bars * 4) voice(lead[0], rate, (rep * 16 + b) * beat, d * beat - 0.04, m, v, 0.11);
    }
    lead[1].set(lead[0]);   // the voice is in the middle: the same on both sides
    const left = new Float32Array(len), right = new Float32Array(len), parts = { lead, bass, drums, keys };
    let peak = 0;
    for (const p of Object.values(parts)) for (let i = 0; i < len; i++) { left[i] += p[0][i]; right[i] += p[1][i]; }
    for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    const g = peak > 0.9 ? 0.9 / peak : 1;
    if (g !== 1) for (const a of [left, right, ...Object.values(parts).flat()]) for (let i = 0; i < len; i++) a[i] *= g;
    return { rate, left, right, parts, bpm: BPM, key: 'A minor' };
  }
  return { make, BPM };
});
