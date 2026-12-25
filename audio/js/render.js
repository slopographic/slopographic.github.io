/* Slop Audio: the browser's audio engine (Web Audio). Classic script, after the core scripts: SlopAudio.render.
 *   rateOf(bytes)              the sample rate for a new document: the file's own (core/wav.js sniff), else 44.1 kHz
 *   decode(file, rate)         → Promise<{ chans, rate, buffer }>: the file's sound at `rate` (decodeAudioData in an
 *                              OfflineAudioContext; any file the browser plays, the sound of a video too). Six channels
 *                              are mixed down to stereo, more than two otherwise keep the first two. When the browser
 *                              cannot read a kind it does not always know (Ogg in older Safari, AMR, WMA, AIFF…), the video
 *                              engine (ffmpeg, convert/js/core/ffmpeg-engine.js, downloaded once after its notice) turns it
 *                              into WAV first; an MP3, WAV or AAC it cannot read is broken. Errors are in plain words.
 *   bufferOf(ctx, src, rate)   the AudioBuffer that plays a source (made once per source, kept while the source lives)
 *   adopt(src, buffer)         a decoded AudioBuffer plays its source (no second copy)
 *   eq(chans, rate, filters)   → Promise<chans>: the equaliser's filters (core/eq.js) on BiquadFilterNodes, rendered offline */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const ROOT = new URL('../../', document.currentScript ? document.currentScript.src : g.location.href).href;
  const buffers = new WeakMap();
  const MIN_RATE = 8000, MAX_RATE = 96000, DEFAULT_RATE = 44100;

  function rateOf(bytes) {
    const s = A.wav.sniff(new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 131072)));
    return s && s.rate >= MIN_RATE && s.rate <= MAX_RATE ? s.rate : DEFAULT_RATE;
  }
  /** Two channels from an AudioBuffer: 5.1 mixed down (ITU: centre and surrounds at -3 dB), else the first two. */
  function stereoOf(buf) {
    const n = buf.numberOfChannels;
    if (n <= 2) return [...Array(n).keys()].map((c) => buf.getChannelData(c).slice());
    if (n === 6) {
      const [l, r, c, , sl, sr] = [0, 1, 2, 3, 4, 5].map((i) => buf.getChannelData(i)), k = Math.SQRT1_2, len = buf.length;
      const L = new Float32Array(len), R = new Float32Array(len);
      for (let i = 0; i < len; i++) { L[i] = (l[i] + k * c[i] + k * sl[i]) / 2.414; R[i] = (r[i] + k * c[i] + k * sr[i]) / 2.414; }
      return [L, R];
    }
    return [buf.getChannelData(0).slice(), buf.getChannelData(1).slice()];
  }
  async function viaBrowser(bytes, rate) {
    const ctx = new g.OfflineAudioContext(1, 1, rate);
    return ctx.decodeAudioData(bytes.slice(0));
  }
  /** The video engine reads what the browser cannot (Ogg in older Safari, AMR, WMA…) and gives a WAV the browser can. */
  async function viaEngine(file, rate) {
    const E = await import(new URL('convert/js/core/ffmpeg-engine.js', ROOT).href);
    if (!(await E.firstUseGate())) throw new Error(t('audio.err.not_read', { name: file.name }));
    const r = await E.convertVideo(file, { name: 'sound', output: 'wav', args: (i, o) => ['-i', i, '-vn', '-ac', '2', '-ar', String(rate), '-c:a', 'pcm_f32le', o] });
    return viaBrowser(await r.blob.arrayBuffer(), rate);
  }
  async function decode(file, rate) {
    const bytes = await file.arrayBuffer();
    if (!bytes.byteLength) throw new Error(t('audio.err.empty', { name: file.name }));
    const r = rate || rateOf(bytes);
    let buf = null;
    try { buf = await viaBrowser(bytes, r); } catch (e) { buf = null; }
    // every browser reads MP3, WAV and AAC itself: when it cannot, the file is broken and the engine would not help either
    const own = /\.(mp3|wav|m4a|m4r|aac|mp4|mov)$/i.test(file.name || '') || /^(audio\/(mpeg|mp3|wav|x-wav|wave|mp4|aac|x-m4a)|video\/mp4)$/.test(file.type || '');
    if ((!buf || !buf.length) && !own) {
      try { buf = await viaEngine(file, r); } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        throw new Error(t('audio.err.not_read', { name: file.name }));
      }
    }
    if (!buf) throw new Error(t('audio.err.not_read', { name: file.name }));
    if (!buf.length || !buf.numberOfChannels) throw new Error(t('audio.err.no_sound', { name: file.name }));
    return { chans: stereoOf(buf), rate: r, buffer: buf.numberOfChannels <= 2 && buf.sampleRate === r ? buf : null };
  }

  function bufferOf(ctx, src, rate) {
    let b = buffers.get(src);
    if (b && b.sampleRate === rate) return b;
    b = ctx.createBuffer(src.data.length, Math.max(1, src.len), rate);
    src.data.forEach((d, c) => b.copyToChannel(d, c));
    buffers.set(src, b);
    return b;
  }
  const adopt = (src, buffer) => { if (buffer && buffer.length === src.len) buffers.set(src, buffer); };

  async function eq(chans, rate, filters) {
    if (!filters.length) return chans.map((c) => Float32Array.from(c));
    const n = chans[0].length, ctx = new g.OfflineAudioContext(chans.length, Math.max(1, n), rate);
    const buf = ctx.createBuffer(chans.length, Math.max(1, n), rate);
    chans.forEach((c, i) => buf.copyToChannel(c, i));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    let node = src;
    for (const f of filters) {
      const bq = ctx.createBiquadFilter();
      bq.type = f.type; bq.frequency.value = Math.min(f.freq, rate * 0.49); bq.Q.value = f.q; bq.gain.value = f.gain || 0;
      node.connect(bq);
      node = bq;
    }
    node.connect(ctx.destination);
    src.start(0);
    const out = await ctx.startRendering();
    return chans.map((_, i) => out.getChannelData(i).slice(0, n));
  }
  A.render = { rateOf, decode, bufferOf, adopt, eq, DEFAULT_RATE };
})(typeof window !== 'undefined' ? window : globalThis);
