/* Animated GIFs, added to CONVERSIONS in catalog.js:
 *   gif-to-webp-anim   an animated GIF as an animated WebP (every frame and its timing, looping), with the ffmpeg engine
 *                      (ffmpeg-engine.js, engine: 'ffmpeg'); usually much smaller than the GIF
 *   gifFrames(bytes, stop)   how many pictures a GIF holds (its image descriptors, read block by block), counting up to
 *                      stop at most; pure
 *   stillInfo(file, name)    the status line's warning when a GIF of more than one frame is made into a still picture
 *                      (To PNG, To JPG, To WebP…, which keep the first frame), or '' */
import { convertVideo } from './ffmpeg-engine.js';
import { stemOf as base } from '../io/files.js';
import { tr } from './i18n.js';

/** Skips a run of GIF data sub-blocks (a length byte, that many bytes, … up to a 0 length); returns the offset after. */
function skipBlocks(b, i) {
  while (i < b.length && b[i] !== 0) i += b[i] + 1;
  return i + 1;
}

export function gifFrames(bytes, stop = Infinity) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length < 13 || String.fromCharCode(b[0], b[1], b[2]) !== 'GIF') return 0;
  let i = 13, n = 0;
  if (b[10] & 0x80) i += 3 * (1 << ((b[10] & 7) + 1));   // the global colour table
  while (i < b.length && n < stop) {
    const tag = b[i];
    if (tag === 0x21) i = skipBlocks(b, i + 2);   // an extension: its label, then its sub-blocks
    else if (tag === 0x2c) {   // an image: the descriptor, its own colour table, the LZW code size and the data
      n++;
      const flags = b[i + 9];
      i += 10 + (flags & 0x80 ? 3 * (1 << ((flags & 7) + 1)) : 0) + 1;
      i = skipBlocks(b, i);
    } else break;   // 0x3b (the end) or damage
  }
  return n;
}

export async function stillInfo(file, name) {
  const n = gifFrames(new Uint8Array(await file.arrayBuffer()));
  return n > 1 ? tr('convert.anim.first_frame', { name, n }) : '';
}

function gifToWebp() {
  return async (files, o = {}, ctx = {}) => {
    const f = files[0], q = String(Math.max(1, Math.min(100, Math.round(Number(o.quality ?? 75)))));
    return [await convertVideo(f.file, {
      name: base(f.name), output: 'webp', progress: ctx.progress, signal: ctx.signal,
      args: (i, out) => ['-i', i, '-loop', '0', '-quality', q, '-an', out],
    })];
  };
}

export const ANIM = [
  { id: 'gif-to-webp-anim', engine: 'ffmpeg', get label() { return tr('convert.anim.gif_to_webp'); }, group: 'Images', from: ['gif'], ext: 'webp', mode: 'each', // i18n-ignore: group id (shown through groupLabel)
    options: [{ key: 'quality', type: 'range', get label() { return tr('convert.img.quality'); }, min: 10, max: 100, value: 75 }],
    keywords: ['animated', 'animation', 'gif', 'webp', 'smaller'], run: gifToWebp() },
];
