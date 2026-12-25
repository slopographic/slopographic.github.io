/* Slop Speak: the browser's voices in order, and the numbers a reading needs. A voice on this device (localService) is
 * listed before an online one: an online voice (Chrome's Google voices, Edge's "Online (Natural)" ones) sends the text to
 * its maker's server to be spoken, so it is never chosen without the person picking it. Pure, Node-tested
 * (tests/node/speak-core.test.mjs). Classic script (SlopSpeak.voices); also a CommonJS module.
 *   list(voices)               [{ id, name, lang, base, local, isDefault, voice }] sorted: language, on this device first, name
 *   languages(list)            [{ base, count }] the languages there are voices for, most voices first
 *   pick(list, { id, lang })   the voice to use: the saved one, else this device's voice for the language (full tag first),
 *                              else the browser's default, else any voice on this device; online voices only when saved
 *   words(text)                how many words to read (a CJK character counts as half a word)
 *   seconds(words, rate)       about how long they take at a speed (165 words a minute at 1×)
 *   clamp(v, lo, hi, d)        a number inside its range, d when it is not a number
 *   RATE, PITCH                { min, max, step, def } for the sliders */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopSpeak = root.SlopSpeak || {}).voices = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const RATE = { min: 0.5, max: 3, step: 0.1, def: 1 };
  const PITCH = { min: 0, max: 2, step: 0.1, def: 1 };
  const baseOf = (lang) => String(lang || '').toLowerCase().replace(/_/g, '-').split('-')[0];
  const idOf = (v) => (v.voiceURI || v.name || '') + '|' + (v.lang || '');

  function list(voices) {
    return Array.from(voices || []).map((v) => ({ id: idOf(v), name: v.name || v.voiceURI || '?', lang: String(v.lang || '').replace(/_/g, '-'),
      base: baseOf(v.lang), local: v.localService !== false, isDefault: !!v.default, voice: v }))
      .sort((a, b) => a.base.localeCompare(b.base) || (b.local - a.local) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
  }
  function languages(items) {
    const n = new Map();
    for (const v of items) n.set(v.base, (n.get(v.base) || 0) + 1);
    return [...n].map(([base, count]) => ({ base, count })).sort((a, b) => b.count - a.count || a.base.localeCompare(b.base));
  }
  function pick(items, o) {
    o = o || {};
    if (!items.length) return null;
    const saved = o.id && items.find((v) => v.id === o.id);
    if (saved) return saved;
    const lang = String(o.lang || '').toLowerCase().replace(/_/g, '-'), base = baseOf(lang);
    const local = items.filter((v) => v.local);
    const pool = local.length ? local : items;
    return pool.find((v) => v.lang.toLowerCase() === lang && v.isDefault) || pool.find((v) => v.lang.toLowerCase() === lang)
      || pool.find((v) => v.base === base && v.isDefault) || pool.find((v) => v.base === base)
      || pool.find((v) => v.isDefault) || pool[0];
  }
  const CJK = /[぀-ヿ㐀-鿿가-힯]/g;
  function words(text) {
    const s = String(text || ''), cjk = (s.match(CJK) || []).length;
    const rest = s.replace(CJK, ' ').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || [];
    return rest.length + Math.ceil(cjk / 2);
  }
  const seconds = (n, rate) => Math.round((n / 165) * 60 / Math.max(0.1, Number(rate) || 1));
  function clamp(v, lo, hi, d) {
    const n = Number(v);
    return v === '' || v == null || !isFinite(n) ? d : Math.min(hi, Math.max(lo, Math.round(n * 100) / 100));
  }
  return { list, languages, pick, words, seconds, clamp, baseOf, idOf, RATE, PITCH };
});
