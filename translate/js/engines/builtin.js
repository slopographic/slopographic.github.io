/* Slop Translate: the browser's own translator (the Translator and LanguageDetector APIs: Chrome 138 and later on a
 * computer). The languages pack is the browser's, downloaded by the browser once per pair, and the text never leaves the
 * device. Classic script: SlopTranslate.builtin.
 *   has()                       true when this browser has the Translator API
 *   canDetect()                 true when it has the LanguageDetector API
 *   state(from, to)             Promise<'ready' | 'download' | 'downloading' | 'no'>   ('no': not this pair, or no API)
 *   engine(from, to, { onProgress(0..1), signal }) → Promise<engine>   { id, name, batch, translate(texts) }; the first
 *                               call for a pair that needs its pack must come from a click (the browser asks for one)
 *   detect(text)                Promise<[{ lang, confidence }]> from the browser's detector, [] when it has none
 * Every use is feature-detected; the page falls back to the on-device model (engines/model.js). */
(function (g) {
  'use strict';
  const T = (g.SlopTranslate = g.SlopTranslate || {});
  const L = () => T.langs;
  // the API names its languages with BCP 47 tags; Chinese written with traditional characters is zh-Hant
  const tag = (code) => (L() ? L().norm(code) : code) || 'en';
  const has = () => typeof g.Translator === 'function' || (typeof g.Translator === 'object' && !!g.Translator);   // compat-ok: feature-detected; without it the model translates
  const canDetect = () => !!g.LanguageDetector;   // compat-ok: feature-detected; without it detect.js guesses
  const made = new Map();   // 'en>sv' → Promise<translator>

  async function state(from, to) {
    if (!has() || !from || !to || tag(from) === tag(to)) return 'no';
    try {
      const a = await g.Translator.availability({ sourceLanguage: tag(from), targetLanguage: tag(to) });   // compat-ok: inside has()
      return a === 'available' || a === 'readily' ? 'ready' : a === 'downloadable' || a === 'after-download' ? 'download' : a === 'downloading' ? 'downloading' : 'no';
    } catch (e) { return 'no'; }
  }

  function create(from, to, onProgress, signal) {
    const key = tag(from) + '>' + tag(to);
    if (made.has(key)) return made.get(key);
    const p = g.Translator.create({   // compat-ok: inside has()
      sourceLanguage: tag(from), targetLanguage: tag(to), signal: signal || undefined,
      monitor(m) { m.addEventListener('downloadprogress', (e) => { if (onProgress) onProgress(e.total ? e.loaded / e.total : e.loaded); }); },
    });
    made.set(key, p);
    p.catch(() => made.delete(key));   // a failed or stopped download can be tried again
    return p;
  }

  async function engine(from, to, { onProgress = null, signal = null } = {}) {
    if (!has()) throw new Error('no-api');
    const tr = await create(from, to, onProgress, signal);
    return {
      id: 'builtin', kind: 'builtin', batch: 1,
      translate: async (texts, o = {}) => {
        const out = [];
        for (const s of texts) out.push(await tr.translate(s, o.signal ? { signal: o.signal } : undefined));
        return out;
      },
    };
  }

  let detP = null;
  async function detect(text) {
    if (!canDetect()) return [];
    try {
      const avail = await g.LanguageDetector.availability();   // compat-ok: inside canDetect()
      if (avail !== 'available' && avail !== 'readily') return [];   // never a download for detecting: detect.js does it
      if (!detP) { detP = g.LanguageDetector.create(); detP.catch(() => { detP = null; }); }   // compat-ok: inside canDetect()
      const det = await detP;
      const list = await det.detect(String(text).slice(0, 4000));
      return (list || []).filter((x) => x.detectedLanguage && x.detectedLanguage !== 'und')
        .map((x) => ({ lang: tag(x.detectedLanguage), confidence: Math.round((x.confidence || 0) * 100) / 100 })).slice(0, 3);
    } catch (e) { return []; }
  }

  T.builtin = { has, canDetect, state, engine, detect, forget: () => made.clear() };
})(window);
