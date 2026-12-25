/* Slop Translate: Translate. Works out the source language (From: Detect), asks engines.js for the engine of the pair
 * (the browser's translator, its language pack downloaded on the first click; or the on-device model, downloaded after
 * the notice), runs run.js over the text's lines with the glossary and the cache, and shows the translation as it comes.
 * Translate as I type runs the same thing after a pause in typing, only with an engine that is ready (it never starts
 * a download) and only the changed lines go to the engine. Every failure is said in plain words in the error line.
 * Classic script. Exposes SlopTranslate.go = { translate({ live }), stop(), again(i), from(), explain(err), idle(), cache }. */
(function (g) {
  'use strict';
  const T = g.SlopTranslate, U = T.util, S = T.state, V = T.view, $ = U.$, t = U.t;
  const cache = T.run.createCache(5000);
  let seq = 0;
  const changed = () => { if (T.panel) T.panel.paint(); V.paint(); };

  /** The source language: the one chosen, or what Detect finds ('' when it cannot tell). */
  async function from(text) {
    if (S.from !== 'auto') return S.from;
    const found = await T.engines.detect(text);
    S.detected = found.length && found[0].confidence >= 0.2 ? found[0] : null;
    return S.detected ? S.detected.lang : '';
  }
  /** The plain words for a failure (engines.js throws its plan's why; the browser's errors have names). */
  function explain(e, src, to) {
    const why = (e && e.message) || '';
    const pair = { from: V.langName(src || 'en'), to: V.langName(to || 'en') };
    if (why === 'same') return t('translate.err.same', { lang: V.langName(to) });
    if (why === 'no-api') return t('translate.err.no_api');
    if (why === 'pair') return t('translate.err.pair', pair);
    if (why === 'pair-no-gpu') return t('translate.err.pair_no_gpu', pair);
    if (why === 'no-gpu') return t('translate.err.no_gpu');
    if (why === 'need-model') return t('translate.err.need_model');
    if (why === 'detect') return t('translate.err.detect');
    if (e && e.name === 'NotAllowedError') return t('translate.err.click');   // i18n-ignore: error names
    if (e && (e.name === 'NetworkError' || /network|fetch/i.test(why))) return t('translate.err.network');   // i18n-ignore: error names
    if (e && e.name === 'QuotaExceededError') return t('translate.err.space');   // i18n-ignore: error names
    return t('translate.err.other', { msg: why || String(e) });
  }

  let current = Promise.resolve();
  /** Translate, and remember the run: idle() resolves when the last one has finished (the commands and the tests wait on it). */
  function translate(o) { const p = once(o); current = p.catch(() => {}); return p; }
  async function once({ live = false } = {}) {
    const text = $('tl-src').value;
    if (S.busy) { if (!live) { stop(); return; } abort(); }   // the button is Stop while a run goes; typing starts over
    V.error('');
    if (!text.trim()) { V.setOut(''); S.model = null; S.outs = []; S.flags = {}; V.status(''); changed(); return; }
    const my = ++seq, ctl = new AbortController();
    const src = await from(text);
    if (my !== seq) return;
    const to = S.to;
    if (!src && S.from === 'auto' && !T.engines.forced && !(S.pref === 'model' && T.model.ready())) {
      V.paint(); if (!live) V.error(explain(new Error('detect'))); return;
    }
    const kind = S.file ? S.file.kind : T.subs.kindOf(text);
    const model = T.units.build(text, kind);
    S.kind = model.kind;
    let engine;
    try {
      if (src && src === to) throw new Error('same');
      const plan = await T.engines.plan(src, to, S.pref);
      if (my !== seq) return;
      if (live && plan.state !== 'ready') { V.paint(); return; }   // typing never starts a download
      if (plan.state === 'need-model') {   // the first Translate gets the model: the notice, then the download in the panel
        if (T.engineUi) T.engineUi.reveal();
        if (!T.engineUi || !(await T.engineUi.load())) throw new Error('need-model');
        if (my !== seq) return;
      }
      Object.assign(S, { busy: true, ctl });
      changed();
      if (plan.kind === 'builtin' && plan.state !== 'ready') V.status(t('translate.state.pack'), 'busy');
      engine = await T.engines.get(src, to, S.pref, { signal: ctl.signal, onProgress: (p) => V.status(t('translate.state.pack_pct', { pct: Math.round(p * 100) }), 'busy') });
    } catch (e) {
      if (my === seq) { Object.assign(S, { busy: false, ctl: null }); V.status(''); if (!ctl.signal.aborted) V.error(explain(e, src, to)); changed(); }
      return;
    }
    const before = !live && $('tl-out').value && S.edited ? S.snapshot() : null;
    const outs = new Array(model.units.length).fill(null);
    let painted = 0;
    const paintNow = () => { painted = 0; S.outs = outs.slice(); $('tl-out').value = T.units.rebuild(model, outs, { partial: true, lang: to }); V.paint(); };
    Object.assign(S, { model, outs: [], flags: {}, stale: false, edited: false });
    V.status(t(engine.kind === 'model' ? 'translate.state.model' : 'translate.state.running'), 'busy');
    if (T.lines) T.lines.reset();
    try {
      const glossary = T.glossary.parse(S.gloss);
      const r = await T.run.run(model, { engine, from: src, to, glossary, cache, signal: ctl.signal,
        onUnit: (u, out) => { outs[u.i] = out; if (!painted) painted = setTimeout(paintNow, 120); },   // a long file: a few paints a second
        onProgress: (done, total) => V.progress(done, total) });
      clearTimeout(painted);   // a newer run (or Stop) owns the boxes now; this one's last paint must not land
      if (my !== seq) return;
      S.outs = r.outs; S.flags = r.flags;
      $('tl-out').value = r.stopped ? T.units.rebuild(model, r.outs, { partial: true, lang: to }) : T.units.rebuild(model, r.outs, { lang: to });
      V.status(r.stopped ? t('translate.state.stopped') : r.lost ? t('translate.state.check', { n: Object.keys(r.flags).length }) : t('translate.state.done', { from: V.langName(src || 'en'), to: V.langName(to) }), r.stopped || r.lost ? 'warn' : 'ok');
      if (before) T.history.push(t('translate.undo.translate'), async () => { S.restore(before); changed(); return { ok: true }; });
    } catch (e) {
      if (my === seq && !ctl.signal.aborted) { V.status(''); V.error(explain(e, src, to)); }
    } finally {
      if (my === seq) { Object.assign(S, { busy: false, ctl: null }); V.progress(0, 0); changed(); }
    }
  }
  function abort() {
    if (S.ctl) S.ctl.abort();
    seq++;
    Object.assign(S, { busy: false, ctl: null });
  }
  function stop() {
    abort();
    V.status(t('translate.state.stopped'), 'warn'); V.progress(0, 0);
    changed();
  }
  /** One line again, past the cache (Line by line ▸ Translate again). */
  async function again(i) {
    const u = S.model && S.model.units[i];
    if (!u || S.busy) return;
    try {
      const src = await from($('tl-src').value), engine = await T.engines.get(src, S.to, S.pref);
      const one = { kind: 'text', units: [Object.assign({}, u, { i: 0 })] };
      const r = await T.run.run(one, { engine, from: src, to: S.to, glossary: T.glossary.parse(S.gloss) });
      if (T.lines) T.lines.edit(i, r.outs[0]);
      if (T.lines) { T.lines.reset(); T.lines.render(); }
    } catch (e) { V.error(explain(e, S.detected && S.detected.lang, S.to)); }
  }
  T.go = { translate, stop, again, from, explain, cache, idle: () => current };
})(window);
