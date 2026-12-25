/* PhotoSlop: solid colour fill layers. L.fill = { type: 'solid', color } (a LAYER_META key, so autosave and PSDs keep
 * it). The canvas is the colour over the whole document, drawn from the record: again after Canvas Size, Image Size,
 * crop and rotate (refitFillLayers, called by those before their step), and when the colour changes (double-click
 * the thumbnail in the Layers panel). Painting, filters and transforms rasterize it, as for type and shape layers. */
'use strict';

function renderFillLayer(fill) { const c = mkCanvas(D.w, D.h), g = cx(c); g.fillStyle = fill.color; g.fillRect(0, 0, D.w, D.h); return c; }
/** Every solid colour layer drawn again at the document's size (in D.layers, before the step is committed). */
function refitFillLayers() {
  D.layers = D.layers.map((L) => (L.fill && L.fill.type === 'solid' ? Object.assign({}, L, { canvas: renderFillLayer(L.fill), x: 0, y: 0 }) : L));
}
/** A new solid colour layer above the active one. Without a colour it asks with the picker (from the foreground). One step. */
async function newSolidLayer(color) {
  if (!color) color = await pickColorDialog(tr('photoslop.panel.solid_title'), C.fg);
  if (!color) return null;
  const fill = { type: 'solid', color };
  return addLayer({ name: nextName('photoslop.layer.color_fill'), canvas: renderFillLayer(fill), fill }, tr('photoslop.menu.undo_fill_layer'));
}
/** Sets a solid colour layer's colour. label: one history step; none: a preview only. */
function setFillColor(id, color, label) {
  const L = D.layers.find((l) => l.id === id);
  if (!L || !L.fill) return null;
  const fill = Object.assign({}, L.fill, { color });
  return setLayerProps(id, { fill, canvas: renderFillLayer(fill), x: 0, y: 0 }, label);
}
/** Changes a solid colour layer's colour with the picker: live on the document, one step on OK, none on Cancel. */
async function recolorFillLayer(L) {
  if (!L || !L.fill) return;
  if (L.locked) { toast(tr('photoslop.core.layer_locked')); return; }
  const id = L.id, orig = { fill: L.fill, canvas: L.canvas, x: L.x, y: L.y };
  const c = await pickColorDialog(tr('photoslop.panel.solid_title'), orig.fill.color, (v) => setFillColor(id, v));
  if (layerIndex(id) < 0) return;
  patchLayer(id, orig);
  if (c && c !== orig.fill.color) setFillColor(id, c, tr('photoslop.panel.step_fill_color'));
  else emit('doc');
}
/** Double-click on a layer's thumbnail: type edits its text, a solid colour layer its colour, a shape layer opens its
 *  first colour (fill, or a line's stroke) in the Shape tool; any other layer opens Layer Style. */
function editLayerThumb(L) {
  if (L.text) editTypeLayer(L);
  else if (L.fill) recolorFillLayer(L);
  else if (L.adj) editAdjLayer(L);   // layers/adjust-layer.js
  else if (L.shape) { activateLayer(L); selectTool('shape'); const sw = $('#options .opt-swatch'); if (sw) sw.click(); }
  else openLayerStyle(L.id);
}
