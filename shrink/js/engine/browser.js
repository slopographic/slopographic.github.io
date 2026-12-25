/* Slop Shrink: a shrink with the browser's own codecs (WebCodecs): fast, often on the graphics chip, nothing to download.
 * The sound first (engine/audio.js), so its real size is known; then the picture (engine/video.js) at the bitrate that
 * leaves; then the file (vendor/mp4-muxer or vendor/webm-muxer). A file over the goal is made again at a bitrate scaled by
 * how far it missed (at most 3 passes in all). With Two passes on, a file far under the goal (below 85 %) is made again
 * nearer it, as long as the encoder still turns more bits into a bigger file. Classic script: SlopShrink.browser.
 *   check(info, plan) → '' when this browser can do the job, else why not: 'no_webcodecs', 'no_frames' (the file's frames
 *                       cannot be read here), 'no_decoder', 'no_encoder', 'no_audio'
 *   run(file, info, plan, job) → { blob, passes, videoKbps, audioKbps, over, codec, sound }
 *     job: { signal, twoPass, report({ stage: 'audio' | 'video', pass, frac }) }
 *   mux(format, video, audio, fps, base) → Blob */
(function (g) {
  'use strict';
  const S = (g.SlopShrink = g.SlopShrink || {});
  const MAX_PASSES = 3;

  async function check(info, plan) {
    const C = S.codecs, has = C.has();
    if (!has.video) return 'no_webcodecs';
    const vt = info.src && info.src.video;
    if (!vt || !info.src.read) return 'no_frames';
    if (!(await C.videoIn(vt))) return 'no_decoder';
    const d = S.video.size(info, plan.format, plan.w, plan.h);
    if (!(await C.videoOut(plan.format, d.cw, d.ch, plan.fps, plan.videoKbps))) return 'no_encoder';
    if (plan.audioKbps > 0) {
      const at = info.src.audio, ch = plan.mono ? 1 : Math.min(2, (at && at.channels) || 2);
      if (!has.audio || !(await C.audioOut(plan.format, (at && at.sampleRate) || 48000, ch, plan.audioKbps))) return 'no_audio';
      if (!(at && (await C.audioIn(at))) && !(info.playable && (g.OfflineAudioContext || g.webkitOfflineAudioContext))) return 'no_audio';
    }
    return '';
  }

  function mux(format, v, audio, fps, base) {
    const sound = audio ? audio.chunks.map((c) => ({ chunk: c.chunk, meta: c.meta, ts: Math.max(0, c.ts - base), a: true })) : [];
    const list = S.mix.interleave(sound, v.chunks);
    const webm = format === 'webm', L = webm ? g.WebMMuxer : g.Mp4Muxer;
    const target = new L.ArrayBufferTarget();
    const video = { codec: v.mux, width: v.width, height: v.height, frameRate: Math.max(1, Math.round(fps)) };
    if (!webm) video.rotation = v.rotation || 0;
    const opts = { target, video, firstTimestampBehavior: webm ? 'permissive' : 'cross-track-offset' };
    if (!webm) opts.fastStart = 'in-memory';
    if (audio) opts.audio = { codec: audio.mux, sampleRate: audio.sampleRate, numberOfChannels: audio.channels };
    const m = new L.Muxer(opts);
    for (const c of list) { if (c.a) m.addAudioChunk(c.chunk, c.meta, c.ts); else m.addVideoChunk(c.chunk, c.meta, c.ts); }
    m.finalize();
    return new Blob([target.buffer], { type: webm ? 'video/webm' : 'video/mp4' });
  }

  async function run(file, info, plan, job) {
    const P = S.plan, report = job.report || (() => {}), wantAudio = plan.audioKbps > 0;
    let audio = null;
    if (wantAudio) {
      report({ stage: 'audio', pass: 0, frac: 0 });
      audio = await S.audio.run(file, info, { format: plan.format, kbps: plan.audioKbps, mono: plan.mono, signal: job.signal,
        progress: (f) => report({ stage: 'audio', pass: 0, frac: f }) });
    }
    const vs = info.src.video.samples, firstV = vs.length ? Math.min(...vs.slice(0, 16).map((x) => x.pts)) * 1e6 : 0;
    const base = Math.max(0, Math.min(firstV, audio && audio.chunks.length ? audio.chunks[0].ts : Infinity));
    const fixed = P.overhead(plan.duration, plan.fps, wantAudio) + (audio ? audio.bytes : 0);
    let kbps = Math.max(P.MIN_VIDEO, Math.floor(((plan.target * P.SAFETY - fixed) * 8) / plan.duration / 1000));
    let best = null, smallest = null, prev = 0, passes = 0;
    for (;;) {
      passes++;
      const v = await S.video.run(info, { format: plan.format, w: plan.w, h: plan.h, fps: plan.fps, kbps, base, signal: job.signal,
        progress: (f) => report({ stage: 'video', pass: passes, frac: f }) });
      const blob = mux(plan.format, v, audio, plan.fps, base), fits = blob.size <= plan.target;
      const made = { blob, kbps, codec: v.codec };
      if (fits && (!best || blob.size > best.blob.size)) best = made;
      if (!smallest || blob.size < smallest.blob.size) smallest = made;
      const room = plan.target * 0.985 - (blob.size - v.bytes);   // the picture's share: the goal less the sound and the boxes
      const far = fits && job.twoPass && blob.size < plan.target * 0.85 && (!prev || v.bytes > prev * 1.1);
      if ((fits && !far) || passes >= MAX_PASSES) break;
      if (!fits && best) { kbps = Math.floor((kbps + best.kbps) / 2); prev = v.bytes; continue; }   // between the one that fit and this
      kbps = P.retry(kbps, v.bytes, room);
      prev = v.bytes;
    }
    const out = best || smallest;
    return { blob: out.blob, passes, videoKbps: out.kbps, audioKbps: plan.audioKbps, over: !best, codec: out.codec,
      sound: audio ? audio.codec : '', engine: 'browser' };
  }
  S.browser = { check, run, mux };
})(typeof window !== 'undefined' ? window : globalThis);
