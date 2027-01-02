/* Slop Trace: files in and out. In, one way only (shared/intake, spec 'trace'): a picture from the picker, a drop, a
 * paste, Slop Drive or another app (?drive=), or the sample; JPG, PNG, WebP, GIF, BMP, AVIF and SVG as the browser reads
 * them, iPhone HEIC through the shared decoder. A picture over 4096 pixels on its long side is scaled down to that (the
 * trace is then in those pixels; the note says so). Out: the SVG as a download, copied as text, to SlopVector, or Open
 * in… (SlopOuttake, the one builder, with Save to Slop Drive…); the traced picture as a PNG. Classic script;
 * window.SlopTraceApp.io: register(), pick(), decode(file), take(file), svgBlob(), name(), download(), copy(),
 * toVector(), png(), openInItems(), saveToDrive(). */
(function (g) {
  'use strict';
  const A = g.SlopTraceApp, S = () => A.state;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const MAX = 4096, HEIC = /\.(heic|heif)$/i;
  const isHeic = (f) => /image\/hei[cf]/.test(f.type || '') || HEIC.test(f.name || '');
  const isSvg = (f) => /svg/.test(f.type || '') || /\.svg$/i.test(f.name || '');

  async function source(file) {
    if (!isSvg(file)) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* not a format this browser reads that way */ } }
    if (isHeic(file)) {
      await g.SlopLoad.script('shared/heic/engine.js');
      const r = await g.SlopHeicEngine.decode(new Uint8Array(await file.arrayBuffer()), { ask: true });
      const c = document.createElement('canvas');
      c.width = r.width; c.height = r.height;
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.data), r.width, r.height), 0, 0);
      return c;
    }
    const url = URL.createObjectURL(file);
    try {
      const im = new Image();
      im.src = url;
      await im.decode();
      if (isSvg(file) && !(im.naturalWidth > 0)) { im.width = 1024; im.height = 1024; }   // an SVG without a size of its own
      return im;
    } catch (e) { throw new Error(t('trace.io.unreadable', { name: file.name || t('trace.io.noun') })); } finally { URL.revokeObjectURL(url); }
  }
  /** A picture file → { name, img (ImageData), width, height, natural: { width, height }, scaled, canvas }. */
  async function decode(file) {
    const src = await source(file);
    const w0 = src.naturalWidth || src.width, h0 = src.naturalHeight || src.height;
    if (!(w0 > 0 && h0 > 0)) throw new Error(t('trace.io.unreadable', { name: file.name || t('trace.io.noun') }));
    const k = Math.min(1, MAX / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0, w, h);
    if (src.close) src.close();
    const img = x.getImageData(0, 0, w, h);
    const name = String(file.name || '').replace(/\.[^.]+$/, '').trim() || t('trace.io.default_name');
    return { name, img, width: w, height: h, natural: { width: w0, height: h0 }, scaled: k < 1, canvas: c };
  }
  /** A picture file in: shown and traced; a colourful one in colour, a grey one as line art (unless the settings are
   *  the person's own, js/state.js setPicture). */
  async function take(file) {
    const pic = await decode(file), st = S();
    const want = A.app.colourful(pic.img) ? (st.opts.mode === 'color' ? st.preset : 'logo') : st.opts.mode === 'mono' ? st.preset : 'lineart';
    st.setPicture(pic, want);
    return pic.name;
  }
  function register() {
    g.SlopIntake.register({
      id: 'trace',
      accept: { types: ['image/*'], exts: ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.avif', '.svg', '.heic', '.heif'], noun: 'trace.io.noun', maxBytes: 80 * 1024 * 1024 },
      driveAccept: ['image/*'],
      limit: 1,
      process: (file) => take(file),
      after: () => { if (A.app) A.app.added(); },
    });
  }
  const pick = () => g.SlopIntake.pick({ to: 'trace', multiple: false });

  /* ---------- out ---------- */
  function name() {
    const own = (S().fileName || '').trim(), base = own || (S().pic ? S().pic.name : t('trace.io.default_name'));
    return base.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\.svg$/i, '').trim() + '.svg';
  }
  function svgText() {
    const r = S().result;
    if (!r || !r.layers.length) throw new Error(t(S().pic ? 'trace.io.nothing' : 'trace.io.no_picture'));
    return r.svg;
  }
  const svgBlob = () => new Blob([svgText()], { type: 'image/svg+xml' });
  function download() { const b = svgBlob(), n = name(); g.SlopUI.download(b, n); return n; }
  async function copy() {
    const text = svgText();
    try { await navigator.clipboard.writeText(text); } catch (e) { throw new Error(t('trace.io.copy_failed')); }
    g.SlopUI.toast(t('trace.io.copied'));
    return text.length;
  }
  /** The SVG to SlopVector: saved to Slop Drive and the editor opened on it (SlopOuttake's plain handover). */
  function toVector() { return g.SlopOuttake.send('vector', { get: svgBlob, name: name(), type: 'image/svg+xml', from: 'trace' }); }
  function openInItems() {
    if (!S().result || !S().result.layers.length || !g.SlopOuttake) return [];
    return g.SlopOuttake.items({ get: svgBlob, name, type: 'image/svg+xml', from: 'trace', folder: true });
  }
  async function saveToDrive() {
    const n = name(), id = await g.SlopHub.put(svgBlob(), { name: n, from: 'trace' });
    g.SlopUI.toast(t('trace.io.saved', { name: n }));
    return { id, name: n };
  }
  /** The traced picture drawn as a PNG at twice the picture's size (sharp on high-density screens and in print). */
  async function png() {
    const r = S().result, blob = svgBlob(), url = URL.createObjectURL(blob);
    try {
      const im = new Image();
      im.src = url;
      await im.decode();
      const k = Math.min(2, 8192 / Math.max(r.width, r.height)), c = document.createElement('canvas');
      c.width = Math.round(r.width * k); c.height = Math.round(r.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const out = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error(t('trace.io.not_written')))), 'image/png'));
      const n = name().replace(/\.svg$/, '.png');
      g.SlopUI.download(out, n);
      return n;
    } finally { URL.revokeObjectURL(url); }
  }
  A.io = { register, pick, decode, take, svgText, svgBlob, name, download, copy, toVector, openInItems, saveToDrive, png, MAX };
})(window);
