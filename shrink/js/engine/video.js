/* Slop Shrink: one pass over the picture with the browser's own codecs (WebCodecs). The demuxed frames are decoded with
 * VideoDecoder, frames are dropped down to the plan's frame rate, scaled on a canvas when the size changes (and turned
 * upright for WebM, which has no rotation flag; an MP4 keeps the phone's rotation in its header), and encoded with
 * VideoEncoder at the pass's bitrate, a key frame every 4 seconds. Classic script: SlopShrink.video.
 *   run(info, job) → { chunks: [{ chunk, meta, ts }], bytes, frames, codec, mux, width, height (coded), rotation }
 *     job: { format, w, h (as shown), fps, kbps, base (µs taken off every time), signal, progress(0..1) }
 *   size(info, format, w, h) → { cw, ch, rotation, turn }: the coded size and the rotation the file keeps */
(function (g) {
  'use strict';
  const S = (g.SlopShrink = g.SlopShrink || {});
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const EIGHT = /^(I420A?|I422|I444|NV12|RGBA|RGBX|BGRA|BGRX)$/;
  const fail = (code, msg) => Object.assign(new Error(msg || code), { code });
  const aborted = () => new DOMException('Cancelled', 'AbortError'); // i18n-ignore: an error for the code; the page shows its own words

  function size(info, format, w, h) {
    const rot = info.rotation || 0, turn = rot % 180 === 90;
    if (format === 'webm') return { cw: w, ch: h, rotation: 0, turn: rot };   // drawn upright
    return { cw: turn ? h : w, ch: turn ? w : h, rotation: rot, turn: 0 };
  }

  /** The canvas a frame is drawn on when it changes size or turns. */
  function painter(cw, ch, turn) {
    const cv = typeof g.OffscreenCanvas === 'function' ? new g.OffscreenCanvas(cw, ch) : Object.assign(document.createElement('canvas'), { width: cw, height: ch });
    const x = cv.getContext('2d', { alpha: false });
    x.imageSmoothingQuality = 'high';
    return (frame, ts, dur) => {
      x.save();
      if (turn) {   // the stored picture lies on its side: turn it to the way it is shown
        x.translate(cw / 2, ch / 2); x.rotate((turn * Math.PI) / 180);
        const sw = turn % 180 ? ch : cw, sh = turn % 180 ? cw : ch;
        x.drawImage(frame, -sw / 2, -sh / 2, sw, sh);
      } else x.drawImage(frame, 0, 0, cw, ch);
      x.restore();
      return new g.VideoFrame(cv, { timestamp: ts, duration: dur });
    };
  }

  async function run(info, job) {
    const C = S.codecs, vt = info.src && info.src.video, sig = job.signal || {};
    if (!vt) throw fail('no_video', 'no demuxed video');
    const dcfg = await C.videoIn(vt);
    if (!dcfg) throw fail('no_decoder', 'no decoder for ' + vt.codec);
    const d = size(info, job.format, job.w, job.h), fps = job.fps;
    const enc = await C.videoOut(job.format, d.cw, d.ch, fps, job.kbps);
    if (!enc) throw fail('no_encoder', 'no encoder');
    const chunks = [], base = job.base || 0, step = 1e6 / fps, slack = 5e5 / Math.max(1, info.fps || fps), every = Math.round(fps * 4);
    let bytes = 0, err = null, next = -Infinity, frames = 0, last = 0, draw = null;
    const encoder = new g.VideoEncoder({ output: (chunk, meta) => { chunks.push({ chunk, meta, ts: chunk.timestamp }); bytes += chunk.byteLength; }, error: (e) => { err = e; } });
    encoder.configure(enc.cfg);
    const total = Math.max(0.1, info.duration) * 1e6;
    function onFrame(frame) {
      try {
        const ts = frame.timestamp;
        if (err || ts < next - slack) return;   // a frame between two kept ones: left out for the lower frame rate
        next = next === -Infinity ? ts + step : Math.max(next + step, ts + step / 2);
        const at = Math.max(0, Math.round(ts - base));
        // as it is when the size holds and the pixels are 8-bit (a 10-bit HDR phone video goes through the canvas)
        const same = !d.turn && frame.displayWidth === d.cw && frame.displayHeight === d.ch && (!frame.format || EIGHT.test(frame.format));
        let out;
        if (same) out = new g.VideoFrame(frame, { timestamp: at, duration: Math.round(step) });
        else { draw = draw || painter(d.cw, d.ch, d.turn); out = draw(frame, at, Math.round(step)); }
        encoder.encode(out, { keyFrame: frames % every === 0 });
        out.close();
        frames++; last = ts;
      } catch (e) { err = err || e; } finally { frame.close(); }
    }
    const decoder = new g.VideoDecoder({ output: onFrame, error: (e) => { err = e; } });
    decoder.configure(dcfg);
    const s = vt.samples;
    let i = 0;
    while (i < s.length && !s[i].key) i++;   // decoding starts at a key frame
    try {
      for (; i < s.length; i++) {
        if (sig.aborted) throw aborted();
        if (err) throw err;
        const x = s[i], data = await info.src.read(x.offset, x.size);
        decoder.decode(new g.EncodedVideoChunk({ type: x.key ? 'key' : 'delta', timestamp: Math.round(x.pts * 1e6), duration: Math.round((x.dur || 0) * 1e6), data }));
        while (decoder.decodeQueueSize > 6 || encoder.encodeQueueSize > 6) { await tick(); if (err) throw err; if (sig.aborted) throw aborted(); }
        if (i % 8 === 0) { if (job.progress) job.progress(Math.min(0.99, last / total)); await tick(); }
      }
      await decoder.flush();
      await encoder.flush();
      if (err) throw err;
    } finally {
      try { decoder.close(); } catch (e) { /* closed */ }
      try { encoder.close(); } catch (e) { /* closed */ }
    }
    if (!frames) throw fail('no_frames', 'no frames decoded');
    if (job.progress) job.progress(1);
    return { chunks, bytes, frames, codec: enc.codec, mux: enc.mux, width: d.cw, height: d.ch, rotation: d.rotation };
  }
  S.video = { run, size };
})(typeof window !== 'undefined' ? window : globalThis);
