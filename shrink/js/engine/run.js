/* Slop Shrink: one shrink from start to end. The engine: the browser's own codecs when they can read and write this video
 * (engine/browser.js: fast, nothing to download), else the video engine (engine/ffmpeg.js, ffmpeg.wasm); Engine in the
 * panel can force either. A file whose length or size nothing else could read is first looked at by the video engine.
 * Every step reports what it does, how far along it is and the time left, worked out from its own speed so far; Cancel
 * stops it at once (the engines close their codecs, ffmpeg's worker is ended). Classic script: SlopShrink.run.
 *   pick(info, plan, s) → { engine: 'browser' | 'ffmpeg', why }   why: the browser's reason (codecs.js) when it cannot
 *   start(item, s, report) → { done: Promise<result>, cancel() }
 *     report({ stage, pass, frac, left, engine }): stage 'probe' | 'engine' | 'audio' | 'video' | 'ffmpeg'; left in seconds or null
 *     result: { blob, plan, engine, passes, videoKbps, audioKbps, over, seconds, why } */
(function (g) {
  'use strict';
  const S = (g.SlopShrink = g.SlopShrink || {});

  async function pick(info, plan, s) {
    if (s.engine === 'ffmpeg' || info.needsProbe) return { engine: 'ffmpeg', why: info.needsProbe ? 'probe' : 'chosen' };
    const why = await S.browser.check(info, plan);
    if (!why) return { engine: 'browser', why: '' };
    return { engine: s.engine === 'browser' ? 'none' : 'ffmpeg', why };
  }

  /** Time left from the speed of the current step: shown once a step has run 1.5 s and done 2 %. */
  function clock(report) {
    let key = '', t0 = 0;
    return (st) => {
      const now = g.performance.now(), k = st.stage + ':' + st.pass;
      if (k !== key) { key = k; t0 = now; }
      const el = (now - t0) / 1000;
      st.left = st.frac > 0.02 && el > 1.5 ? Math.max(0, Math.round((el * (1 - st.frac)) / st.frac)) : null;
      report(st);
    };
  }

  function start(item, so, report) {
    const P = S.plan, s = P.clean(so), ac = new AbortController(), t0 = g.performance.now();
    const tell = clock(report || (() => {}));
    const done = (async () => {
      let info = item.info;
      if (info.needsProbe) {
        tell({ stage: 'probe', pass: 0, frac: 0, engine: 'ffmpeg' });
        const p = await S.ffmpeg.probe(item.file, { signal: ac.signal, report: tell });
        if (!p || !p.duration) throw Object.assign(new Error('unreadable'), { code: 'unreadable' });
        info = item.info = Object.assign({}, info, p, { needsProbe: false });
      }
      const plan = P.make(info, s);
      if (!plan.ok) throw Object.assign(new Error(plan.why), { code: plan.why, plan });
      const choice = await pick(info, plan, s);
      if (choice.engine === 'none') throw Object.assign(new Error(choice.why), { code: 'browser_' + choice.why, plan });
      const job = { signal: ac.signal, twoPass: s.twoPass, report: (st) => tell(Object.assign(st, { engine: choice.engine })) };
      let r;
      if (choice.engine === 'browser') {
        try { r = await S.browser.run(item.file, info, plan, job); } catch (e) {
          if (ac.signal.aborted || e.name === 'AbortError' || s.engine === 'browser') throw e;
          console.warn('Slop Shrink: the browser\'s codecs failed, the video engine instead', e);
          r = await S.ffmpeg.run(item.file, info, plan, Object.assign({}, job, { report: (st) => tell(Object.assign(st, { engine: 'ffmpeg' })) }));
          r.why = e.code || 'failed'; r.fellBack = true;
        }
      } else r = await S.ffmpeg.run(item.file, info, plan, job);
      return Object.assign(r, { plan, seconds: (g.performance.now() - t0) / 1000, why: r.why || choice.why });
    })();
    return { done, cancel: () => ac.abort() };
  }
  S.run = { pick, start };
})(typeof window !== 'undefined' ? window : globalThis);
