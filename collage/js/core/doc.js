/* Slop Collage: the collage itself, as plain data (JSON, so an undo step is a copy of it). Pure (no DOM); a page gets
 * window.SlopCollage.doc, Node tests load it. Every function returns a new document and leaves the one given alone.
 *   { tpl, size: { id, land, w?, h? }, gap, margin, radius, border, borderColor, bg,
 *     cap: { size: 's'|'m'|'l', color, shade, font }, cells: [content], spots: [{ x, y, s, rot }] (freeform),
 *     extra: [photo id] }   lengths in thousandths of the page's shorter side (core/layout.js)
 *   content = { photo: id | null, zoom, cx, cy, turn, caption }: what a cell shows; a swap moves the whole content
 *   (the photo with its zoom, its turn and its caption), so the photo looks the same in its new cell.
 *   extra: photos added that are in no cell (the tray shows them; a layout with more cells takes them first).
 *   create(over, T, S) / normal(doc, T, S)   a document, every field checked (T = core/templates.js, S = core/sizes.js)
 *   setTemplate(doc, id, T, aspect)   another layout: the photos fill its cells in order, the rest go to extra
 *   add(doc, ids, at, T, aspect)      new photos: into cell at (its photo to extra), then the empty cells, then extra;
 *                                     a collage with no photos yet first takes the layout for that many (2 to 9)
 *   place(doc, i, id)  swap(doc, i, j)  remove(doc, i)  forget(doc, id)  set(doc, i, patch)  spot(doc, i, patch)
 *   front(doc, i)      shuffle(doc, random)   look(doc, patch)   photos(doc) → ids in cells   filled(doc) → count */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopCollage = root.SlopCollage || {}).doc = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const HEX = /^#[0-9a-f]{6}$/i;
  const num = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
  const colour = (v, d) => (HEX.test(String(v || '')) ? String(v).toLowerCase() : d);
  const FONTS = ['sans', 'serif', 'hand', 'script'];
  const DEFAULTS = { tpl: 'g4-grid', size: { id: 'square', land: false }, gap: 14, margin: 14, radius: 0, border: 0, borderColor: '#ffffff', bg: '#ffffff',
    cap: { size: 'm', color: '#ffffff', shade: true, font: 'sans' } };
  const content = (photo) => ({ photo: photo || null, zoom: 1, cx: 0.5, cy: 0.5, turn: 0, caption: '' });
  const clone = (d) => JSON.parse(JSON.stringify(d));

  function cell(c) {
    const o = c || {};
    return { photo: o.photo == null || o.photo === '' ? null : String(o.photo), zoom: num(o.zoom, 1, 5, 1), cx: num(o.cx, 0, 1, 0.5), cy: num(o.cy, 0, 1, 0.5),
      turn: ((Math.round(Number(o.turn) || 0) % 4) + 4) % 4, caption: String(o.caption == null ? '' : o.caption).slice(0, 140) };
  }
  const spotOf = (p, d) => ({ x: num(p && p.x, -0.2, 1.2, d.x), y: num(p && p.y, -0.2, 1.2, d.y), s: num(p && p.s, 0.08, 1.6, d.s), rot: num(p && p.rot, -180, 180, d.rot) });
  /** Every field checked: numbers in range, colours as #rrggbb, as many cells (and freeform spots) as the layout has. */
  function normal(doc, T, S, aspect) {
    const d = Object.assign({}, DEFAULTS, doc || {}), t = T.byId(d.tpl) || T.byId(DEFAULTS.tpl), c = Object.assign({}, DEFAULTS.cap, d.cap || {});
    const cells = (Array.isArray(d.cells) ? d.cells : []).slice(0, t.n).map(cell);
    while (cells.length < t.n) cells.push(content());
    const out = { tpl: t.id, size: S.normal(d.size), gap: num(d.gap, 0, 120, 14), margin: num(d.margin, 0, 200, 14), radius: num(d.radius, 0, 250, 0),
      border: num(d.border, 0, 80, 0), borderColor: colour(d.borderColor, '#ffffff'), bg: colour(d.bg, '#ffffff'),
      cap: { size: ['s', 'm', 'l'].includes(c.size) ? c.size : 'm', color: colour(c.color, '#ffffff'), shade: c.shade !== false, font: FONTS.includes(c.font) ? c.font : 'sans' },
      cells, spots: [], extra: [] };
    if (t.kind === 'free') {
      const base = T.spots(t.n, aspect || S.aspect(out.size)), given = Array.isArray(d.spots) ? d.spots : [];
      out.spots = base.map((b, i) => spotOf(given[i], b));
    }
    // a photo shows once: a repeat in a later cell is emptied, and extra holds only photos in no cell, each once
    const seen = new Set();
    cells.forEach((x) => { if (x.photo) { if (seen.has(x.photo)) x.photo = null; else seen.add(x.photo); } });
    for (const id of (Array.isArray(d.extra) ? d.extra : []).map(String)) if (!seen.has(id)) { seen.add(id); out.extra.push(id); }
    return out;
  }
  const create = (over, T, S, aspect) => normal(Object.assign({}, clone(DEFAULTS), over || {}), T, S, aspect);
  const photos = (doc) => doc.cells.map((c) => c.photo).filter(Boolean);
  const filled = (doc) => photos(doc).length;

  function setTemplate(doc, id, T, aspect) {
    const t = T.byId(id);
    if (!t) return clone(doc);
    const old = T.byId(doc.tpl), d = clone(doc), queue = d.cells.filter((c) => c.photo).concat(d.extra.map((p) => content(p)));
    d.cells = [];
    for (let i = 0; i < t.n; i++) d.cells.push(queue.length ? queue.shift() : content());
    d.extra = queue.map((c) => c.photo);
    // a freeform layout keeps where its photos were when it only gains or loses cells; a new one starts from the scatter
    const keep = old && old.kind === 'free' && t.kind === 'free' ? d.spots : [];
    d.tpl = t.id; d.spots = t.kind === 'free' ? T.spots(t.n, aspect || 1).map((s, i) => (i < keep.length ? keep[i] : s)) : [];
    return d;
  }
  function add(doc, ids, at, T, aspect) {
    let d = clone(doc);
    const list = (ids || []).map(String).filter((id) => !photos(d).includes(id) && !d.extra.includes(id));
    if (!list.length) return d;
    if (!filled(d) && !d.extra.length && (at == null || at < 0)) {
      const now = T.byId(d.tpl), want = Math.max(2, Math.min(9, list.length));
      if (now && now.n !== want) d = setTemplate(d, T.first(want, now.kind).id, T, aspect);
    }
    const rest = list.slice();
    if (at != null && at >= 0 && at < d.cells.length) {
      const was = d.cells[at].photo;
      d.cells[at] = content(rest.shift());
      if (was) d.extra.push(was);
    }
    d.cells.forEach((c, i) => { if (!c.photo && rest.length) d.cells[i] = content(rest.shift()); });
    d.extra.push(...rest);
    return d;
  }
  /** Photo id into cell i: from another cell (the two swap), or from extra (the cell's photo goes to extra). */
  function place(doc, i, id) {
    const d = clone(doc), j = d.cells.findIndex((c) => c.photo === id);
    if (!d.cells[i] || j === i) return d;
    if (j >= 0) return swap(d, i, j);
    const was = d.cells[i].photo;
    d.extra = d.extra.filter((p) => p !== id);
    d.cells[i] = content(id);
    if (was) d.extra.unshift(was);
    return d;
  }
  function swap(doc, i, j) {
    const d = clone(doc);
    if (!d.cells[i] || !d.cells[j] || i === j) return d;
    [d.cells[i], d.cells[j]] = [d.cells[j], d.cells[i]];
    return d;
  }
  function remove(doc, i) {
    const d = clone(doc), c = d.cells[i];
    if (!c || !c.photo) return d;
    d.extra.unshift(c.photo);
    d.cells[i] = content();
    return d;
  }
  function forget(doc, id) {
    const d = clone(doc);
    d.cells = d.cells.map((c) => (c.photo === id ? content() : c));
    d.extra = d.extra.filter((p) => p !== id);
    return d;
  }
  function set(doc, i, patch) {
    const d = clone(doc);
    if (d.cells[i]) d.cells[i] = cell(Object.assign({}, d.cells[i], patch));
    return d;
  }
  function spot(doc, i, patch) {
    const d = clone(doc);
    if (d.spots[i]) d.spots[i] = spotOf(Object.assign({}, d.spots[i], patch), d.spots[i]);
    return d;
  }
  /** Freeform: cell i drawn last (over the others). */
  function front(doc, i) {
    const d = clone(doc);
    if (!d.spots.length || i < 0 || i >= d.cells.length - 1) return d;
    d.cells.push(d.cells.splice(i, 1)[0]); d.spots.push(d.spots.splice(i, 1)[0]);
    return d;
  }
  /** The photos (with their zoom and captions) mixed among the cells that have one. random() → 0..1. */
  function shuffle(doc, random) {
    const d = clone(doc), r = random || Math.random, at = d.cells.map((c, i) => (c.photo ? i : -1)).filter((i) => i >= 0);
    const list = at.map((i) => d.cells[i]);
    for (let k = list.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [list[k], list[j]] = [list[j], list[k]]; }
    at.forEach((i, k) => { d.cells[i] = list[k]; });
    return d;
  }
  /** The look: spacing, borders, colours, size and caption style (cells and layout untouched). */
  function look(doc, patch, T, S, aspect) {
    const p = Object.assign({}, patch || {});
    if (p.cap) p.cap = Object.assign({}, doc.cap, p.cap);
    return normal(Object.assign(clone(doc), p), T, S, aspect);
  }
  return { DEFAULTS, FONTS, create, normal, content, setTemplate, add, place, swap, remove, forget, set, spot, front, shuffle, look, photos, filled, clone };
});
