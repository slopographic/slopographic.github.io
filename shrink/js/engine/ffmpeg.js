/* Slop Shrink: a shrink with the video engine (ffmpeg.wasm through convert/js/core/ffmpeg-engine.js, as File convert and
 * Slop Recorder load it: downloaded once after its notice, about 32 MB, then kept by the browser). It reads every format
 * ffmpeg knows. MP4 is x264 in two passes when Two passes is on (the first only measures the picture, the second spends
 * the bits where it needs them, which lands within a few per cent of the goal); WebM is VP8 in one. A file that still
 * comes out over the goal is made once more at a bitrate scaled by how far it missed. If the two-pass run fails, it runs
 * once in one pass. Classic script: SlopShrink.ffmpeg.
 *   probe(file, job) → { duration, width, height, fps, hasAudio } from ffmpeg's own look at the file, or null
 *   run(file, info, plan, job) → { blob, passes, videoKbps, audioKbps, over, engine: 'ffmpeg' }
 *     job: { signal, twoPass, report({ stage: 'engine' | 'ffmpeg', pass, frac }) } */
(function (g) {
  'use strict';
  const S = (g.SlopShrink = g.SlopShrink || {});
  const ROOT = new URL('../../../', document.currentScript ? document.currentScript.src : g.location.href).href;
  const engine = () => import(new URL('convert/js/core/ffmpeg-engine.js', ROOT).href);
  const aborted = () => new DOMException('Cancelled', 'AbortError'); // i18n-ignore: an error for the code; the page shows its own words

  /** The engine, after its first-download notice (once per browser; No asks again next time). */
  async function ready(job) {
    const E = await engine();
    if (job && job.report) job.report({ stage: 'engine', pass: 0, frac: 0 });
    if (!(await E.firstUseGate())) throw aborted();
    await E.loadFFmpeg();
    return E;
  }

  async function probe(file, job) {
    const E = await ready(job);
    const r = await E.runSteps(file, (inName) => [{ args: ['-hide_banner', '-i', inName], anyExit: true }], { signal: job && job.signal });
    return S.args.probe(r.log);
  }

  async function run(file, info, plan, job) {
    const E = await ready(job), A = S.args, P = S.plan, report = job.report || (() => {});
    let kbps = plan.videoKbps, two = plan.format === 'mp4' && job.twoPass !== false, passes = 0, best = null, smallest = null;
    const soundBytes = (plan.audioKbps * 1000 * plan.duration) / 8;
    for (;;) {
      passes++;
      const make = (twoPass) => E.runSteps(file, (inName) => A.steps(plan, inName, { hasAudio: info.hasAudio, videoKbps: kbps, twoPass }),
        { signal: job.signal, remove: A.LOGS, progress: (f) => report({ stage: 'ffmpeg', pass: passes, frac: f, two: twoPass }) });
      let r;
      try { r = await make(two); } catch (e) {
        if (!two || (job.signal && job.signal.aborted) || e.name === 'AbortError') throw e;
        console.warn('Slop Shrink: two passes failed, one pass instead', e);
        two = false;
        r = await make(false);
      }
      if (!r.bytes || !r.bytes.length) throw new Error('empty');
      const blob = new Blob([r.bytes], { type: plan.format === 'webm' ? 'video/webm' : 'video/mp4' }), fits = blob.size <= plan.target;
      const made = { blob, kbps };
      if (fits && (!best || blob.size > best.blob.size)) best = made;
      if (!smallest || blob.size < smallest.blob.size) smallest = made;
      if (fits || passes >= 2) break;
      const picture = Math.max(1, blob.size - soundBytes - P.overhead(plan.duration, plan.fps, plan.audioKbps > 0));
      kbps = P.retry(kbps, picture, plan.target * 0.97 - (blob.size - picture));
    }
    const out = best || smallest;
    return { blob: out.blob, passes, videoKbps: out.kbps, audioKbps: plan.audioKbps, over: !best, engine: 'ffmpeg', two };
  }
  S.ffmpeg = { probe, run, ready };
})(typeof window !== 'undefined' ? window : globalThis);
