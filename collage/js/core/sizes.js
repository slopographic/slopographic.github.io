/* Slop Collage: the page sizes. Pure (no DOM); a page gets window.SlopCollage.sizes, Node tests load it.
 * Social sizes are in pixels; print sizes in millimetres, made at 300 dots per inch (portrait, or turned with land).
 *   PRESETS                    [{ id, group: 'social' | 'print' | 'custom', w, h } or { id, group, mm: [w, h] }]
 *   DPI                        300
 *   MAX_PIXELS                 the largest page a browser draws everywhere (Safari on a phone: 16.7 million pixels)
 *   pixels(size) → { w, h, scaled }   the picture's size; scaled: a custom size made smaller to fit MAX_PIXELS
 *   points(size) → { w, h }    the PDF page in points (1/72 inch): print sizes their paper, pixel sizes at 96 per inch
 *   aspect(size) → w / h       normal(size) → a size with a known preset, whole pixels and turned only where it can be */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopCollage = root.SlopCollage || {}).sizes = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const DPI = 300, MAX_PIXELS = 16000000, MIN = 200, MAX = 8000;
  const PRESETS = Object.freeze([
    { id: 'square', group: 'social', w: 1080, h: 1080 },
    { id: 'portrait', group: 'social', w: 1080, h: 1350 },
    { id: 'story', group: 'social', w: 1080, h: 1920 },
    { id: 'wide', group: 'social', w: 1920, h: 1080 },
    { id: 'banner', group: 'social', w: 1500, h: 500 },
    { id: 'a4', group: 'print', mm: [210, 297] },
    { id: 'letter', group: 'print', mm: [215.9, 279.4] },
    { id: 'p10x15', group: 'print', mm: [101.6, 152.4] },   // 10 × 15 cm, the 4 × 6 inch photo print
    { id: 'p13x18', group: 'print', mm: [127, 177.8] },     // 13 × 18 cm, 5 × 7 inches
    { id: 'custom', group: 'custom' },
  ].map(Object.freeze));
  const find = (id) => PRESETS.find((p) => p.id === id) || PRESETS[0];
  const whole = (v, d) => Math.round(Math.max(MIN, Math.min(MAX, Number(v) || d)));
  /** A size as the document keeps it: { id, land, w, h } (w and h only for custom). */
  function normal(size) {
    const s = size || {}, p = find(s.id);
    if (p.group === 'custom') return { id: 'custom', land: false, w: whole(s.w, 1600), h: whole(s.h, 1200) };
    return { id: p.id, land: p.group === 'print' && !!s.land };
  }
  function pixels(size) {
    const s = normal(size), p = find(s.id);
    let w, h, scaled = false;
    if (p.group === 'print') { w = Math.round((p.mm[0] / 25.4) * DPI); h = Math.round((p.mm[1] / 25.4) * DPI); }
    else if (p.group === 'social') { w = p.w; h = p.h; }
    else { w = s.w; h = s.h; }
    if (s.land) [w, h] = [h, w];
    if (w * h > MAX_PIXELS) { const k = Math.sqrt(MAX_PIXELS / (w * h)); w = Math.floor(w * k); h = Math.floor(h * k); scaled = true; }
    return { w, h, scaled };
  }
  function points(size) {
    const s = normal(size), p = find(s.id);
    if (p.group === 'print') { const a = (p.mm[0] * 72) / 25.4, b = (p.mm[1] * 72) / 25.4; return s.land ? { w: b, h: a } : { w: a, h: b }; }
    const px = pixels(s);
    return { w: (px.w * 72) / 96, h: (px.h * 72) / 96 };
  }
  const aspect = (size) => { const p = pixels(size); return p.w / p.h; };
  const isPrint = (size) => find(normal(size).id).group === 'print';
  return { PRESETS, DPI, MAX_PIXELS, MIN, MAX, find, normal, pixels, points, aspect, isPrint };
});
