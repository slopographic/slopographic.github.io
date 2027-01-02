/* Slop Diagram: files out. The diagram as SVG (crisp at any size; the diagram rides inside, so it opens here again), PNG
 * (1×, 2× or 3×, on white or transparent; the diagram rides inside it too), the diagram's own .json, or its Mermaid text
 * (.mmd). Out as a download (the panel's main button, Ctrl+Shift+E), to Slop Drive, or Open in… another app (SlopOuttake,
 * the one builder: it also has Save to Slop Drive…). Nothing leaves this device.
 *   DG.out.build(format) → Promise<{ blob, name }>   download(format)   saveToDrive(format)   openInItems()   png(doc, scale, bg)
 *   FORMATS: [{ id, ext, mime }]   Classic script. */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, M = D.model, S = () => g.DG.state;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const FORMATS = [{ id: 'svg', ext: 'svg', mime: 'image/svg+xml' }, { id: 'png', ext: 'png', mime: 'image/png' },
    { id: 'json', ext: 'json', mime: 'application/json' }, { id: 'mmd', ext: 'mmd', mime: 'text/plain' }];
  const MAX_PIXELS = 16e6;
  /** A file name from the diagram's title (no characters a file system refuses). */
  const fileBase = () => String(S().doc().title || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').trim().slice(0, 80) || t('diagram.app.untitled');
  const bgOf = () => (S().ui().bg === 'none' ? null : '#ffffff');

  /** A PNG of the diagram: its SVG drawn on a canvas at a scale (smaller when it would pass 16 million pixels). */
  async function png(doc, scale = 2, bg = '#ffffff') {
    const svg = D.svg.toSvg(doc, { background: bg, embed: false }), m = /width="(\d+)" height="(\d+)"/.exec(svg), w = +m[1], h = +m[2];
    const k = Math.min(scale, Math.sqrt(MAX_PIXELS / Math.max(1, w * h)));
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error(t('diagram.out.png_failed')))), 'image/png'));
      const bytes = D.pngmeta.add(new Uint8Array(await blob.arrayBuffer()), 'slop-diagram', M.serialize(doc));
      return new Blob([bytes], { type: 'image/png' });
    } finally { URL.revokeObjectURL(url); }
  }
  async function build(format) {
    const doc = S().doc(), f = FORMATS.find((x) => x.id === (format || S().ui().format)) || FORMATS[0], name = fileBase() + '.' + f.ext;
    if (f.id !== 'json' && f.id !== 'mmd' && !doc.nodes.length) throw new Error(t('diagram.out.empty'));
    if (f.id === 'svg') return { blob: new Blob([D.svg.toSvg(doc, { background: bgOf() })], { type: f.mime }), name, format: f.id };
    if (f.id === 'png') return { blob: await png(doc, S().ui().scale, bgOf()), name, format: f.id };
    if (f.id === 'json') return { blob: new Blob([M.serialize(doc)], { type: f.mime }), name, format: f.id };
    return { blob: new Blob([D.mermaidWrite.write(doc)], { type: f.mime }), name, format: f.id };
  }
  async function download(format) {
    const o = await build(format);
    g.SlopUI.download(o.blob, o.name);
    return o.name;
  }
  async function saveToDrive(format) {
    const o = await build(format), id = await g.SlopHub.put(o.blob, { name: o.name, from: 'diagram' });
    g.SlopUI.toast(t('diagram.out.saved', { name: o.name }));
    return { id, name: o.name };
  }
  function openInItems() {
    const f = FORMATS.find((x) => x.id === S().ui().format) || FORMATS[0];
    if (!g.SlopOuttake || !S().doc().nodes.length) return [];
    return g.SlopOuttake.items({ get: () => build().then((o) => o.blob), name: () => fileBase() + '.' + f.ext, type: f.mime, from: 'diagram', folder: true });
  }
  g.DG.out = { FORMATS, build, download, saveToDrive, openInItems, png, fileBase };
})(window);
