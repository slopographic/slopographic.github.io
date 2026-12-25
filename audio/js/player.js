/* Slop Audio: playback (Web Audio). Classic script, after render.js: SlopAudio.player.
 * The document plays as it is, segment by segment: each source has its own AudioBuffer (render.bufferOf), and a segment
 * is an AudioBufferSourceNode started at the exact time its frames are due, so nothing is copied to play an edited file.
 * A loop schedules its next round a second before the last one ends, so it goes round without a gap.
 *   play(doc, from, to, { loop })   frames [from, to) (to: the end); stops what played before
 *   preview(chans, rate, from)      a sound that is not the document (an effect heard before it is applied); from: the
 *                                   document frame it stands for, so the playhead moves over the part it replaces
 *   stop(), playing(), position()   position: the document frame being heard now, or null when nothing plays
 *   onEnd(fn)                       fn() when playing stops by itself (the end reached, not a loop) */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {}), R = A.render;
  let ctx = null, nodes = [], run = null, timer = 0, endFn = null;
  const ends = new WeakMap();   // node → the time its part ends

  function context() {
    if (!ctx) {
      const AC = g.AudioContext || g.webkitAudioContext;   // compat-ok: the prefixed name is older Safari's, the same API
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  /** The delay between a frame being scheduled and being heard, where the browser says (compat-ok: 0 where it does not). */
  const latency = () => (ctx ? (ctx.outputLatency || 0) + (ctx.baseLatency || 0) : 0);

  function halt() {
    clearInterval(timer); timer = 0;
    for (const n of nodes) { n.onended = null; try { n.stop(); } catch (e) { /* not started or already stopped */ } try { n.disconnect(); } catch (e) { /* gone */ } }
    nodes = [];
  }
  /** Starts the segments of [from, to) at time `when`; the last one's end ends the round. */
  function schedule(doc, from, to, when) {
    const c = context();
    let pos = 0, last = null;
    for (const s of doc.segs) {
      const s0 = pos, s1 = pos + s.len;
      pos = s1;
      if (s1 <= from || s0 >= to) continue;
      const a = Math.max(from, s0), b = Math.min(to, s1);
      const n = c.createBufferSource();
      n.buffer = R.bufferOf(c, s.src, doc.rate);
      n.connect(c.destination);
      const at = when + (a - from) / doc.rate;
      n.start(at, (s.at + a - s0) / doc.rate, (b - a) / doc.rate);
      ends.set(n, at + (b - a) / doc.rate);
      nodes.push(n);
      last = n;
    }
    nodes = nodes.filter((n) => n === last || ends.get(n) > c.currentTime - 0.1);   // the rounds already heard are let go
    return last;
  }
  function play(doc, from, to, { loop = false } = {}) {
    stop(true);
    if (!doc || !doc.len) return;
    const c = context(), a = Math.max(0, Math.min(doc.len - 1, Math.round(from))), b = Math.max(a + 1, Math.min(doc.len, Math.round(to == null ? doc.len : to)));
    const t0 = c.currentTime + 0.03;
    run = { doc, from: a, to: b, t0, loop, rate: doc.rate, start: a, loopFrom: loop ? a : null };
    const last = schedule(doc, a, b, t0);
    if (!loop) { if (last) last.onended = () => { if (run && run.doc === doc) { run = null; halt(); if (endFn) endFn(); } }; return; }
    // a loop: the next round starts exactly when this one ends
    let next = t0 + (b - a) / doc.rate;
    timer = setInterval(() => {
      if (!run || run.doc !== doc) return;
      if (next - c.currentTime < 1) {
        schedule(doc, a, b, next);
        next += (b - a) / doc.rate;
      }
    }, 200);
  }
  function preview(chans, rate, from = 0) {
    stop(true);
    const c = context(), b = c.createBuffer(chans.length, Math.max(1, chans[0].length), rate);
    chans.forEach((d, i) => b.copyToChannel(d, i));
    const n = c.createBufferSource();
    n.buffer = b; n.connect(c.destination);
    const t0 = c.currentTime + 0.03;
    n.start(t0);
    nodes = [n];
    run = { doc: null, from, to: from + chans[0].length, t0, loop: false, rate, start: from, preview: true };
    n.onended = () => { if (run && run.preview) { run = null; halt(); if (endFn) endFn(); } };
  }
  function stop(quiet) {
    const was = !!run;
    run = null;
    halt();
    if (was && !quiet && endFn) endFn();
  }
  function position() {
    if (!run || !ctx) return null;
    const el = Math.max(0, ctx.currentTime - run.t0 - latency()) * run.rate, len = run.to - run.from;
    if (run.loop) return run.from + (el % len);
    return Math.min(run.to, run.from + el);
  }
  A.player = {
    play, preview, stop, position, context,
    playing: () => !!run, previewing: () => !!(run && run.preview), looping: () => !!(run && run.loop),
    onEnd(fn) { endFn = fn; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
