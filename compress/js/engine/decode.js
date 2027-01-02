/* Slop Compress: reading pictures and drawing them at their new size. A file's type comes from its first bytes (a
 * phone's HEIC often has no type, a renamed file the wrong one). The browser decodes it, upright as the camera meant
 * (createImageBitmap with the EXIF orientation); an iPhone HEIC photo that this browser cannot read goes to the HEIC
 * decoder File convert uses (shared/heic/engine.js, libheif in WebAssembly, downloaded once after its notice). Shrinking
 * halves in steps (each step averages 2×2 pixels) and then draws once with high smoothing, so a big reduction stays
 * sharp without shimmer. Classic script; sets SlopCompress.decode:
 *   sniff(u8) -> 'image/jpeg' | 'image/png' | … | ''   animated(file, type) -> Promise<bool>   load(file) -> { node, w, h, close() }
 *   hasAlpha(src) -> bool    draw(src, w, h, bg) -> canvas    thumb(src, edge) -> Promise<url>    shown(file, src) -> Promise<url> */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const ascii = (u8, a, b) => String.fromCharCode(...u8.subarray(a, b));

  /** The picture type from the file's first bytes. */
  function sniff(u8) {
    if (u8.length < 12) return '';
    if (u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return 'image/jpeg';
    if (u8[0] === 0x89 && ascii(u8, 1, 4) === 'PNG') return 'image/png';
    if (ascii(u8, 0, 4) === 'RIFF' && ascii(u8, 8, 12) === 'WEBP') return 'image/webp';
    if (ascii(u8, 0, 3) === 'GIF') return 'image/gif';
    if (u8[0] === 0x42 && u8[1] === 0x4d) return 'image/bmp';
    if ((u8[0] === 0x49 && u8[1] === 0x49 && u8[2] === 42) || (u8[0] === 0x4d && u8[1] === 0x4d && u8[3] === 42)) return 'image/tiff';
    if (ascii(u8, 4, 8) === 'ftyp') {
      const brands = ascii(u8, 8, Math.min(u8.length, 40));
      if (/avi[fs]/.test(brands)) return 'image/avif';
      if (/hei[cxms]|mif1|msf1|hev[cx]/.test(brands)) return 'image/heic';
    }
    if (u8[0] === 0 && u8[1] === 0 && u8[2] === 1 && u8[3] === 0) return 'image/x-icon';
    return '';
  }

  /** Whether a picture is an animation (GIF with more than one frame, APNG, animated WebP): only its first frame is kept. */
  async function animated(file, type) {
    if (type === 'image/gif' && file.size < 64e6) {
      const u8 = new Uint8Array(await file.arrayBuffer());
      let n = 0;
      for (let i = 13; i < u8.length - 2 && n < 2; i++) if (u8[i] === 0x21 && u8[i + 1] === 0xf9 && u8[i + 2] === 4) n++;
      return n > 1;
    }
    const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
    if (type === 'image/png') { for (let i = 8; i < head.length - 8; i++) { if (ascii(head, i, i + 4) === 'acTL') return true; if (ascii(head, i, i + 4) === 'IDAT') return false; } }
    if (type === 'image/webp') return ascii(head, 12, 16) === 'VP8X' && (head[20] & 0x02) !== 0;
    return false;
  }

  let heicP = null;
  /** shared/heic/engine.js, loaded the first time a HEIC photo needs it (its own notice asks before any download). */
  function heic() {
    if (g.SlopHeicEngine) return Promise.resolve(g.SlopHeicEngine);
    if (!heicP) heicP = new Promise((res, rej) => {
      g.SlopHeicBase = new URL('../shared/heic/', g.location.href).href;
      const s = Object.assign(document.createElement('script'), { src: new URL('../shared/heic/engine.js', g.location.href).href });
      s.onload = () => res(g.SlopHeicEngine); s.onerror = () => { heicP = null; rej(new Error(S.t('compress.err.heic_engine'))); };
      document.head.append(s);
    });
    return heicP;
  }

  async function load(file, type) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { node: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch (e) { /* not a type this browser reads: below */ }
    if (type === 'image/heic') {
      const E = await heic();
      let r;
      try { r = await E.decode(new Uint8Array(await file.arrayBuffer()), { ask: true }); } catch (e) {
        throw new Error(e && e.code === 'declined' ? S.t('compress.err.heic_declined') : S.t('compress.err.heic_failed'));
      }
      const c = canvas(r.width, r.height);
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.data.buffer, r.data.byteOffset, r.data.byteLength), r.width, r.height), 0, 0);
      return { node: c, w: c.width, h: c.height, close: () => { c.width = c.height = 0; } };
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!img.naturalWidth) throw new Error('empty');
      return { node: img, w: img.naturalWidth, h: img.naturalHeight, close: () => {} };
    } catch (e) {
      throw new Error(S.t('compress.err.unreadable'));
    } finally { URL.revokeObjectURL(url); }
  }

  /** True when any pixel of the picture is see-through (checked on a copy of at most 512 px a side, then in full when
   *  the copy is opaque but the picture is big: one stray see-through pixel still counts). */
  function hasAlpha(src) {
    const scan = (w, h) => {
      const c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(src.node, 0, 0, w, h);
      const px = x.getImageData(0, 0, w, h).data;
      for (let i = 3; i < px.length; i += 4) if (px[i] < 255) return true;
      return false;
    };
    const k = Math.min(1, 512 / Math.max(src.w, src.h));
    if (scan(Math.max(1, Math.round(src.w * k)), Math.max(1, Math.round(src.h * k)))) return true;
    return k < 1 && src.w * src.h <= 40e6 ? scan(src.w, src.h) : false;
  }

  /** The picture at w × h on a new canvas, over bg when given (JPEG has no see-through). */
  function draw(src, w, h, bg) {
    let cur = src.node, cw = src.w, ch = src.h;
    for (;;) {   // halve while the next half is still at least the size wanted
      const nw = cw / 2 >= w ? Math.ceil(cw / 2) : cw, nh = ch / 2 >= h ? Math.ceil(ch / 2) : ch;
      if (nw === cw && nh === ch) break;
      const c = canvas(nw, nh), x = c.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(cur, 0, 0, nw, nh);
      if (cur !== src.node) cur.width = cur.height = 0;
      cur = c; cw = nw; ch = nh;
    }
    const out = canvas(w, h), x = out.getContext('2d', { willReadFrequently: !bg });
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, w, h);
    if (cur !== src.node) cur.width = cur.height = 0;
    return out;
  }
  const blobOf = (c, mime, q) => new Promise((res) => c.toBlob(res, mime, q));
  /** A small JPEG of the picture for the list (a see-through one as PNG). */
  async function thumb(src, edge = 160, alpha = false) {
    const k = Math.min(1, edge / Math.max(src.w, src.h)), c = draw(src, Math.max(1, Math.round(src.w * k)), Math.max(1, Math.round(src.h * k)), alpha ? null : '#ffffff');
    const b = await blobOf(c, alpha ? 'image/png' : 'image/jpeg', 0.82);
    c.width = c.height = 0;
    return b ? URL.createObjectURL(b) : '';
  }
  /** What the "before" side shows: the file itself where an <img> shows it, else (HEIC, TIFF) the decoded picture. */
  async function shown(file, src, type) {
    if (/^image\/(jpeg|png|webp|gif|bmp|avif|x-icon)$/.test(type)) return URL.createObjectURL(file);
    const c = draw(src, src.w, src.h, null), b = await blobOf(c, 'image/png');
    c.width = c.height = 0;
    return b ? URL.createObjectURL(b) : '';
  }

  S.decode = { sniff, animated, load, hasAlpha, draw, thumb, shown, canvas };
})(window);
