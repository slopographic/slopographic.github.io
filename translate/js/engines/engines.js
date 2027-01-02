/* Slop Translate: which engine translates a pair of languages on this device, and the language of a text. One place
 * decides, so the panel's status line, the Translate button and the run agree. Classic script: SlopTranslate.engines.
 *   PREFS                    'auto' (the browser's translator when it has the pair, else the model), 'builtin', 'model'
 *   plan(from, to, pref)     Promise<{ kind: 'builtin' | 'model' | 'test', state, why }>
 *                            state 'ready' (translates now), 'download' (the browser's pack, on the first Translate),
 *                            'downloading', 'need-model' (a model to download first: the panel's Download button),
 *                            'none' (nothing on this device can: why says what is missing: 'pair', 'no-gpu', 'no-api')
 *   get(from, to, pref, { onProgress, signal })   Promise<engine> for run.js, or throws Error(why) as plan() does
 *   detect(text)             Promise<[{ lang, confidence }]>: the browser's detector, else detect.js
 *   use(engine)              a page test's own engine (it then always translates); use(null) goes back to the real ones */
(function (g) {
  'use strict';
  const T = (g.SlopTranslate = g.SlopTranslate || {});
  const PREFS = ['auto', 'builtin', 'model'];
  let forced = null;

  async function plan(from, to, pref = 'auto') {
    if (forced) return { kind: 'test', state: 'ready', why: '' };
    const B = T.builtin, M = T.model;
    if (from && from === to) return { kind: 'builtin', state: 'none', why: 'same' };
    if (pref !== 'model') {
      const s = from ? await B.state(from, to) : B.has() ? 'download' : 'no';
      if (s !== 'no') return { kind: 'builtin', state: s, why: '' };
      if (pref === 'builtin') return { kind: 'builtin', state: 'none', why: B.has() ? 'pair' : 'no-api' };
    }
    if (M.ready()) return { kind: 'model', state: 'ready', why: '' };
    const gp = await M.gpu();
    if (!gp.ok) return { kind: 'model', state: 'none', why: B.has() ? 'pair-no-gpu' : 'no-gpu' };
    return { kind: 'model', state: 'need-model', why: '' };
  }

  async function get(from, to, pref = 'auto', o = {}) {
    if (forced) return forced;
    const p = await plan(from, to, pref);
    if (p.kind === 'builtin' && p.state !== 'none') return T.builtin.engine(from, to, o);
    if (p.kind === 'model' && p.state === 'ready') return T.model.engine();
    throw Object.assign(new Error(p.why || p.state), { plan: p });
  }

  async function detect(text) {
    const s = String(text || '').trim();
    if (!s) return [];
    const mine = T.detect.detect(s);
    // the browser's detector is better on long texts; on a few words (and for scripts it reads alone) ours is as good
    if (T.builtin.canDetect() && s.length > 24) {
      const theirs = await T.builtin.detect(s);
      if (theirs.length && theirs[0].confidence >= 0.5) return theirs;
    }
    return mine;
  }
  T.engines = { PREFS, plan, get, detect, use: (e) => { forced = e || null; }, get forced() { return forced; } };
})(window);
