/* Slop Shrink: the pure parts of a shrink, Node-tested (tests/node/shrink-plan.test.mjs). Classic script: SlopShrink.plan;
 * also a CommonJS module. Sizes are decimal megabytes (1 MB = 1 000 000 bytes), so a file made for "10 MB" is under the
 * limit whichever way a site counts it (10 000 000 or 10 485 760 bytes).
 *   PRESETS, SIZES, RATES, SOUNDS, FORMATS, ENGINES   the choices the panel and the assistant offer
 *   clean(o)                    the settings with every value checked (unknown values fall back to the defaults)
 *   targetBytes(s)              the goal in bytes (a preset, or the custom size, 0.2 to 4000 MB)
 *   overhead(sec, fps, audio)   the container's own bytes (sample tables, headers), estimated
 *   make(info, s)               the plan: { ok, why, target, budget, videoKbps, audioKbps, w, h, fps, bpp, look,
 *                               expected, minBytes, already, fit } (w × h as shown, even; fps whole)
 *   fitShort(w, h, short)       w × h scaled down so the short side is at most short (never up), even
 *   retry(bitrate, made, room)  the bitrate for another pass when a pass came out made bytes against room bytes
 *   outName(name, s, ext)       'clip.mov' → 'clip-10mb.mp4'
 *   clock(sec), mb(bytes)       '1:05' / '1:02:03'; 9.62 (two decimals under 10 MB, one under 100, none above) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopShrink = root.SlopShrink || {}).plan = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const MB = 1e6;
  // the goals: 8 MB (older chat limits), 10 MB (Discord without Nitro), 25 MB (Gmail attachments), 50 MB (Discord Nitro Basic)
  const PRESETS = [['8', 8], ['10', 10], ['25', 25], ['50', 50], ['custom', 0]];
  const SIZES = ['auto', 'orig', '1080', '720', '540', '480', '360'];   // the short side of the picture
  const RATES = ['auto', 'orig', '60', '30', '24', '15'];
  const SOUNDS = ['auto', '160', '128', '96', '64', '48', '32', 'off'];   // kbps
  const FORMATS = ['mp4', 'webm'];
  const ENGINES = ['auto', 'browser', 'ffmpeg'];
  const DEFAULTS = { target: '10', custom: 15, size: 'auto', fps: 'auto', audio: 'auto', mono: false, format: 'mp4', engine: 'auto', twoPass: true };
  const SAFETY = 0.965;          // aim a little under: encoders overshoot, and a second pass corrects what is left
  const MIN_VIDEO = 60;          // kbps: below this a picture is mostly blocks
  const LADDER = [2160, 1440, 1080, 720, 540, 480, 360, 240];
  // bits per pixel per frame for a picture that looks good, and the marks of the look; VP9 needs about a third less
  const LOOK = [['great', 0.1], ['good', 0.06], ['fair', 0.035], ['low', 0]];
  const AUTO_BPP = 0.04;   // Auto's least: a step down in size looks better than blocks below it

  const num = (v, lo, hi, d) => { const n = Number(v); return isFinite(n) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, n)) : d; };
  const pick = (list, v, d) => (list.includes(String(v)) ? String(v) : d);
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);

  function clean(o = {}) {
    const d = DEFAULTS;
    return {
      target: PRESETS.some(([k]) => k === String(o.target)) ? String(o.target) : d.target,
      custom: Math.round(num(o.custom, 0.2, 4000, d.custom) * 100) / 100,
      size: pick(SIZES, o.size, d.size), fps: pick(RATES, o.fps, d.fps), audio: pick(SOUNDS, o.audio, d.audio),
      mono: o.mono == null ? d.mono : !!o.mono,
      format: pick(FORMATS, o.format, d.format), engine: pick(ENGINES, o.engine, d.engine),
      twoPass: o.twoPass == null ? d.twoPass : !!o.twoPass,
    };
  }
  function targetMb(s) { const p = PRESETS.find(([k]) => k === s.target); return p && p[1] ? p[1] : s.custom; }
  const targetBytes = (s) => Math.round(targetMb(clean(s)) * MB);

  /** The container's bytes: a header, and per frame its sample tables (MP4) or block headers (WebM), about 12 bytes each;
   *  AAC or Opus sound adds about 50 frames a second. */
  const overhead = (sec, fps, audio) => Math.round(24000 + sec * (fps * 12 + (audio ? 50 * 10 : 0)));

  function fitShort(w, h, short) {
    const s = Math.min(w, h);
    if (!short || s <= short) return { w: even(w), h: even(h) };
    const k = short / s;
    return { w: even(w * k), h: even(h * k) };
  }
  const bppOf = (kbps, w, h, fps) => (kbps * 1000) / Math.max(1, w * h * fps);
  function lookOf(bpp, format) {
    const k = format === 'webm' ? 0.7 : 1;
    return LOOK.find(([, min]) => bpp >= min * k)[0];
  }
  function autoAudio(totalKbps) {
    return totalKbps >= 3000 ? 128 : totalKbps >= 1200 ? 96 : totalKbps >= 600 ? 64 : totalKbps >= 300 ? 48 : 32;
  }
  function autoSize(w, h, kbps, fps, format) {
    const short = Math.min(w, h), want = AUTO_BPP * (format === 'webm' ? 0.7 : 1);
    const steps = LADDER.filter((x) => x <= short);
    if (!steps.length || steps[0] < short) steps.unshift(short);   // the picture's own size first (1920 × 1200 stays)
    for (const sh of steps) { const d = fitShort(w, h, sh); if (bppOf(kbps, d.w, d.h, fps) >= want) return d; }
    return fitShort(w, h, steps[steps.length - 1]);
  }

  /** The plan for one video. info: { duration (s), width, height (as shown), fps, hasAudio, size (bytes) }. */
  function make(info, so) {
    const s = clean(so), dur = Math.max(0.1, Number(info.duration) || 0), srcFps = Math.max(1, Math.min(240, Number(info.fps) || 30));
    const sw = Math.max(2, info.width || 0), sh = Math.max(2, info.height || 0);
    const target = targetBytes(s), wantAudio = !!info.hasAudio && s.audio !== 'off';
    let fps = s.fps === 'orig' || s.fps === 'auto' ? srcFps : Math.min(srcFps, Number(s.fps));
    const room = () => target * SAFETY - overhead(dur, fps, wantAudio);
    const kbps = () => (room() * 8) / dur / 1000;
    let audioKbps = !wantAudio ? 0 : s.audio === 'auto' ? autoAudio(kbps()) : Number(s.audio);
    // Auto frame rate: 60 fps spends twice the bits of 30 on motion most people do not miss in a small file
    if (s.fps === 'auto' && srcFps > 31 && kbps() - audioKbps < 4000) fps = 30;
    const total = kbps();
    let videoKbps = total - audioKbps;
    if (videoKbps < MIN_VIDEO && s.audio === 'auto' && audioKbps > 32) { audioKbps = 32; videoKbps = total - audioKbps; }
    const minBytes = Math.ceil(((MIN_VIDEO + (wantAudio ? 32 : 0)) * 1000 * dur) / 8 / SAFETY + overhead(dur, Math.min(fps, 30), wantAudio));
    const base = { target, minBytes, duration: dur, already: !!info.size && info.size <= target, format: s.format, mono: s.mono && wantAudio };
    if (videoKbps < MIN_VIDEO) return Object.assign(base, { ok: false, why: 'too_small', videoKbps: Math.max(0, Math.round(videoKbps)), audioKbps });
    videoKbps = Math.floor(videoKbps);
    const d = s.size === 'orig' ? fitShort(sw, sh, 0) : s.size === 'auto' ? autoSize(sw, sh, videoKbps, fps, s.format) : fitShort(sw, sh, Number(s.size));
    const bpp = bppOf(videoKbps, d.w, d.h, fps);
    const expected = Math.min(target, Math.round(((videoKbps + audioKbps) * 1000 * dur) / 8 + overhead(dur, fps, wantAudio)));
    return Object.assign(base, { ok: true, why: '', budget: Math.round(room()), videoKbps, audioKbps, w: d.w, h: d.h, fps: Math.round(fps), bpp,
      look: lookOf(bpp, s.format), expected, scaled: d.w !== even(sw) || d.h !== even(sh), fit: info.size ? Math.round((expected / info.size) * 100) : 0 });
  }

  /** Another pass: the bitrate that brings made bytes (the video's, as the last pass made them) to room bytes, a little
   *  under; never more than twice the last one. */
  function retry(bitrate, made, room) {
    if (!made) return bitrate;
    return Math.max(MIN_VIDEO, Math.floor(bitrate * Math.min(2, (room / made) * 0.97)));
  }

  function outName(name, so, ext) {
    const stem = String(name || 'video').replace(/\.[A-Za-z0-9]{1,5}$/, '') || 'video';
    const mb = String(Math.round(targetMb(clean(so)) * 100) / 100).replace(/\.0+$/, '');
    return `${stem}-${mb}mb.${ext}`;
  }
  function clock(sec) {
    const n = Math.max(0, Math.round(Number(sec) || 0)), h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), x = n % 60;
    const two = (v) => String(v).padStart(2, '0');
    return h ? `${h}:${two(m)}:${two(x)}` : `${m}:${two(x)}`;
  }
  function mb(bytes) {
    const v = (Number(bytes) || 0) / MB;
    return v < 10 ? Math.round(v * 100) / 100 : v < 100 ? Math.round(v * 10) / 10 : Math.round(v);
  }
  return { MB, PRESETS, SIZES, RATES, SOUNDS, FORMATS, ENGINES, DEFAULTS, SAFETY, MIN_VIDEO, clean, targetMb, targetBytes, overhead,
    fitShort, lookOf, autoAudio, make, retry, outName, clock, mb };
});
