/* Photos of receipts and papers for Images to PDF (images-pdf.js): "Find the document and crop" and the Look, done by
 * Slop Scan's own picture code (scan/js/core: detect, warp, filters, crop.js), loaded into the page only the first time
 * a file is converted with either of them, so an ordinary Images to PDF loads none of it. Browser only (canvas).
 *   loadScan() → SlopScan.crop             the scan scripts, once, in order (classic scripts)
 *   docForPdf(blob, kind, { crop, look }) → { bytes, mime, width, height, found }
 *       the photo upright, the long side at most FULL px; with crop, the document found and made flat (found false: the
 *       whole photo); in the look (original, gray, bw). Black and white is a PNG (sharp letters), the rest JPEG.
 *   cropped(name) → true | false | undefined   what the last crop of a file with this name (any extension) found; the
 *       cards use it to say which photos were kept whole (a route's middle file, IMG_1.jpg from IMG_1.heic, counts too) */
import { decodeSource, makeCanvas, canvasToBlob } from './image.js';
import { stemOf } from '../io/files.js';

const ROOT = new URL('../../../', import.meta.url);
const SCRIPTS = ['geom', 'detect', 'warp', 'filters', 'crop'];
const FULL = 2400, FIND = 400;   // as Slop Scan: the picture cut from, and the copy the page is looked for in
let loading = null;
const seen = new Map();   // the stem of a file's name (lower case) → found

function script(rel) {
  return new Promise((res, rej) => {
    const src = new URL(rel, ROOT).href;
    if ([...document.scripts].some((s) => s.src === src)) { res(); return; }
    document.head.append(Object.assign(document.createElement('script'), { src, async: false, onload: res, onerror: () => rej(new Error('Could not load ' + rel)) }));
  });
}
export function loadScan() {
  const S = () => window.SlopScan || {};
  if (SCRIPTS.every((k) => S()[k])) return Promise.resolve(S().crop);
  if (!loading) {
    loading = (async () => {
      for (const k of SCRIPTS) if (!S()[k]) await script(`scan/js/core/${k}.js`);
      return S().crop;
    })().catch((e) => { loading = null; throw e; });
  }
  return loading;
}

/** The picture's pixels with the long side at most max (drawn on white: transparency has no place on paper). */
function pixels(src, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h)), c = makeCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, c.width, c.height);
  const img = x.getImageData(0, 0, c.width, c.height);
  c.width = c.height = 0;
  return { data: img.data, width: img.width, height: img.height };
}

export async function docForPdf(blob, kind, { crop = true, look = 'original', name = '' } = {}) {
  const C = await loadScan(), src = await decodeSource(blob, kind);
  let full, small;
  try {
    full = pixels(src.source, src.w, src.h, FULL);
    small = crop ? pixels(src.source, src.w, src.h, FIND) : null;
  } finally { src.close(); }
  const r = C.cut(full, small, { find: !!crop, look });
  if (crop && name) seen.set(stemOf(name).toLowerCase(), r.found);
  const c = makeCanvas(r.img.width, r.img.height);
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.img.data.buffer, r.img.data.byteOffset, r.img.data.length), r.img.width, r.img.height), 0, 0);
  const mime = look === 'bw' ? 'image/png' : 'image/jpeg';
  const out = await canvasToBlob(c, mime, 0.9);
  c.width = c.height = 0;
  return { bytes: new Uint8Array(await out.arrayBuffer()), mime, width: r.img.width, height: r.img.height, found: r.found };
}

export const cropped = (name) => seen.get(stemOf(name).toLowerCase());
