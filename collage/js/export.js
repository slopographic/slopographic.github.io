/* Slop Collage: the collage as a file. Drawn at the page size (core/sizes.js: social sizes in pixels, print sizes at
 * 300 dpi) by the preview's own drawing (core/draw.js), each photo read again at full size one at a time and let go once
 * drawn. PNG, JPEG (at the chosen quality) or PDF (pdf-lib, vendor/pdf-lib, the library Slop PDF ships: one page of the
 * paper's size with the collage on all of it). Out as a download, to Slop Drive, or Open in… another app (SlopOuttake,
 * the one builder). The last file made is kept until something changes. Classic script; window.CL.out. */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {}), C = g.SlopCollage;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const S = () => CL.state, P = () => CL.photos;
  const FORMATS = { png: { mime: 'image/png', ext: 'png' }, jpeg: { mime: 'image/jpeg', ext: 'jpg' }, pdf: { mime: 'application/pdf', ext: 'pdf' } };
  let made = null, busy = null;

  const format = () => (FORMATS[S().prefs().format] ? S().prefs().format : 'png');
  /** The file's name: the one typed in the panel (made safe), else "Collage 2026-12-24". */
  function name(fmt) {
    const typed = String(S().prefs().name || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    const d = new Date(), pad = (n) => String(n).padStart(2, '0');
    return (typed || t('collage.out.default_name', { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` })) + '.' + FORMATS[fmt || format()].ext;
  }
  const encode = (c, type, q) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error(t('collage.out.too_big')))), type, q));
  /** Every font the captions use, loaded before they are drawn (a canvas does not wait for a web font). */
  async function fonts(doc, px) {
    if (!document.fonts || !doc.cells.some((c) => c.caption && c.photo)) return;
    try { await document.fonts.load(C.draw.font(doc.cap, px)); } catch (e) { /* a missing font draws in the fallback */ }
  }
  /** The collage at full size, on a canvas. onStep(i, n) after each photo. */
  async function render(onStep) {
    const doc = S().get(), px = C.sizes.pixels(doc.size), W = px.w, H = px.h;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    if (!x) throw new Error(t('collage.out.too_big'));
    x.imageSmoothingQuality = 'high';
    await fonts(doc, Math.min(W, H) * 0.05);
    const L = C.layout.lengths(doc, W, H), frames = C.draw.frames(doc, W, H, (id) => P().size(id)), n = doc.cells.length;
    C.draw.background(x, doc, W, H);
    for (let i = 0; i < n; i++) {
      const cell = doc.cells[i], img = cell.photo ? await P().full(cell.photo) : null;
      try { C.draw.cell(x, doc, frames[i], cell, img, L, { preview: false }); } finally { P().release(img); }
      if (onStep) onStep(i + 1, n);
    }
    return c;
  }
  async function pdf(c, doc) {
    if (!g.PDFLib) await g.SlopLoad.group('cl-pdf');
    const L = g.PDFLib, page = C.sizes.points(doc.size), out = await L.PDFDocument.create();
    out.setTitle(name('pdf').replace(/\.pdf$/, ''));
    out.setCreator('Slop Collage'); out.setProducer('Slop Collage');   // i18n-ignore: the app's name in the file's properties
    const jpg = await out.embedJpg(new Uint8Array(await (await encode(c, 'image/jpeg', 0.92)).arrayBuffer()));
    out.addPage([page.w, page.h]).drawImage(jpg, { x: 0, y: 0, width: page.w, height: page.h });
    return new Blob([await out.save()], { type: 'application/pdf' });
  }
  const key = () => JSON.stringify([S().get(), format(), S().prefs().quality, name()]);
  /** The file in the chosen format: { blob, name, type } (made again only after a change). */
  async function make(onStep) {
    const doc = S().get();
    if (!C.doc.filled(doc)) throw new Error(t('collage.out.empty'));
    const k = key();
    if (made && made.key === k) return made;
    if (busy && busy.key === k) return busy.p;
    const fmt = format();
    const p = (async () => {
      let c;
      try { c = await render(onStep); } catch (e) { throw new Error(t('collage.out.failed', { msg: e.message })); }
      const q = Math.max(0.5, Math.min(1, Number(S().prefs().quality) || 0.92));
      const blob = fmt === 'pdf' ? await pdf(c, doc) : await encode(c, FORMATS[fmt].mime, fmt === 'jpeg' ? q : undefined);
      c.width = c.height = 0;   // let the big canvas go at once (Safari keeps its memory otherwise)
      made = { blob, name: name(fmt), type: FORMATS[fmt].mime, key: k };
      return made;
    })();
    busy = { key: k, p };
    try { return await p; } finally { if (busy && busy.p === p) busy = null; }
  }
  /** Runs one of the outputs with the panel's button busy, and says what went wrong in plain words. */
  async function run(what) {
    if (CL.panel) CL.panel.busy(true);
    try { return await what(); } catch (e) { if (g.SlopUI) g.SlopUI.toast(e.message, 6000); return null; } finally { if (CL.panel) CL.panel.busy(false); }
  }
  const download = () => run(async () => { const r = await make(); g.SlopUI.download(r.blob, r.name); g.SlopUI.toast(t('collage.out.downloaded', { name: r.name })); return r.name; });
  const saveToDrive = () => run(async () => {
    const r = await make(), id = await g.SlopHub.put(r.blob, { name: r.name, from: 'collage' });
    g.SlopUI.toast(t('collage.out.saved', { name: r.name }));
    return { id, name: r.name };
  });
  function openInItems() {
    if (!g.SlopOuttake || !C.doc.filled(S().get())) return [];
    const fmt = format();
    return g.SlopOuttake.items({ get: () => make().then((r) => r.blob), name: () => name(fmt), type: FORMATS[fmt].mime, from: 'collage', folder: true });
  }
  CL.out = { FORMATS, format, name, render, make, download, saveToDrive, openInItems, busy: () => !!busy };
})(window);
