/* Slop Collage: drawing a collage on a 2D canvas context, the same for the preview and the file (only the size and the
 * pictures differ: the preview draws small copies of the photos, the export the photos themselves, one at a time).
 * No DOM of its own (a context is passed in); a page gets window.SlopCollage.draw, Node tests load it with a stand-in.
 *   frames(doc, W, H, sizeOf) → [frame]   each cell on a W × H page (sizeOf(id) → { w, h }: a freeform frame takes its
 *       photo's shape)
 *   background(ctx, doc, W, H)
 *   cell(ctx, doc, frame, content, img, L, { preview })   one cell: its photo (img: anything drawImage takes, with width
 *       and height) covering it as zoomed and moved, clipped to its rounded corners, the photo border, the caption; an
 *       empty cell shows a + in the preview and nothing in the file. L = core/layout.js lengths
 *   paint(ctx, doc, W, H, { image(id), sizeOf(id), preview })   all of it
 *   font(cap, px) → the CSS font of a caption; FONTS: the families */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopCollage = root.SlopCollage || {}).draw = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const C = () => root.SlopCollage || {};
  const lay = () => (typeof module === 'object' && module.exports ? require('./layout.js') : C().layout);   // i18n-ignore
  const tpls = () => (typeof module === 'object' && module.exports ? require('./templates.js') : C().templates);   // i18n-ignore
  const FONTS = { sans: [600, '"Archivo", "Archivo Fallback", system-ui, sans-serif'], serif: [400, '"Instrument Serif", "Instrument Serif Fallback", Georgia, serif'],
    hand: [700, '"Caveat", "Comic Sans MS", cursive'], script: [700, '"Dancing Script", "Brush Script MT", cursive'] };
  const SIZE = { s: 0.075, m: 0.095, l: 0.125 };
  const font = (cap, px) => { const f = FONTS[cap && cap.font] || FONTS.sans; return `${f[0]} ${Math.round(px * 10) / 10}px ${f[1]}`; };
  const isFree = (doc) => { const t = tpls().byId(doc.tpl); return !!t && t.kind === 'free'; };

  function frames(doc, W, H, sizeOf) {
    const L = lay(), t = tpls().byId(doc.tpl);
    if (!t) return [];
    if (t.kind !== 'free') return L.rects(t.cells, W, H, L.lengths(doc, W, H)).map((r) => Object.assign(r, { rot: 0 }));
    return doc.cells.map((c, i) => {
      const z = c.photo && sizeOf ? sizeOf(c.photo) : null, s = z ? L.turned(z, c.turn) : null;
      return L.frame(doc.spots[i] || { x: 0.5, y: 0.5, s: 0.4, rot: 0 }, s ? s.w / s.h : 4 / 3, W, H);
    });
  }
  /** A rounded rectangle as the context's current path. */
  function rr(ctx, x, y, w, h, r) {
    const k = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    ctx.beginPath();
    if (!k) { ctx.rect(x, y, w, h); return; }
    ctx.moveTo(x + k, y); ctx.lineTo(x + w - k, y); ctx.arcTo(x + w, y, x + w, y + k, k); ctx.lineTo(x + w, y + h - k);
    ctx.arcTo(x + w, y + h, x + w - k, y + h, k); ctx.lineTo(x + k, y + h); ctx.arcTo(x, y + h, x, y + h - k, k);
    ctx.lineTo(x, y + k); ctx.arcTo(x, y, x + k, y, k); ctx.closePath();
  }
  function background(ctx, doc, W, H) { ctx.fillStyle = doc.bg; ctx.fillRect(0, 0, W, H); }
  /** The photo over the box (local coordinates), turned in quarter turns, zoomed and moved as the content says. */
  function photo(ctx, box, c, img) {
    const L = lay(), nat = { w: img.width, h: img.height }, t = L.turned(nat, c.turn), f = L.fit(box, t, c);
    ctx.save();
    ctx.translate(f.x + f.w / 2, f.y + f.h / 2);
    if (c.turn) ctx.rotate((c.turn * Math.PI) / 2);
    const odd = c.turn % 2 === 1, dw = odd ? f.h : f.w, dh = odd ? f.w : f.h;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  }
  function placeholder(ctx, box) {
    ctx.fillStyle = 'rgba(128, 128, 128, 0.2)';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    const s = Math.max(6, Math.min(box.w, box.h) * 0.12), cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    ctx.strokeStyle = 'rgba(128, 128, 128, 0.8)'; ctx.lineWidth = Math.max(1.5, s * 0.14); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - s / 2, cy); ctx.lineTo(cx + s / 2, cy); ctx.moveTo(cx, cy - s / 2); ctx.lineTo(cx, cy + s / 2); ctx.stroke();
  }
  /** Words over at most two lines of width max; the rest cut with an ellipsis. */
  function wrap(ctx, text, max) {
    const words = String(text).trim().split(/\s+/).filter(Boolean), lines = [];
    let line = '';
    for (const w of words) {
      const next = line ? line + ' ' + w : w;
      if (ctx.measureText(next).width <= max || !line) { line = next; continue; }
      lines.push(line); line = w;
    }
    if (line) lines.push(line);
    const out = lines.slice(0, 2);
    if (lines.length > 2 || (out.length && ctx.measureText(out[out.length - 1]).width > max)) {
      let last = out[out.length - 1] + (lines.length > 2 ? ' ' + lines[2] : '');
      while (last.length > 1 && ctx.measureText(last + '…').width > max) last = last.slice(0, -1);
      out[out.length - 1] = last.replace(/\s+$/, '') + '…';
    }
    return out;
  }
  function caption(ctx, doc, box, text) {
    if (!String(text || '').trim()) return;
    const cap = doc.cap, px = Math.max(6, Math.min(box.w, box.h) * (SIZE[cap.size] || SIZE.m)), pad = px * 0.55, lh = px * 1.18;
    ctx.save();
    ctx.font = font(cap, px);
    const lines = wrap(ctx, text, box.w - 2 * pad), tall = lines.length * lh + 2 * pad;
    if (cap.shade) {
      const top = box.y + box.h - tall * 1.7, g = ctx.createLinearGradient(0, top, 0, box.y + box.h);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)'); g.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
      ctx.fillStyle = g; ctx.fillRect(box.x, top, box.w, box.y + box.h - top);
    } else { ctx.shadowColor = 'rgba(0, 0, 0, 0.5)'; ctx.shadowBlur = px * 0.3; ctx.shadowOffsetY = px * 0.05; }
    ctx.fillStyle = cap.color; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    lines.forEach((l, i) => ctx.fillText(l, box.x + box.w / 2, box.y + box.h - pad - (lines.length - 1 - i) * lh - px * 0.22));
    ctx.restore();
  }
  function cell(ctx, doc, f, c, img, L, o) {
    const free = isFree(doc), preview = !!(o && o.preview);
    if (free && !img && !preview) return;   // an empty freeform frame is left out of the file
    const box = { x: -f.w / 2, y: -f.h / 2, w: f.w, h: f.h }, r = Math.min(L.radius, f.w / 2, f.h / 2);
    ctx.save();
    ctx.translate(f.x + f.w / 2, f.y + f.h / 2);
    if (f.rot) ctx.rotate((f.rot * Math.PI) / 180);
    let inner = box;
    if (free) {   // a print with its border as a white edge, and a soft shadow under it
      const u = Math.min(f.w, f.h);
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'; ctx.shadowBlur = u * 0.06; ctx.shadowOffsetY = u * 0.02;
      rr(ctx, box.x, box.y, box.w, box.h, r);
      ctx.fillStyle = L.border > 0 ? doc.borderColor : doc.bg; ctx.fill();
      ctx.restore();
      const b = Math.min(L.border, f.w / 3, f.h / 3);
      inner = { x: box.x + b, y: box.y + b, w: box.w - 2 * b, h: box.h - 2 * b };
    }
    ctx.save();
    rr(ctx, inner.x, inner.y, inner.w, inner.h, free ? Math.max(0, r - Math.min(L.border, r)) : r);
    ctx.clip();
    if (img) photo(ctx, inner, c, img); else if (preview) placeholder(ctx, inner);
    if (img) caption(ctx, doc, inner, c.caption);
    ctx.restore();
    if (!free && L.border > 0) {   // the photo border, inside the cell's edge
      ctx.save();
      rr(ctx, box.x, box.y, box.w, box.h, r); ctx.clip();
      ctx.lineWidth = Math.min(L.border, f.w / 3, f.h / 3) * 2; ctx.strokeStyle = doc.borderColor; ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  function paint(ctx, doc, W, H, o) {
    const opt = o || {}, L = lay().lengths(doc, W, H), list = frames(doc, W, H, opt.sizeOf);
    background(ctx, doc, W, H);
    list.forEach((f, i) => { const c = doc.cells[i]; cell(ctx, doc, f, c, c && c.photo && opt.image ? opt.image(c.photo) : null, L, opt); });
    return list;
  }
  return { FONTS, SIZE, font, frames, background, cell, paint, wrap, rr, isFree };
});
