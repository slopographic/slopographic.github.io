/* Slop Shrink: what this browser's own encoders and decoders (WebCodecs) can do for one job, asked before any work.
 * Classic script: SlopShrink.codecs.
 *   videoIn(track)                       → a VideoDecoder config the browser takes, or null
 *   audioIn(track)                       → an AudioDecoder config, or null
 *   videoOut(format, w, h, fps, kbps)    → { codec, mux, cfg } for VideoEncoder: MP4 is H.264 (High, Main, then Baseline, at
 *                                          the level the size needs), WebM is VP9 then VP8; null when none
 *   audioOut(format, rate, ch, kbps)     → { codec, mux, cfg } for AudioEncoder: MP4 is AAC then Opus, WebM is Opus; the
 *                                          source's sample rate first, then 48 kHz (the job resamples); null when none
 *   avcCodecs(w, h, fps)                 the H.264 codec strings to try for that size
 *   has()                                { video, audio }: the browser has the encoders at all */
(function (g) {
  'use strict';
  const S = (g.SlopShrink = g.SlopShrink || {});
  const hasV = () => typeof g.VideoEncoder === 'function' && typeof g.VideoDecoder === 'function';
  const hasA = () => typeof g.AudioEncoder === 'function' && typeof g.AudioDecoder === 'function';   // compat-ok: Safari before 26 has none; the job then takes the sound from the player (decodeAudioData) or uses the video engine

  async function ok(kind, cfg) {
    try { const r = await g[kind].isConfigSupported(cfg); return r && r.supported ? r.config || cfg : null; } catch (e) { return null; }
  }
  function avcCodecs(w, h, fps) {
    const fs = Math.ceil(w / 16) * Math.ceil(h / 16), mbps = fs * fps;   // macroblocks a frame and a second, as the levels count them
    const levels = [[40500, 1620, '1e'], [108000, 3600, '1f'], [216000, 5120, '20'], [245760, 8192, '28'], [522240, 8704, '2a'], [589824, 22080, '32'], [983040, 36864, '33'], [2073600, 36864, '34']];
    const lvl = (levels.find(([m, f]) => mbps <= m && fs <= f) || [0, 0, '34'])[2];
    return ['avc1.6400' + lvl, 'avc1.4d00' + lvl, 'avc1.4200' + lvl];
  }
  async function videoIn(track) {
    if (!hasV() || !track || !track.codec) return null;
    const cfg = { codec: track.codec, codedWidth: track.width, codedHeight: track.height };
    if (track.description) cfg.description = track.description;
    return ok('VideoDecoder', cfg);
  }
  async function audioIn(track) {
    if (!hasA() || !track || !track.codec) return null;
    const cfg = { codec: track.codec, sampleRate: track.sampleRate || 48000, numberOfChannels: track.channels || 2 };
    if (track.description) cfg.description = track.description;
    return ok('AudioDecoder', cfg);
  }
  async function videoOut(format, w, h, fps, kbps) {
    if (!hasV()) return null;
    const list = format === 'webm' ? [['vp09.00.40.08', 'V_VP9'], ['vp09.00.50.08', 'V_VP9'], ['vp09.00.10.08', 'V_VP9'], ['vp8', 'V_VP8']] : avcCodecs(w, h, fps).map((c) => [c, 'avc']);
    for (const [codec, mux] of list) {
      const cfg = { codec, width: w, height: h, bitrate: Math.round(kbps * 1000), framerate: fps, bitrateMode: 'variable', latencyMode: 'quality' };
      if (mux === 'avc') cfg.avc = { format: 'avc' };
      const got = await ok('VideoEncoder', cfg);
      if (got) return { codec, mux, cfg: Object.assign({}, cfg, got) };
    }
    return null;
  }
  async function audioOut(format, rate, ch, kbps) {
    if (!hasA()) return null;
    const list = format === 'webm' ? [['opus', 'A_OPUS']] : [['mp4a.40.2', 'aac'], ['opus', 'opus']];
    for (const [codec, mux] of list) {
      for (const sampleRate of [...new Set([rate, 48000])]) {
        const cfg = { codec, sampleRate, numberOfChannels: ch, bitrate: Math.round(kbps * 1000) };
        const got = await ok('AudioEncoder', cfg);
        if (got) return { codec, mux, cfg: Object.assign({}, cfg, got) };
      }
    }
    return null;
  }
  S.codecs = { videoIn, audioIn, videoOut, audioOut, avcCodecs, has: () => ({ video: hasV(), audio: hasA() }) };
})(typeof window !== 'undefined' ? window : globalThis);
