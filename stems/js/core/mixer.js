/* Slop Stems: the mixer's rules, pure, so the player, the export and the tests agree on what is heard. A stem is
 * { id, gain 0..1.5, mute, solo }. When any stem is soloed only the soloed ones play; a muted stem never plays.
 * Pure (no DOM): Node tests load it; a page gets SlopStems.mixer.
 *   SETS                          the stems of each split: original, instant (vocals, instrumental), ai (vocals, drums, bass, other)
 *   fresh(ids, mode)              the stems at their start: all at 100 %; the instant split starts with the vocals muted
 *   heard(stems) → number[]       each stem's gain as heard (0 when silent)
 *   mix(channels, gains, len)     channels: [[l, r] per stem] → [l, r], the stems added at their gains
 *   fit(chs, ceiling = 0.98)      the gain that keeps the mix's peak under the ceiling (1 when it already is)
 *   label(stems, mode) → 'karaoke' | 'vocals' | 'no_vocals' | 'mix' | a stem id   what the mix is, for its file name
 *   fileName(base, what, ext)     'Song (karaoke).wav'
 *   clock(seconds)                '3:05', '1:02:03' */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopStems = root.SlopStems || {}).mixer = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const SETS = { original: ['original'], instant: ['vocals', 'instrumental'], ai: ['vocals', 'drums', 'bass', 'other'] };
  const MAX_GAIN = 1.5;

  const fresh = (ids, mode) => ids.map((id) => ({ id, gain: 1, mute: mode === 'instant' && id === 'vocals', solo: false }));
  function heard(stems) {
    const anySolo = stems.some((s) => s.solo);
    return stems.map((s) => (s.mute || (anySolo && !s.solo) ? 0 : Math.max(0, Math.min(MAX_GAIN, Number(s.gain) || 0))));
  }
  function mix(channels, gains, len) {
    const out = [new Float32Array(len), new Float32Array(len)];
    channels.forEach((chs, k) => {
      const g = gains[k];
      if (!g) return;
      for (let c = 0; c < 2; c++) {
        const src = chs[c] || chs[0], dst = out[c], n = Math.min(len, src.length);
        for (let i = 0; i < n; i++) dst[i] += src[i] * g;
      }
    });
    return out;
  }
  function fit(chs, ceiling = 0.98) {
    let peak = 0;
    for (const c of chs) for (let i = 0; i < c.length; i++) { const v = c[i] < 0 ? -c[i] : c[i]; if (v > peak) peak = v; }
    return peak > ceiling ? ceiling / peak : 1;
  }
  function label(stems, mode) {
    const g = heard(stems), on = stems.filter((s, i) => g[i] > 0).map((s) => s.id);
    if (!on.length) return 'silence';
    if (on.length === stems.length) return mode === 'original' ? 'original' : 'mix';
    if (on.length === 1) return mode === 'instant' && on[0] === 'instrumental' ? 'karaoke' : on[0];
    if (!on.includes('vocals') && stems.some((s) => s.id === 'vocals')) return mode === 'instant' ? 'karaoke' : 'no_vocals';
    return 'mix';
  }
  const fileName = (base, what, ext) => `${String(base || 'Song').replace(/\.[a-z0-9]{1,5}$/i, '').trim() || 'Song'} (${what}).${ext}`;
  function clock(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
  }
  return { SETS, MAX_GAIN, fresh, heard, mix, fit, label, fileName, clock };
});
