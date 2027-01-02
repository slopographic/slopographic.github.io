/* Slop Shrink: the sound of a video, encoded again on this device with the browser's own codecs (WebCodecs). The track is
 * decoded with AudioDecoder from the demuxed frames, or, where the browser has no decoder for it, by its player
 * (decodeAudioData, the whole file at once); mixed down to the channels kept (js/core/mix.js), resampled when the encoder
 * wants another rate, and encoded with AudioEncoder at the plan's bitrate. The chunks are kept, so every video pass reuses
 * them and the plan knows the sound's real size before the picture gets the rest. Classic script: SlopShrink.audio.
 *   run(file, info, job) → { chunks: [{ chunk, meta, ts }], bytes, codec, mux, sampleRate, channels }
 *     job: { format, kbps, mono, signal, progress(0..1) }. Throws an Error with code 'no_audio' when this browser cannot
 *     decode or encode the sound (the run then uses the video engine, or asks for No sound). */
(function (g) {
  'use strict';
  const S = (g.SlopShrink = g.SlopShrink || {});
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const fail = (code, msg) => Object.assign(new Error(msg || code), { code });
  const aborted = () => new DOMException('Cancelled', 'AbortError'); // i18n-ignore: an error for the code; the page shows its own words

  /** An AudioData's channels as Float32Arrays (the decoder may give planar or interleaved, float or integer samples). */
  function planesOf(ad) {
    const out = [];
    for (let c = 0; c < ad.numberOfChannels; c++) {
      const p = new Float32Array(ad.numberOfFrames);
      ad.copyTo(p, { planeIndex: c, format: 'f32-planar' });
      out.push(p);
    }
    return out;
  }

  /** The whole file decoded by the browser's player, at 48 kHz, or null when it cannot. */
  async function playerDecode(file) {
    const Ctx = g.OfflineAudioContext || g.webkitOfflineAudioContext;
    if (!Ctx) return null;
    try { return await new Ctx(2, 1, 48000).decodeAudioData(await file.arrayBuffer()); } catch (e) { return null; }
  }

  async function run(file, info, job) {
    const C = S.codecs, M = S.mix, at = info.src && info.src.audio, sig = job.signal || {};
    const inCh = (at && at.channels) || (info.audio && info.audio.channels) || 2, outCh = job.mono ? 1 : Math.min(2, inCh);
    const enc = await C.audioOut(job.format, (at && at.sampleRate) || 48000, outCh, job.kbps);
    if (!enc) throw fail('no_audio', 'no audio encoder');
    const rate = enc.cfg.sampleRate, chunks = [];
    let bytes = 0, err = null, start = null, made = 0, rs = null, rsFrom = 0;
    const encoder = new g.AudioEncoder({ output: (chunk, meta) => { chunks.push({ chunk, meta, ts: chunk.timestamp }); bytes += chunk.byteLength; }, error: (e) => { err = e; } });
    encoder.configure(enc.cfg);
    /** Decoded sound in: mixed, resampled and encoded as one stream from its first timestamp. */
    function feed(planes, ts, from) {
      let p = M.downmix(planes, outCh);
      if (from !== rate) { if (!rs || rsFrom !== from) { rs = M.resampler(from, rate, outCh); rsFrom = from; } p = rs.push(p); }
      const n = p[0].length;
      if (!n) return;
      if (start === null) start = Math.max(0, ts);
      const data = new Float32Array(n * outCh);
      p.forEach((x, c) => data.set(x, c * n));
      const ad = new g.AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: n, numberOfChannels: outCh, timestamp: Math.round(start + (made / rate) * 1e6), data });
      made += n;
      encoder.encode(ad);
      ad.close();
    }
    const busy = (dec) => (dec && dec.decodeQueueSize > 16) || encoder.encodeQueueSize > 16;
    try {
      const dcfg = at ? await C.audioIn(at) : null;
      if (dcfg) {
        const dec = new g.AudioDecoder({ output: (ad) => { try { feed(planesOf(ad), ad.timestamp, ad.sampleRate); } catch (e) { err = err || e; } finally { ad.close(); } }, error: (e) => { err = e; } });
        dec.configure(dcfg);
        const s = at.samples;
        for (let i = 0; i < s.length; i++) {
          if (sig.aborted) throw aborted();
          if (err) throw err;
          const x = s[i], data = await info.src.read(x.offset, x.size);
          dec.decode(new g.EncodedAudioChunk({ type: 'key', timestamp: Math.round(x.pts * 1e6), duration: Math.round((x.dur || 0) * 1e6), data }));
          while (busy(dec)) { await tick(); if (err) throw err; }
          if (i % 64 === 0 && job.progress) job.progress(i / s.length);
        }
        await dec.flush();
        dec.close();
      } else {
        const buf = await playerDecode(file);
        if (!buf) throw fail('no_audio', 'no audio decoder');
        const chans = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)), len = buf.length, block = 8192;
        for (let i = 0; i < len; i += block) {
          if (sig.aborted) throw aborted();
          if (err) throw err;
          feed(chans.map((c) => c.slice(i, Math.min(len, i + block))), (i / buf.sampleRate) * 1e6, buf.sampleRate);
          while (busy(null)) { await tick(); if (err) throw err; }
          if (i % (block * 16) === 0 && job.progress) job.progress(i / len);
        }
      }
      await encoder.flush();
      if (err) throw err;
    } finally {
      try { encoder.close(); } catch (e) { /* closed */ }
    }
    if (job.progress) job.progress(1);
    return { chunks, bytes, codec: enc.codec, mux: enc.mux, sampleRate: rate, channels: outCh };
  }
  S.audio = { run, planesOf };
})(typeof window !== 'undefined' ? window : globalThis);
