/* Compress a video, added to CONVERSIONS in catalog.js: 'video-compress' makes a smaller H.264/AAC MP4 with the ffmpeg
 * engine (ffmpeg-engine.js, engine: 'ffmpeg'), to fit a mail, chat or upload limit. Three ways to say how small:
 *   quality   a CRF value (18 best to 40 smallest); the size follows from the picture
 *   size      a target size in MB: the video bitrate is worked out from the length (targetKbps), and a result that is
 *             still over the target is made once more at a lower rate; the status line says the size reached
 *   percent   a share of the original's size, the same way
 * and a largest height (keep, 1080, 720, 480) and the sound's bitrate (or no sound). Browser only, except the pure
 * helpers targetKbps, compressArgs and parseDuration, which the Node tests check. Exports MEDIA_COMPRESS. */
import { convertVideo, probeLog } from './ffmpeg-engine.js';
import { stemOf as base, fmtSize } from '../io/files.js';
import { tr } from './i18n.js';

/** The lowest video bitrate asked for (kbps): below it the picture falls apart, so a tiny target is missed instead. */
export const MIN_KBPS = 80;
/** A bitrate is an average: the MP4 container and the encoder's swings take some room, so the aim is a little under. */
const HEADROOM = 0.95;

/** The video bitrate (kbps) for a file of mb megabytes (MiB) lasting seconds, with the sound taking audioKbps. */
export function targetKbps(mb, seconds, audioKbps = 0) {
  const total = (Number(mb) * 8 * 1024 * 1024 * HEADROOM) / Math.max(0.1, Number(seconds)) / 1000;
  return Math.max(MIN_KBPS, Math.floor(total - Number(audioKbps || 0)));
}

/** The ffmpeg arguments: { crf } for quality, or { kbps } for a bitrate; height 0 keeps the size; audio 0 drops the sound.
 *  H.264 in yuv420p needs even sides, so the size is rounded down to even numbers. */
export function compressArgs({ crf = 28, kbps = 0, height = 0, audio = 96 } = {}) {
  const h = Number(height) || 0;
  const vf = h ? `scale=-2:trunc(min(${h}\\,ih)/2)*2` : 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
  const rate = kbps ? ['-b:v', `${kbps}k`, '-maxrate', `${kbps}k`, '-bufsize', `${2 * kbps}k`] : ['-crf', String(crf)];
  const sound = Number(audio) ? ['-c:a', 'aac', '-b:a', `${Number(audio)}k`] : ['-an'];
  return (i, out) => ['-i', i, '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', ...rate, '-pix_fmt', 'yuv420p', ...sound, '-movflags', '+faststart', out];
}

/** The length in seconds from ffmpeg's "Duration: 00:01:02.50" line, or null. */
export function parseDuration(log) {
  const m = /Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(String(log || ''));
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

/** The video's length: from a <video> element when the browser plays the file, else from ffmpeg's reading of it. */
async function durationOf(file, ctx) {
  if (globalThis.document && globalThis.URL && URL.createObjectURL) {
    const url = URL.createObjectURL(file), v = document.createElement('video');
    try {
      const d = await new Promise((res) => {
        v.preload = 'metadata'; v.muted = true;
        v.onloadedmetadata = () => res(v.duration);
        v.onerror = () => res(null);
        setTimeout(() => res(null), 8000);
        v.src = url;
      });
      if (d && Number.isFinite(d) && d > 0) return d;
    } finally { v.removeAttribute('src'); URL.revokeObjectURL(url); }
  }
  return parseDuration(await probeLog(file, { signal: ctx.signal }));
}

async function compress(files, o = {}, ctx = {}) {
  const f = files[0], audio = Number(o.audio ?? 96), height = Number(o.height) || 0;
  const live = { name: base(f.name), output: 'mp4', progress: ctx.progress, signal: ctx.signal };
  if (o.method !== 'size' && o.method !== 'percent') return [await convertVideo(f.file, { ...live, args: compressArgs({ crf: Number(o.crf ?? 28), height, audio }) })];
  const goal = o.method === 'size' ? Math.max(0.1, Number(o.mb) || 8) * 1024 * 1024 : f.file.size * Math.min(95, Math.max(5, Number(o.percent) || 50)) / 100;
  const seconds = await durationOf(f.file, ctx);
  if (!seconds) throw new Error(tr('convert.compress.no_length'));
  let kbps = targetKbps(goal / 1048576, seconds, audio);
  let made = await convertVideo(f.file, { ...live, args: compressArgs({ kbps, height, audio }) });
  if (made.blob.size > goal && kbps > MIN_KBPS) {   // over: once more, lower by the share it missed by
    kbps = Math.max(MIN_KBPS, Math.floor(kbps * (goal / made.blob.size) * HEADROOM));
    made = await convertVideo(f.file, { ...live, args: compressArgs({ kbps, height, audio }) });
  }
  const info = tr(made.blob.size > goal ? 'convert.compress.missed' : 'convert.compress.reached', { name: made.name, size: fmtSize(made.blob.size), goal: fmtSize(goal) });
  return Object.assign([made], { info });
}

const AV = 'Audio and video'; // i18n-ignore: a catalog group (the group names are translated where they are shown)
const ch = (v, label) => Object.defineProperty([v], 1, { get: label, enumerable: true });
export const MEDIA_COMPRESS = [
  { id: 'video-compress', engine: 'ffmpeg', get label() { return tr('convert.compress.label'); }, group: AV, from: ['mp4', 'webm', 'mov'], ext: 'mp4', mode: 'each',
    keywords: ['compress', 'smaller', 'shrink', 'reduce', 'size', 'mb', 'discord', 'whatsapp', 'email', 'h264'],
    options: [
      { key: 'method', type: 'select', get label() { return tr('convert.compress.method'); }, value: 'size',
        options: [ch('size', () => tr('convert.compress.by_size')), ch('percent', () => tr('convert.compress.by_percent')), ch('quality', () => tr('convert.compress.by_quality'))] },
      { key: 'mb', type: 'number', get label() { return tr('convert.compress.mb'); }, min: 0.1, max: 4000, step: 0.1, value: 8, get hint() { return tr('convert.compress.mb_hint'); } },
      { key: 'percent', type: 'number', get label() { return tr('convert.compress.percent'); }, min: 5, max: 95, value: 50 },
      { key: 'crf', type: 'range', get label() { return tr('convert.compress.crf'); }, min: 18, max: 40, value: 28 },
      { key: 'height', type: 'select', get label() { return tr('convert.compress.height'); }, value: '0',
        options: [ch('0', () => tr('convert.compress.keep_size')), ['1080', '1080p'], ['720', '720p'], ['480', '480p']] },
      { key: 'audio', type: 'select', get label() { return tr('convert.compress.audio'); }, value: '96',
        options: [['128', '128 kbps'], ['96', '96 kbps'], ['64', '64 kbps'], ch('0', () => tr('convert.compress.no_sound'))] },
    ],
    run: compress },
];
