/* Slop Shrink: what a video holds, read on this device, and where its frames come from. The MP4 and MOV boxes are read by
 * SlopCut's demuxer (slopcut/js/media/demux.js, which hangs itself on window.SE: this script makes that object first, so
 * load it before demux.js), WebM and MKV by js/media/webm.js; the browser's own player fills in what neither knows (an
 * AVI, a fragmented MP4) and says whether the file plays here. Classic script: SlopShrink.source.
 *   open(file) → info: { name, size, type, duration, width, height (as shown), rotation, fps, video: { codec, label } | null,
 *                audio: { codec, label, channels, sampleRate } | null, hasAudio, playable, needsProbe,
 *                src: { kind: 'mp4' | 'webm', video, audio, read(offset, length) } | null (the frames for WebCodecs) }
 *   label(codec)  'avc1.64001f' → 'H.264', 'opus' → 'Opus' */
(function (g) {
  'use strict';
  g.SE = g.SE || {};   // SlopCut's MP4 demuxer, loaded next, sets SE.demux
  const S = (g.SlopShrink = g.SlopShrink || {});
  const NAMES = [[/^avc|^h264/, 'H.264'], [/^hvc|^hev|^hevc/, 'HEVC'], [/^vp09|^vp9/, 'VP9'], [/^vp8/, 'VP8'], [/^av01|^av1/, 'AV1'],
    [/^mp4a|^aac/, 'AAC'], [/^opus/, 'Opus'], [/^vorbis/, 'Vorbis'], [/^mp3/, 'MP3'], [/^flac/, 'FLAC']];
  const label = (codec) => { const c = String(codec || '').toLowerCase(), n = NAMES.find(([re]) => re.test(c)); return n ? n[1] : (codec || '').toUpperCase(); };
  const BOXES = new Set(['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip']);

  /** Frames a second from the samples: their count over the time they cover. */
  function fpsOf(track) {
    const s = track.samples;
    if (s.length < 2) return 30;
    let lo = Infinity, hi = -Infinity;
    for (const x of s) { if (x.pts < lo) lo = x.pts; if (x.pts + x.dur > hi) hi = x.pts + x.dur; }
    const f = s.length / Math.max(0.001, hi - lo);
    return isFinite(f) && f > 0 ? Math.round(f * 100) / 100 : 30;
  }

  async function demux(file) {
    const D = g.SE.demux, head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const box = String.fromCharCode(head[4], head[5], head[6], head[7]);
    if (D && BOXES.has(box)) { const d = await D.mp4(file); return d ? Object.assign({ kind: 'mp4' }, d) : null; }
    if (S.webm.isWebm(head)) {
      const d = await S.webm.demux(D ? D.reader(file) : (o, n) => file.slice(o, o + n).arrayBuffer().then((b) => new Uint8Array(b)), file.size);
      return d ? Object.assign({ kind: 'webm' }, d) : null;
    }
    return null;
  }

  /** The browser's own player: its length and size when it can play the file (8 seconds at most). */
  function player(file) {
    return new Promise((res) => {
      const v = document.createElement('video'), url = URL.createObjectURL(file);
      let done = false;
      const end = (r) => { if (done) return; done = true; clearTimeout(timer); v.removeAttribute('src'); try { v.load(); } catch (e) { /* gone */ } URL.revokeObjectURL(url); res(r); };
      const timer = setTimeout(() => end({ ok: false }), 8000);
      v.muted = true; v.preload = 'metadata';
      v.onloadedmetadata = () => end({ ok: !!v.videoWidth, duration: isFinite(v.duration) ? v.duration : 0, width: v.videoWidth, height: v.videoHeight });
      v.onerror = () => end({ ok: false });
      v.src = url;
    });
  }

  async function open(file) {
    const info = { name: file.name || 'video', size: file.size, type: file.type || '', duration: 0, width: 0, height: 0, rotation: 0, fps: 0,
      video: null, audio: null, hasAudio: true, playable: false, needsProbe: false, src: null };
    let d = null;
    try { d = await demux(file); } catch (e) { console.warn('Slop Shrink: could not read the boxes', e); }
    const vt = d && d.tracks.find((x) => x.type === 'video' && x.samples.length && x.codec);
    const at = d && d.tracks.find((x) => x.type === 'audio' && x.samples.length);
    if (vt) {
      const turn = (vt.rotation || 0) % 180 === 90;
      Object.assign(info, { rotation: vt.rotation || 0, width: turn ? vt.height : vt.width, height: turn ? vt.width : vt.height, fps: fpsOf(vt),
        duration: d.duration || vt.duration, video: { codec: vt.codec, label: label(vt.codec) } });
      info.src = { kind: d.kind, video: vt, audio: at || null, read: g.SE.demux ? g.SE.demux.reader(file) : null };
      info.hasAudio = !!at;
    }
    if (at) info.audio = { codec: at.codec || '', label: label(at.codec), channels: at.channels || 2, sampleRate: at.sampleRate || 48000 };
    const p = await player(file);
    info.playable = !!p.ok;
    if (p.ok) {
      if (!info.duration) info.duration = p.duration;
      if (!info.width) { info.width = p.width; info.height = p.height; }
    }
    if (d && !vt && d.tracks.length && !d.tracks.some((x) => x.type === 'video')) info.noVideo = true;
    if (!info.fps) info.fps = 30;
    info.needsProbe = !info.duration || !info.width;
    return info;
  }
  S.source = { open, label, fpsOf };
})(typeof window !== 'undefined' ? window : globalThis);
