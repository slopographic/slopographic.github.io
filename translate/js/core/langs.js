/* Slop Translate: the languages it offers, their names in the reader's own language, and the code helpers. Pure,
 * Node-tested (tests/node/translate-core.test.mjs). Classic script: SlopTranslate.langs; also a CommonJS module.
 *   LIST                  the BCP 47 codes offered, in the order of the menus' "common" group first (COMMON)
 *   norm(code)            a code as this app writes it: 'iw' → 'he', 'no' → 'nb', 'zh-CN' → 'zh', 'zh-TW' → 'zh-Hant',
 *                         'pt-BR' → 'pt', 'tl' → 'fil'; '' for nothing usable
 *   name(code, ui)        the language's name in the language ui ('sv' → 'svenska' for ui 'sv'), the code when unknown
 *   options(ui)           [{ code, name }] for a menu: COMMON first, then the rest by name
 *   guessTarget(ui, nav)  the language to translate into when nothing is chosen: the page's, else the browser's, else en
 *   other(src, ui, nav)   a target that is not the source (English, unless the source is English)
 * The names come from Intl.DisplayNames (every browser of the support target has it), so no table of names is kept. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTranslate = root.SlopTranslate || {}).langs = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const COMMON = ['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'sv', 'pl', 'ru', 'uk', 'ar', 'zh', 'ja', 'ko', 'hi', 'tr'];
  const MORE = ['af', 'bg', 'bn', 'ca', 'cs', 'cy', 'da', 'el', 'et', 'eu', 'fa', 'fi', 'fil', 'ga', 'gl', 'gu', 'he', 'hr', 'hu',
    'id', 'is', 'kn', 'lt', 'lv', 'mr', 'ms', 'nb', 'ro', 'sk', 'sl', 'sr', 'sw', 'ta', 'te', 'th', 'ur', 'vi', 'zh-Hant'];
  const LIST = COMMON.concat(MORE);
  const ALIAS = { iw: 'he', in: 'id', ji: 'yi', no: 'nb', nn: 'nb', tl: 'fil', 'zh-cn': 'zh', 'zh-hans': 'zh', 'zh-sg': 'zh',
    'zh-tw': 'zh-Hant', 'zh-hk': 'zh-Hant', 'zh-mo': 'zh-Hant', 'zh-hant': 'zh-Hant', 'pt-br': 'pt', 'pt-pt': 'pt' };

  function norm(code) {
    const c = String(code || '').trim().replace(/_/g, '-');
    if (!c || c === 'auto' || c === 'und') return '';
    const low = c.toLowerCase();
    if (ALIAS[low]) return ALIAS[low];
    const base = low.split('-')[0];
    if (base === 'zh') return /hant|tw|hk|mo/.test(low) ? 'zh-Hant' : 'zh';
    return ALIAS[base] || base;
  }

  const namers = {};
  function namer(ui) {
    const key = ui || 'en';
    if (!(key in namers)) {
      try { namers[key] = new Intl.DisplayNames([key, 'en'], { type: 'language' }); } catch (e) { namers[key] = null; }
    }
    return namers[key];
  }
  /** The name with its first letter in capitals where the language writes names in lower case ('svenska' → 'Svenska'):
   *  a menu reads better, and the sort is the same. */
  function name(code, ui) {
    const c = norm(code) || String(code || '');
    const n = namer(ui);
    let s = '';
    try { s = n ? n.of(c) : ''; } catch (e) { s = ''; }
    if (!s || s === c) return c;
    return s.charAt(0).toLocaleUpperCase(ui || 'en') + s.slice(1);
  }
  function options(ui) {
    const first = COMMON.map((code) => ({ code, name: name(code, ui) }));
    let rest = MORE.map((code) => ({ code, name: name(code, ui) }));
    try { const coll = new Intl.Collator(ui || 'en'); rest = rest.sort((a, b) => coll.compare(a.name, b.name)); } catch (e) { rest = rest.sort((a, b) => (a.name < b.name ? -1 : 1)); }
    return { common: first, more: rest };
  }
  const known = (code) => LIST.indexOf(norm(code)) >= 0;
  function guessTarget(ui, nav) {
    for (const c of [ui, ...(nav || [])]) { const n = norm(c); if (known(n)) return n; }
    return 'en';
  }
  function other(src, ui, nav) {
    const want = guessTarget(ui, nav), s = norm(src);
    if (want !== s) return want;
    return s === 'en' ? 'es' : 'en';
  }
  return { COMMON, MORE, LIST, norm, name, options, known, guessTarget, other };
});
