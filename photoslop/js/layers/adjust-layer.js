/* PhotoSlop: adjustment layers. L.adj = { id, params }: an Image ▸ Adjustments filter (FILTER_BY_ID[id].fn, canvas in,
 * canvas out) and its settings, kept as a record (a LAYER_META key, so autosave and the PSD meta block keep it). The layer
 * has no pixels of its own (a 1 × 1 canvas) and starts with a Reveal All mask. compositeInto runs the filter on the
 * composite of the layers below and mixes the result in where the mask, the clip base, the opacity and the fill let it,
 * with the layer's blend mode; Merge Down applies it to the layer below, Flatten and every export apply it. Painting on it
 * paints its mask; a filter or a transform has no pixels to change. */
'use strict';

const isAdjLayer = (L) => !!(L && L.adj && FILTER_BY_ID[L.adj.id]);
/** The last result per adjustment layer record, kept while the records below it and the document size stay the same
 *  (records are immutable, so the same records mean the same pixels). A live edit below is never cached. */
const adjCache = new WeakMap();
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** The composite so far (canvas `below`, document size) with L's adjustment mixed in, as a new canvas. */
function renderAdj(L, below) {
  const w = below.width, hh = below.height;
  let adj = FILTER_BY_ID[L.adj.id].fn(copyCanvas(below), JSON.parse(JSON.stringify(L.adj.params || {})), { fg: C.fg, bg: C.bg });
  if (L.blend && L.blend !== 'normal') {   // the adjusted pixels blended onto the ones below, inside their alpha
    const m = copyCanvas(below), mg = cx(m);
    mg.globalCompositeOperation = BLEND_OP[L.blend] || 'source-over'; mg.drawImage(adj, 0, 0);
    mg.globalCompositeOperation = 'destination-in'; mg.drawImage(below, 0, 0);
    adj = m;
  }
  // How much of the adjustment shows, 0 to 1 per pixel: the opacity and fill, then the mask and the clip base.
  const t = mkCanvas(w, hh), tg = cx(t);
  tg.globalAlpha = layerAlpha(L); tg.fillRect(0, 0, w, hh); tg.globalAlpha = 1;
  tg.globalCompositeOperation = 'destination-in';
  if (L.mask && L.mask.enabled !== false) tg.drawImage(alignedMask(L.mask, w, hh, 0, 0, true), 0, 0);
  const base = clipBase(L);
  if (base) { const b = layerSurface(base); tg.drawImage(b.canvas, 0, 0, b.w, b.h, b.x, b.y, b.w, b.h); }
  return mixBySel(below, adj, t);   // below·(1 − t) + adjusted·t: the alpha below stays as it was
}
/** compositeInto's step for the adjustment layer at index i: replaces what g holds (document size) with the result. */
function drawAdjLayer(g, L, i) {
  if (!isAdjLayer(L)) return;
  const under = D.layers.slice(0, i), fresh = !liveOn(L) && !under.some(liveOn);
  const e = adjCache.get(L);
  let out = fresh && e && e.w === D.w && e.h === D.h && sameList(e.under, under) ? e.out : null;
  if (!out) { out = renderAdj(L, g.canvas); if (fresh) adjCache.set(L, { w: D.w, h: D.h, under, out }); }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'copy'; g.drawImage(out, 0, 0); g.restore();
}
/** mergeLayers' step: the adjustment applied to the merged pixels so far (canvas of g, document size). */
function applyAdjTo(g, L) {
  if (!isAdjLayer(L)) return;
  const out = renderAdj(L, g.canvas);
  g.save(); g.globalAlpha = 1; g.globalCompositeOperation = 'copy'; g.drawImage(out, 0, 0); g.restore();
}
/** The Layers panel thumbnail of an adjustment layer: a circle half dark, half light, as in Photoshop. */
function adjThumb(w, hh) {
  const t = mkCanvas(w, hh), g = cx(t), r = Math.min(w, hh) * 0.32, x = w / 2, y = hh / 2;
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, hh);
  g.fillStyle = '#222'; g.beginPath(); g.arc(x, y, r, Math.PI / 2, Math.PI * 1.5); g.fill();
  g.strokeStyle = '#222'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  return t;
}

/* ---------- the dialogs ----------
 * Layer ▸ New Adjustment Layer and editing one (double-click its thumbnail or its row). The filter's own controls
 * (paramControl, ui/filter-dialog.js) change the layer live, docked like a filter dialog. A new layer is one undo step with
 * the settings chosen on OK (Cancel takes it away again); an edit is one step on OK, none on Cancel. */

