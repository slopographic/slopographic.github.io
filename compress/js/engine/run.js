/* Slop Compress: one picture, compressed with the settings. The type it is written as (core/settings.js outFormat), the
 * size it is drawn at (core/size.js dims, never bigger), then either the quality the person chose or, for a file size,
 * the best quality that fits (smaller in pixels a step at a time when even the lowest does not; PNG: the most colours
 * that fit). The metadata the person keeps is written in (core/meta.js); and when the result would be bigger than the
 * original of the same type and size, the original is kept (cleaned the same way). Every word the result carries is a
 * plain sentence for the list. Classic script; sets SlopCompress.run:
 *   compress(item, src, s, { signal, step(text) }) -> Promise<result>
 *     item: { file, type, alpha }   src: the decoded picture (engine/decode.js load; the caller closes it)
 *     result: { blob, size, w, h, fmt, ext, kept, q, colours, fits, notes: [text] } */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const t = (k, v) => S.t(k, v);
  const stopIf = (signal) => { if (signal && signal.aborted) throw new DOMException('Stopped', 'AbortError'); };
  const LABEL = { jpeg: 'JPEG', webp: 'WebP', png: 'PNG', avif: 'AVIF' };

  /** A canvas as a file of the type: the canvas encoder, or the AV1 encoder for AVIF where the canvas cannot. */
  function encode(cv, fmt, q, can, alpha) {
    if (fmt === 'avif' && !can.avifCanvas) return S.av1.encode(cv, q, { alpha });
    return S.codecs.canvas(cv, fmt, q / 100);
  }

  async function pngOut(src, d, s, o) {
    const target = s.mode === 'size' ? s.target * 1024 : 0;
    let scale = 1;
    for (;;) {
      stopIf(o.signal);
      const w = Math.max(1, Math.round(d.w * scale)), h = Math.max(1, Math.round(d.h * scale));
      const cv = S.decode.draw(src, w, h, null), px = cv.getContext('2d').getImageData(0, 0, w, h).data;
      cv.width = cv.height = 0;
      const r = await S.codecs.png(px, w, h, target ? { op: 'fit', png: s.png, dither: s.dither, target } : { op: 'png', png: s.png, colours: s.colours, dither: s.dither }, o.signal);
      if (!target || r.fits || Math.max(w, h) * 0.85 < 16) return { bytes: r.bytes, w, h, colours: r.colours, fits: r.fits, q: null };
      scale *= 0.85;
      o.step(t('compress.step.smaller', { w: Math.round(d.w * scale), h: Math.round(d.h * scale) }));
    }
  }
  async function canvasOut(src, d, s, fmt, bg, can, alpha, o) {
    let cur = null, at = 0;
    const canvasAt = (scale) => {
      if (scale !== at) { if (cur) cur.width = cur.height = 0; cur = S.decode.draw(src, Math.max(1, Math.round(d.w * scale)), Math.max(1, Math.round(d.h * scale)), bg); at = scale; }
      return cur;
    };
    const make = async (q, scale = 1) => {
      stopIf(o.signal);
      if (s.mode === 'size') o.step(t('compress.step.trying', { q }));
      const cv = canvasAt(scale), b = await encode(cv, fmt, q, can, alpha);
      return { size: b.size, blob: b, q, w: cv.width, h: cv.height };
    };
    try {
      if (s.mode !== 'size') { const r = await make(s.quality); return Object.assign(r, { fits: true }); }
      const r = await S.size.fit(make, s.target * 1024, { lo: 5, hi: 95, steps: 6, minScale: 16 / Math.max(d.w, d.h) });
      return Object.assign(r.out, { fits: r.fits });
    } finally { if (cur) cur.width = cur.height = 0; }
  }

  async function compress(item, src, s, o = {}) {
    o.step = o.step || (() => {});
    const can = await S.codecs.can(), fmt = S.settings.outFormat(s, item.type, can, item.alpha), notes = [];
    const d = S.size.dims(src.w, src.h, s);
    // JPEG has no see-through parts; neither has AVIF from the AV1 encoder when it cannot write alpha
    const flat = fmt === 'jpeg' || (fmt === 'avif' && !can.avifCanvas && !(S.av1 && S.av1.alpha));
    const bg = flat && item.alpha ? s.bg : flat ? '#ffffff' : null;
    if (s.format !== 'auto' && fmt !== s.format) notes.push(t('compress.note.fallback', { want: LABEL[s.format], got: LABEL[fmt] }));
    if (flat && item.alpha) notes.push(t('compress.note.filled', { format: LABEL[fmt] }));
    if (item.anim) notes.push(t('compress.note.first_frame'));
    o.step(t('compress.step.compressing'));
    const r = fmt === 'png' ? await pngOut(src, d, s, o) : await canvasOut(src, d, s, fmt, bg, can, item.alpha, o);
    stopIf(o.signal);
    let bytes = r.bytes || new Uint8Array(await r.blob.arrayBuffer()), orig = null, kept = false;
    const original = async () => (orig = orig || new Uint8Array(await item.file.arrayBuffer()));
    if (s.meta !== 'strip') {
      if (fmt === 'avif') notes.push(t('compress.note.avif_meta'));
      else {
        const tiff = S.meta.prepare(S.meta.exifOf(await original()), { gps: s.meta === 'keep', w: r.w, h: r.h });
        if (tiff) bytes = S.meta.inject(bytes, fmt, tiff, { w: r.w, h: r.h, alpha: !!item.alpha && fmt !== 'jpeg' });
        else if (/heic|avif|tiff/.test(item.type)) notes.push(t('compress.note.meta_unread'));
      }
    }
    if (s.smaller && S.settings.mime(fmt) === item.type && r.w === src.w && r.h === src.h && item.file.size <= bytes.length * 1.1 + 65536) {
      const c = S.meta.cleaned(await original(), s.meta);
      if (c && c.length <= bytes.length) { bytes = c; kept = true; }
    }
    const target = s.target * 1024;
    if (s.mode === 'size' && !kept) {
      if (!r.fits) notes.push(t('compress.note.no_fit', { target: S.fmtBytes(target), size: S.fmtBytes(bytes.length) }));
      else if (r.w < d.w) notes.push(t('compress.note.shrunk', { w: r.w, h: r.h }));
    }
    const mime = kept ? item.type : S.settings.mime(fmt);
    return { blob: new Blob([bytes], { type: mime }), size: bytes.length, w: r.w, h: r.h, fmt, ext: S.settings.ext(fmt), kept, q: r.q, colours: r.colours || null,
      fits: kept ? bytes.length <= target || s.mode !== 'size' : r.fits, notes };
  }

  S.run = { compress, LABEL };
})(window);
