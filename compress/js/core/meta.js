/* Slop Compress core: keep or strip metadata. A picture drawn on a canvas loses all of it, so "Remove all" needs nothing;
 * "Keep" copies the original's EXIF (camera, lens, date, exposure, copyright, location) into the compressed file, and
 * "Keep, without location" the same without GPS. The EXIF is read and rewritten with SlopClean's parsers
 * (clean/js/core: the TIFF tree, the JPEG segments, the WebP chunks): the embedded thumbnail is dropped (it is the old
 * picture), the orientation becomes upright (the pixels already are) and the pixel size follows a resize. The colour
 * profile is not copied: the canvas gives sRGB pixels, which a file without a profile means. An original kept because it
 * was already smaller is cleaned the same way, byte for byte (SlopClean.strip). AVIF output keeps no metadata.
 * Pure; Node tests: tests/node/compress-meta.test.mjs. Classic script, after clean/js/core and core/png.js; sets
 * SlopCompress.meta:
 *   exifOf(u8) -> Uint8Array | null              the TIFF body of a JPEG's, WebP's or PNG's EXIF
 *   prepare(tiff, { gps, w, h }) -> Uint8Array | null    rewritten for the new file (null when nothing is left)
 *   inject(u8, fmt, tiff, { w, h, alpha }) -> Uint8Array the compressed file with that EXIF in it
 *   cleaned(u8, meta) -> Uint8Array | null       the original with what meta removes taken out (null: cannot) */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const C = () => g.SlopClean;
  const EXIF_ID = [0x45, 0x78, 0x69, 0x66, 0, 0];   // "Exif\0\0"
  const starts = (u8, at, ids) => ids.every((b, i) => u8[at + i] === b);
  const cat = (...parts) => S.png.concat(parts);

  function exifOf(u8) {
    const CL = C();
    if (!CL || !u8 || u8.length < 12) return null;
    try {
      if (CL.jpeg.isJpeg(u8)) {
        for (const sg of CL.jpeg.segments(u8).segs) if (sg.m === 0xe1 && starts(u8, sg.d, EXIF_ID)) return u8.slice(sg.d + 6, sg.e);
      } else if (CL.webp.isWebp(u8)) {
        for (const ch of CL.webp.chunks(u8)) if (ch.type === 'EXIF') return u8.slice(ch.d + (starts(u8, ch.d, EXIF_ID) ? 6 : 0), ch.e);
      } else if (CL.png.isPng(u8)) {
        for (const ch of S.png.chunks(u8)) if (ch.type === 'eXIf') return ch.data.slice();
      }
    } catch (e) { /* damaged metadata: none is kept */ }
    return null;
  }

  /** A SHORT or LONG value of one entry, in the tree's byte order. */
  function setNum(e, v, le) {
    const raw = new Uint8Array(e.type === 3 ? 2 : 4), dv = new DataView(raw.buffer);
    if (e.type === 3 && v <= 0xffff) dv.setUint16(0, v, le);
    else { e.type = 4; e.size = 4; dv.setUint32(0, v, le); }
    e.count = 1; e.raw = raw;
  }
  function prepare(tiff, o = {}) {
    const CL = C();
    if (!CL || !tiff) return null;
    try {
      const tree = CL.tiff.parse(tiff, { exifMode: true }), le = tree.le;
      for (const node of CL.tiff.nodesOf(tree.root)) for (const e of node.entries) {
        if (node.kind === 'ifd0' && e.tag === 0x0112) setNum(e, 1, le);   // upright: the pixels are drawn that way
        if (node.kind === 'exif' && o.w && (e.tag === 0xa002 || e.tag === 0xa003)) setNum(e, e.tag === 0xa002 ? o.w : o.h, le);
      }
      const remove = {};
      for (const c of CL.CATS) remove[c.id] = false;
      remove.thumbnail = true; remove.location = !o.gps;
      const out = CL.tiff.rewrite(tree, remove, CL.tags.blockGone(remove), true);
      return CL.tiff.countKept(out, true) ? out : null;
    } catch (e) { return null; }
  }

  function jpegWith(u8, tiff) {
    const len = tiff.length + 8;
    if (len > 0xffff) return u8;   // an APP1 segment holds at most 64 KB
    let at = 2;
    if (u8[2] === 0xff && u8[3] === 0xe0) at = 4 + ((u8[4] << 8) | u8[5]);   // after the JFIF header
    return cat(u8.subarray(0, at), Uint8Array.of(0xff, 0xe1, len >> 8, len & 255), Uint8Array.from(EXIF_ID), tiff, u8.subarray(at));
  }
  function pngWith(u8, tiff) {
    const idat = S.png.chunks(u8).find((c) => c.type === 'IDAT');
    return idat ? cat(u8.subarray(0, idat.start), S.png.chunk('eXIf', tiff), u8.subarray(idat.start)) : u8;
  }
  function riff(type, data) {
    const head = new Uint8Array(8);
    for (let i = 0; i < 4; i++) head[i] = type.charCodeAt(i);
    new DataView(head.buffer).setUint32(4, data.length, true);
    return cat(head, data, data.length & 1 ? Uint8Array.of(0) : new Uint8Array(0));
  }
  /** A WebP with an EXIF chunk: a simple file (one VP8 or VP8L chunk) becomes an extended one (VP8X first). */
  function webpWith(u8, tiff, o) {
    const CL = C(), list = CL.webp.chunks(u8);
    const parts = [];
    let vp8x = list.find((c) => c.type === 'VP8X');
    if (vp8x) {
      for (const c of list) {
        const raw = u8.slice(c.s, c.e + c.pad);
        if (c === vp8x) raw[8] |= 0x08;
        if (c.type !== 'EXIF') parts.push(raw);
      }
    } else {
      const d = new Uint8Array(10), w = (o.w || 1) - 1, h = (o.h || 1) - 1;
      d[0] = 0x08 | (o.alpha ? 0x10 : 0);
      d.set([w & 255, (w >> 8) & 255, (w >> 16) & 255, h & 255, (h >> 8) & 255, (h >> 16) & 255], 4);
      parts.push(riff('VP8X', d));
      for (const c of list) parts.push(u8.slice(c.s, c.e + c.pad));
    }
    parts.push(riff('EXIF', tiff));
    const body = cat(...parts), head = new Uint8Array(12);
    head.set([0x52, 0x49, 0x46, 0x46], 0);
    new DataView(head.buffer).setUint32(4, body.length + 4, true);
    head.set([0x57, 0x45, 0x42, 0x50], 8);
    return cat(head, body);
  }
  function inject(u8, fmt, tiff, o = {}) {
    if (!tiff || !tiff.length) return u8;
    try {
      if (fmt === 'jpeg') return jpegWith(u8, tiff);
      if (fmt === 'png') return pngWith(u8, tiff);
      if (fmt === 'webp') return webpWith(u8, tiff, o);
    } catch (e) { /* a file we cannot read back stays as the encoder wrote it */ }
    return u8;
  }

  /** The original, cleaned byte for byte: strip removes what describes the person or the camera (the colour profile and
   *  the print size stay), nogps only the location, keep nothing. */
  function cleaned(u8, meta) {
    const CL = C();
    if (meta === 'keep') return u8;
    if (!CL) return null;
    try {
      const remove = {};
      if (meta === 'nogps') { for (const c of CL.CATS) remove[c.id] = false; remove.location = true; }
      return CL.strip(u8, { remove }).bytes;
    } catch (e) { return null; }
  }

  S.meta = { exifOf, prepare, inject, cleaned };
})(typeof window !== 'undefined' ? window : globalThis);
