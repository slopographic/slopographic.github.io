/* Slop Shrink: the video engine's (ffmpeg.wasm) arguments for a plan, and what its log says about a file. Pure, Node-tested
 * (tests/node/shrink-plan.test.mjs). Classic script: SlopShrink.args; also a CommonJS module.
 *   steps(plan, inName, o)   → [{ args, output?, weight }]: MP4 is H.264 (libx264) and AAC, two passes when o.twoPass (the
 *                              first pass writes only its log, shrinkpass-0.log); WebM is VP8 (libvpx) and Opus (ffmpeg's own
 *                              encoder at 48 kHz: libopus stops the page in this build), one pass. o: { hasAudio, videoKbps }
 *   LOGS                     the files the first pass leaves, removed after the job
 *   probe(log)               → { duration, width, height, fps, hasAudio } from ffmpeg -i's lines, or null */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopShrink = root.SlopShrink || {}).args = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const LOG = 'shrinkpass';
  const LOGS = [LOG + '-0.log', LOG + '-0.log.mbtree', LOG + '-0.log.temp', LOG + '-0.log.mbtree.temp'];

  /** The picture filter: the plan's size (as shown: ffmpeg turns a rotated phone video upright first) and frame rate. */
  const filter = (p) => `scale=${p.w}:${p.h}:flags=bicubic,fps=${p.fps},format=yuv420p`;

  function steps(p, inName, o = {}) {
    const kbps = Math.max(30, Math.round(o.videoKbps || p.videoKbps)), audio = !!o.hasAudio && p.audioKbps > 0;
    const head = ['-hide_banner', '-y', '-i', inName, '-map', '0:v:0'];
    const channels = ['-ac', p.mono ? '1' : '2'];
    if (p.format === 'webm') {
      const a = audio ? ['-map', '0:a:0?', '-c:a', 'opus', '-strict', '-2', '-ar', '48000', '-b:a', p.audioKbps + 'k', ...channels] : ['-an'];
      return [{ weight: 1, output: 'output.webm', args: [...head, ...a, '-vf', filter(p), '-c:v', 'libvpx', '-b:v', kbps + 'k',
        '-maxrate', Math.round(kbps * 1.3) + 'k', '-minrate', Math.round(kbps * 0.5) + 'k', '-deadline', 'realtime', '-cpu-used', '8', 'output.webm'] }];
    }
    const video = ['-vf', filter(p), '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', kbps + 'k'];
    const a = audio ? ['-map', '0:a:0?', '-c:a', 'aac', '-b:a', p.audioKbps + 'k', ...channels] : ['-an'];
    if (!o.twoPass) {
      return [{ weight: 1, output: 'output.mp4', args: [...head, ...a, ...video, '-maxrate', Math.round(kbps * 1.5) + 'k', '-bufsize', kbps * 2 + 'k',
        '-movflags', '+faststart', 'output.mp4'] }];
    }
    return [
      { weight: 0.4, args: [...head, '-an', ...video, '-pass', '1', '-passlogfile', LOG, '-f', 'null', '/dev/null'] },
      { weight: 0.6, output: 'output.mp4', args: [...head, ...a, ...video, '-pass', '2', '-passlogfile', LOG, '-movflags', '+faststart', 'output.mp4'] },
    ];
  }

  /** ffmpeg -i: "Duration: 00:01:02.50", "Stream #0:0…: Video: h264 …, 1920x1080 …, 29.97 fps", "Stream #0:1…: Audio: …". */
  function probe(log) {
    const text = String(log || ''), d = /Duration:\s*(\d+):(\d\d):(\d\d(?:\.\d+)?)/.exec(text);
    const v = /Stream #\d+:\d+[^\n]*?Video:[^\n]*?(\d{2,5})x(\d{2,5})/.exec(text);
    if (!d || !v) return null;
    const line = v[0] + (/^[^\n]*/.exec(text.slice(v.index + v[0].length)) || [''])[0];
    const f = /([\d.]+)\s*fps/.exec(line) || /([\d.]+)\s*tbr/.exec(line);
    const rot = /rotate\s*:\s*(-?\d+)|rotation of (-?[\d.]+)/.exec(text);
    const turn = rot ? Math.abs(Math.round(Number(rot[1] || rot[2]))) % 180 === 90 : false;
    const w = Number(v[1]), h = Number(v[2]);
    return { duration: Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]), width: turn ? h : w, height: turn ? w : h,
      fps: f ? Math.round(Number(f[1]) * 100) / 100 : 30, hasAudio: /Stream #\d+:\d+[^\n]*?Audio:/.test(text) };
  }
  return { steps, probe, LOGS, filter };
});