/** The settings a filter starts with (@fg and @bg are the palette's colours). */
function adjDefaults(f) {
  const p = {};
  for (const q of f.params || []) if (q.k) p[q.k] = q.v === '@fg' ? C.fg : q.v === '@bg' ? C.bg : JSON.parse(JSON.stringify(q.v === undefined ? null : q.v));
  return p;
}
const adjName = (f) => f.name.replace('…', '');
/** True when the filter has settings to show (Invert or Desaturate have none). */
const adjHasSettings = (f) => (f.params || []).some((p) => p.k && p.type !== 'histogram');
/** The composite of the layers under index i, for the histograms of Levels, Threshold and Curves. */
function compositeBelow(i) {
  const c = mkCanvas(D.w, D.h), keep = live; live = null;
  compositeInto(cx(c), { only: D.layers.slice(0, i) }); live = keep;
  return c;
}

/** A new adjustment layer above the active one, with a Reveal All mask that painting then edits. */
function newAdjLayer(id) {
  const f = FILTER_BY_ID[id]; if (!f || !D.layers.length) return null;
  if (TE.el) endTypeEdit();
  if (TRANSFORM.active) commitTransform();
  const label = tr('photoslop.adj.step_new', { name: adjName(f) });
  const L = addLayer({ name: nextName(adjName(f)), canvas: mkCanvas(1, 1), adj: { id, params: adjDefaults(f) }, mask: SlopMask.make(D.w, D.h, 'reveal') }, label);
  UI.editMask = true; emit('doc'); emit('tool');
  if (adjHasSettings(f)) adjDialog(L.id, label, true);
  return L;
}
/** Double-click on an adjustment layer: its settings again. */
function editAdjLayer(L) {
  if (!isAdjLayer(L)) return;
  if (L.locked) { toast(tr('photoslop.core.layer_locked')); return; }
  if (!adjHasSettings(FILTER_BY_ID[L.adj.id])) { toast(tr('photoslop.adj.no_settings', { name: adjName(FILTER_BY_ID[L.adj.id]) })); return; }
  adjDialog(L.id, tr('photoslop.adj.step_edit', { name: adjName(FILTER_BY_ID[L.adj.id]) }), false);
}
/** The settings dialog of adjustment layer `id`. isNew: the layer's own step is the last one, and OK rewrites it. */
function adjDialog(id, label, isNew) {
  const L0 = D.layers.find((l) => l.id === id), f = FILTER_BY_ID[L0.adj.id], orig = L0.adj;
  const params = JSON.parse(JSON.stringify(orig.params || {}));
  const base = compositeBelow(layerIndex(id)), doc = CUR, step = Hist.idx;
  const record = () => ({ id: orig.id, params: JSON.parse(JSON.stringify(params)) });
  let raf = 0;
  const show = () => { raf = 0; if (CUR === doc && layerIndex(id) >= 0) { patchLayer(id, { adj: record() }); emit('doc'); } };
  const changed = () => { if (!raf) raf = requestAnimationFrame(show); };
  const body = h('div', { class: 'fparams' });
  for (const p of f.params || []) body.append(paramControl(p, params, base, changed));
  // Docked and modeless, as a filter: an undo, a redo or a tab switch closes it as Cancel would.
  const onModel = (w) => { if (CUR !== doc || w === 'history') dlg.close(false); };
  const dlg = dialog({ title: adjName(f), body, cls: 'dlg-filter' + ((f.params || []).some((p) => p.type === 'curve') ? ' dlg-curve' : ''),
    buttons: [{ label: tr('menu.cancel') }, { label: tr('menu.ok'), primary: true }],
    onClose: (ok) => {
      listeners.delete(onModel); if (raf) cancelAnimationFrame(raf);
      if (CUR !== doc || layerIndex(id) < 0) return;
      const same = Hist.idx === step;   // nothing else was committed meanwhile
      if (isNew && ok && same) { patchLayer(id, { adj: record() }); Hist.states[Hist.idx] = snapshot(label); emit('doc'); return; }
      if (isNew && same) { undo(); Hist.states.length = Hist.idx + 1; emit('history'); return; }   // Cancel: no new layer
      patchLayer(id, { adj: orig });
      if (ok && JSON.stringify(params) !== JSON.stringify(orig.params)) setLayerProps(id, { adj: record() }, label);
      else emit('doc');
    } });
  listeners.add(onModel);
}
