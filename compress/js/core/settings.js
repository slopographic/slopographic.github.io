/* Slop Compress core: the settings and what they mean for one picture. One settings object for the whole batch:
 *   format   auto (each picture keeps its type) | jpeg | webp | png | avif
 *   mode     quality (the slider) | size (each picture made to fit a file size, at the best quality that fits)
 *   quality  1–100 for JPEG, WebP and AVIF; target: the file size in KB (size mode)
 *   png      lossy (fewer colours, like TinyPNG) | lossless (the same pixels, written smaller); colours 2–256; dither 0–100
 *   resize   none | long (long edge, px) | width (px) | scale (%); pictures are never made bigger
 *   meta     strip (remove all) | nogps (keep the camera, date and so on, but not the location) | keep
 *   smaller  keep the original when the result would be bigger (same type, same size)
 *   bg       the colour behind see-through parts in a JPEG
 * Pure; Node tests: tests/node/compress-core.test.mjs. Classic script; sets SlopCompress.settings:
 *   DEFAULTS, FORMATS, normalize(o), outFormat(s, mime, can, alpha), ext(fmt), mime(fmt), signature(s, fmt), outName(name, ext, used)
 *   can: { webp, avif } what this browser can write (engine/encode.js probes it) */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const DEFAULTS = Object.freeze({ format: 'auto', mode: 'quality', quality: 80, target: 200, png: 'lossy', colours: 256, dither: 100,
    resize: 'none', long: 1920, width: 1280, scale: 50, meta: 'strip', smaller: true, bg: '#ffffff' });
  const FORMATS = ['auto', 'jpeg', 'webp', 'png', 'avif'];
  const MIME = { jpeg: 'image/jpeg', webp: 'image/webp', png: 'image/png', avif: 'image/avif' };
  const EXT = { jpeg: 'jpg', webp: 'webp', png: 'png', avif: 'avif' };
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  const num = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

  /** A full, valid settings object from any partial one (unknown values fall back to the defaults). */
  function normalize(o) {
    const s = Object.assign({}, DEFAULTS, o || {}), D = DEFAULTS;
    return {
      format: pick(s.format, FORMATS, D.format), mode: pick(s.mode, ['quality', 'size'], D.mode), quality: num(s.quality, 1, 100, D.quality),
      target: Math.min(500000, Math.max(5, Math.round(Number(s.target)) || D.target)),
      png: pick(s.png, ['lossy', 'lossless'], D.png), colours: num(s.colours, 2, 256, D.colours), dither: num(s.dither, 0, 100, D.dither),
      resize: pick(s.resize, ['none', 'long', 'width', 'scale'], D.resize), long: num(s.long, 16, 16384, D.long), width: num(s.width, 16, 16384, D.width),
      scale: num(s.scale, 5, 100, D.scale), meta: pick(s.meta, ['strip', 'nogps', 'keep'], D.meta), smaller: s.smaller !== false,
      bg: /^#[0-9a-f]{6}$/i.test(String(s.bg)) ? String(s.bg).toLowerCase() : D.bg,
    };
  }

  /** The type a picture is written as. Auto keeps the picture's type where this browser can write it; a type it
   *  cannot (WebP or AVIF in some browsers, HEIC, TIFF, GIF, BMP) becomes PNG for a see-through or drawn picture and
   *  JPEG for a photo. A chosen type the browser cannot write falls back the same way. */
  function outFormat(s, mime, can, alpha) {
    can = can || {};
    const ok = (f) => f === 'jpeg' || f === 'png' || !!can[f];
    const plain = alpha ? 'png' : 'jpeg';
    if (s.format !== 'auto') return ok(s.format) ? s.format : s.format === 'avif' && can.webp ? 'webp' : plain;
    const m = String(mime || '').toLowerCase();
    if (m === 'image/jpeg' || m === 'image/jpg' || m === 'image/pjpeg') return 'jpeg';
    if (m === 'image/png' || m === 'image/apng') return 'png';
    if (m === 'image/webp') return ok('webp') ? 'webp' : plain;
    if (m === 'image/avif') return ok('avif') ? 'avif' : ok('webp') ? 'webp' : plain;
    if (/^image\/(gif|bmp|x-ms-bmp|x-icon|vnd\.microsoft\.icon)$/.test(m)) return 'png';
    return plain;   // HEIC, HEIF, TIFF and the rest: photos
  }
  const ext = (fmt) => EXT[fmt] || 'jpg';
  const mime = (fmt) => MIME[fmt] || 'image/jpeg';
  /** What decides one output: two pictures (or two runs) with the same signature get the same file. */
  function signature(s, fmt) {
    const size = s.resize === 'none' ? 'none' : s.resize + ':' + s[s.resize];
    const how = s.mode === 'size' ? 'size:' + s.target : fmt === 'png' ? s.png + (s.png === 'lossy' ? ':' + s.colours + ':' + s.dither : '') : 'q:' + s.quality;
    return [fmt, how, size, s.meta, s.smaller ? 1 : 0, fmt === 'jpeg' ? s.bg : '', fmt === 'png' && s.mode === 'size' ? s.png + ':' + s.dither : ''].join('|');
  }
  /** "Holiday photo.HEIC" → "Holiday photo.jpg"; a name already used in this batch gets "-2", "-3"… */
  function outName(name, extension, used) {
    const s = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim(), stem = s.replace(/\.[^.]+$/, '') || 'picture';
    let out = stem + '.' + extension, n = 2;
    if (used) { while (used.has(out.toLowerCase())) out = stem + '-' + n++ + '.' + extension; used.add(out.toLowerCase()); }
    return out;
  }

  S.settings = { DEFAULTS, FORMATS, normalize, outFormat, ext, mime, signature, outName };
})(typeof window !== 'undefined' ? window : globalThis);
