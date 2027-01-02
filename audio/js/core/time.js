/* Slop Audio: times, ranges and names (pure, Node-tested: tests/node/audio-doc.test.mjs). Classic script: SlopAudio.time;
 * also a CommonJS module.
 *   clock(sec, places = 3)    '1:02.345', '1:02:03.4' past an hour; places 0 gives '1:02'
 *   parse(text)               seconds from '75', '75.5', '1:15', '1:15,5', '0:01:15.500', '1m 15s', '90 s' (NaN when unreadable)
 *   span(sec)                 a length in words' figures: '30.0 s', '2:05.0'
 *   RINGTONE, RING_LENGTHS    the ringtone length offered first (30 s) and the choices (iPhone takes up to 40 s)
 *   ringtone(from, len, total)  [a, b] seconds: len long from `from`, moved back to fit before the end
 *   range(a, b, total)        [a, b] in order, inside 0..total
 *   baseName(name), outName(base, ext)   'Song.mp3' → 'Song'; a file name with no characters a file system refuses */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopAudio = root.SlopAudio || {}).time = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const pad = (n, w) => String(n).padStart(w, '0');
  function clock(sec, places = 3) {
    const neg = sec < 0;
    let s = Math.abs(Number(sec) || 0);
    const unit = Math.pow(10, places);
    s = Math.round(s * unit) / unit;
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), rest = s - h * 3600 - m * 60;
    let sec2 = places ? rest.toFixed(places) : String(Math.floor(rest));
    if (Number(sec2) >= 60) sec2 = places ? (59.999).toFixed(places) : '59';
    sec2 = sec2.padStart(places ? places + 3 : 2, '0');
    return (neg ? '-' : '') + (h ? `${h}:${pad(m, 2)}:${sec2}` : `${m}:${sec2}`);
  }
  function parse(text) {
    let s = String(text == null ? '' : text).trim().toLowerCase().replace(/,/g, '.');
    if (!s) return NaN;
    const unit = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*m(?:in)?)?\s*(?:(\d+(?:\.\d+)?)\s*s(?:ec)?)?$/.exec(s);
    if (unit && (unit[1] || unit[2] || unit[3])) return (Number(unit[1]) || 0) * 3600 + (Number(unit[2]) || 0) * 60 + (Number(unit[3]) || 0);
    if (!/^\d+(?::\d+){0,2}(?:\.\d*)?$|^\.\d+$/.test(s)) return NaN;
    if (s.startsWith('.')) s = '0' + s;
    const bits = s.split(':').map(Number);
    if (bits.slice(1).some((x) => x >= 60)) return NaN;
    return bits.reduce((acc, x) => acc * 60 + x, 0);
  }
  const span = (sec) => (sec < 60 ? `${(Math.round(sec * 10) / 10).toFixed(1)} s` : clock(sec, 1));
  const RING_LENGTHS = [15, 20, 30, 40];
  const RINGTONE = 30;
  function range(a, b, total) {
    let x = Math.max(0, Math.min(total, Number(a) || 0)), y = Math.max(0, Math.min(total, Number(b) || 0));
    if (y < x) [x, y] = [y, x];
    return [x, y];
  }
  function ringtone(from, len, total) {
    const l = Math.min(Math.max(1, Number(len) || RINGTONE), total);
    const a = Math.max(0, Math.min(Number(from) || 0, total - l));
    return [a, a + l];
  }
  const baseName = (name) => String(name || '').replace(/\.[a-z0-9]{1,5}$/i, '').trim();
  function outName(base, ext) {
    const clean = String(base || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Audio';   // i18n-ignore: a file name
    return `${clean}.${ext}`;
  }
  return { clock, parse, span, RING_LENGTHS, RINGTONE, range, ringtone, baseName, outName };
});
