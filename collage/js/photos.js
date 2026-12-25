/* Slop Collage: the photos added this visit. Each is read once (upright, as the camera held it), and kept as
 *   small    a copy at most 1280 px on its long side, which the preview draws (fast at every drag)
 *   thumb    a 200 px JPEG for the photo strip (an object URL)
 *   blob     the file itself, read again at full size only when the collage is made (one photo at a time, so nine
 *            phone photos do not fill a phone's memory); a photo the browser cannot read (HEIC outside Safari) is kept
 *            as a JPEG of what the shared decoder made of it
 * Nothing leaves the device and nothing is stored: the photos are gone when the page closes. Classic script;
 * window.CL.photos: add(file) → photo, get(id), size(id) → { w, h }, small(id), full(id) → drawable, all(), count(). */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const SMALL = 1280, THUMB = 200;
  const HEIC = /\.(heic|heif)$/i;
  const isHeic = (f) => /image\/hei[cf]/.test(f.type || '') || HEIC.test(f.name || '');
  const store = new Map();
  let seq = 0;

  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const encode = (c, type, q) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error(t('collage.io.not_written')))), type, q));
  /** The upright picture of a photo file, as a bitmap, canvas or image. heic: allow the shared decoder (asks first). */
  async function decode(blob, name, heic) {
    // compat-ok: createImageBitmap's options are tried first; Safari reads its own photos, and an <img> is the fallback
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) { /* not a format this browser reads this way */ }
    if (heic) {
      await g.SlopLoad.script('shared/heic/engine.js');
      const r = await g.SlopHeicEngine.decode(new Uint8Array(await blob.arrayBuffer()), { ask: true });
      const c = canvas(r.width, r.height);
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.data), r.width, r.height), 0, 0);
      c.decoded = true;   // made by the decoder: add() keeps a JPEG of it
      return c;
    }
    const url = URL.createObjectURL(blob);
    try { const im = new Image(); im.src = url; await im.decode(); return im; }
    catch (e) { throw new Error(t('collage.io.unreadable', { name: name || 'photo' })); }
    finally { URL.revokeObjectURL(url); }
  }
  const dims = (src) => ({ w: src.naturalWidth || src.width, h: src.naturalHeight || src.height });
  /** A copy of src at most max px on its long side. */
  function shrink(src, max) {
    const d = dims(src), k = Math.min(1, max / Math.max(d.w, d.h)), c = canvas(d.w * k, d.h * k), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  const release = (src) => { if (src && src.close) src.close(); };

  async function add(file) {
    const heic = isHeic(file), src = await decode(file, file.name, heic), d = dims(src);
    if (!(d.w > 0 && d.h > 0)) { release(src); throw new Error(t('collage.io.unreadable', { name: file.name || 'photo' })); }
    try {
      const small = shrink(src, SMALL);
      // a HEIC read by the decoder is kept as a JPEG of the same size, so the full photo reads anywhere later
      const blob = src.decoded ? await encode(src, 'image/jpeg', 0.92) : file;
      const thumb = URL.createObjectURL(await encode(shrink(small, THUMB), 'image/jpeg', 0.8));
      const id = 'p' + (++seq) + '-' + Date.now().toString(36);
      const p = { id, name: file.name || t('collage.io.photo_name', { n: seq }), w: d.w, h: d.h, small, thumb, blob };
      store.set(id, p);
      return p;
    } finally { release(src); }
  }
  const get = (id) => store.get(id) || null;
  const size = (id) => { const p = store.get(id); return p ? { w: p.w, h: p.h } : null; };
  const small = (id) => { const p = store.get(id); return p ? p.small : null; };
  /** The photo at full size, for the file. The caller releases it (close()) when drawn. */
  async function full(id) {
    const p = store.get(id);
    if (!p) return null;
    return decode(p.blob, p.name, false);
  }
  CL.photos = { add, get, size, small, full, release, all: () => [...store.values()], count: () => store.size };
})(window);
