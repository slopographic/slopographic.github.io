// A watermark (shared/watermark/spec.js) as shapes of a page (page.js), so that a PDF has it where the screen and the
// pictures have it: placed and sized from the trimmed page, set in the embedded page fonts with their fallbacks, and
// never on the strip a print shop cuts off. Needs spec.js and spec-layout.js. Pure; also module.exports. window.SlopPageMark:
//   seen(spec, { w, h }) -> spec       as the preview shows it: it paints on a sheet 900 px wide, with letters of 8 px at least
//   ops(spec, { w, h }, { page, pages, measure, logo }) -> [op]      page: counted from 0, as the spec does
//       measure(text, layer, px) -> { width, rise } in px: how the screen sets the text (rise: top of the line to baseline)
//       logo(layer) -> { url, w, h } a PNG or JPEG data URL and its size, or null when it cannot be read
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopPageMark = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const FRAME = 900, FONTS = { sans: 'modern', serif: 'serif', mono: 'mono' };

  function seen(spec, size) {
    const S = root.SlopWatermarkSpec, least = (S.MIN_PX / FRAME) * (size.w / Math.min(size.w, size.h));
    return S.normalize(Object.assign({}, spec, { layers: spec.layers.map((L) => (L.kind === 'text' && L.size < least ? Object.assign({}, L, { size: least }) : L)) }));
  }
  function ops(spec, size, o) {
    const S = root.SlopWatermarkSpec, W = FRAME, H = (FRAME * size.h) / size.w, mm = size.w / FRAME, out = [];
    for (let L of S.normalize(spec).layers) {
      if (!S.active(L, { page: o.page, pages: o.pages })) continue;
      const pic = L.kind === 'logo' && L.logo ? o.logo(L) : null;
      if (!pic && !(L.kind === 'text' && L.text.trim())) continue;
      if (pic && !(L.logoW > 0 && L.logoH > 0)) L = Object.assign({}, L, { logoW: pic.w, logoH: pic.h });
      let rise = 0;
      const item = S.itemSize(L, W, H, (text, px) => { const m = o.measure(text, L, px); rise = m.rise; return m.width; });
      const at = S.placements(L, W, H, item), alpha = L.opacity;
      for (const p of at.items) {
        const turn = at.rot ? { deg: at.rot, x: p.cx * mm, y: p.cy * mm } : undefined, left = (p.cx - item.w / 2) * mm, top = (p.cy - item.h / 2) * mm;
        if (L.kind === 'logo') { out.push({ t: 'image', x: left, y: top, w: item.w * mm, h: item.h * mm, ref: { url: pic.url }, alpha, turn }); continue; }
        // the printed font may be a little wider than the screen's: the edge the text leans on stays where it is
        const side = L.tile ? 'c' : L.position.charAt(1), align = side === 'l' ? 'left' : side === 'r' ? 'right' : 'center';
        out.push({ t: 'text', s: L.text, x: side === 'l' ? left : side === 'r' ? left + item.w * mm : p.cx * mm, y: top + rise * mm, font: FONTS[L.font] || 'modern', size: item.px * mm,
          bold: L.bold, italic: false, fill: L.colour, align, alpha, turn });
      }
    }
    return out;
  }
  return { seen, ops };
});
