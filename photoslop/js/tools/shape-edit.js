/* PhotoSlop: the Shape tool's options bar, and editing a shape layer from it (records: tools/shape-layer.js).
 * The bar has the kind, Fill (on/off and its own colour), Stroke (on/off, its own colour, width and position), the
 * corner radius and the number of sides. While the Shape tool is on and a shape layer is active, a change in the bar
 * edits that layer: one history step per change. A slider drag settles into one step (400 ms after the last move); a
 * colour is previewed while its picker is open and is one step on OK (none on Cancel). Selecting a shape layer loads
 * its values into the bar. */
'use strict';

/** The options a shape layer takes from the bar (keys of T.shape and of the record). */
const SHAPE_EDIT_KEYS = ['kind', 'fill', 'fillColor', 'stroke', 'strokeColor', 'strokeW', 'strokePos', 'radius', 'sides'];
const shapeOpts = () => { const o = {}; for (const k of SHAPE_EDIT_KEYS) o[k] = T.shape[k]; return o; };
let lastShapeOpts = shapeOpts();
let shapeEdit = null;   // the change not yet in history: { id, timer, keys, orig: { shape, canvas } }
let shapeSeen = null;   // the record last loaded into (or written from) the bar

function flushShapeEdit() {
  if (!shapeEdit) return;
  const e = shapeEdit; clearTimeout(e.timer); shapeEdit = null;
  commit(tr(e.keys.size === 1 && e.keys.has('radius') ? 'photoslop.tool.step_corner_radius' : 'photoslop.tool.step_edit_shape'));
}
/** Puts the layer back as it was before the open change, with no history step (a cancelled colour picker). */
function cancelShapeEdit() {
  if (!shapeEdit) return;
  const e = shapeEdit; clearTimeout(e.timer); shapeEdit = null;
  if (layerIndex(e.id) >= 0) { patchLayer(e.id, e.orig); shapeSeen = e.orig.shape; emit('doc'); }
}
/** A range input of the bar has the focus: a slider is being dragged or stepped. */
const shapeSliding = () => { const a = document.activeElement; return !!(a && a.type === 'range' && a.closest && a.closest('#options')); };
/** Applies the options that changed since the last call to the active shape layer. mode 'hold' keeps the change open. */
function syncShapeOptions(mode) {
  const now = shapeOpts(), changed = SHAPE_EDIT_KEYS.filter((k) => now[k] !== lastShapeOpts[k]);
  lastShapeOpts = now;
  if (!changed.length) return;   // only the bar's own values changing count
  const L = activeLayer();
  if (!L || !L.shape || L.locked || !L.visible || UI.editMask) return;
  let sh = normShape(L.shape);
  if (changed.includes('kind') && SHAPE_KINDS.includes(now.kind)) sh = shapeAsKind(sh, now.kind);
  const patch = {};
  for (const k of changed) if (k !== 'kind') patch[k] = k === 'fillColor' ? shapeFillColor(now) : k === 'strokeColor' ? shapeStrokeColor(now) : now[k];
  if ('radius' in patch) patch.radius = Math.max(0, +patch.radius || 0);
  if (sh.kind === 'line') patch.stroke = true;   // a line is its stroke
  sh = Object.assign({}, sh, patch);
  if (shapeEdit && shapeEdit.id !== L.id) flushShapeEdit();
  if (!shapeEdit) shapeEdit = { id: L.id, keys: new Set(), orig: { shape: L.shape, canvas: L.canvas } };
  clearTimeout(shapeEdit.timer);
  changed.forEach((k) => shapeEdit.keys.add(k));
  patchLayer(L.id, { shape: sh, canvas: renderShapeLayer(sh) });
  shapeSeen = sh;
  if (mode !== 'hold') { if (shapeSliding()) shapeEdit.timer = setTimeout(flushShapeEdit, 400); else flushShapeEdit(); }
  emit('doc');
}
/** With the Shape tool on, an active shape layer's values go into the bar (selecting it, undo, a new tab). */
function loadShapeLayerOptions() {
  if (UI.tool !== 'shape' || TRANSFORM.active) return;
  const L = activeLayer();
  if (!L || !L.shape || L.shape === shapeSeen) return;
  if (shapeEdit && shapeEdit.id !== L.id) flushShapeEdit();
  shapeSeen = L.shape;
  const sh = normShape(L.shape);
  const followFg = T.shape.fillColor == null && sh.fillColor === C.fg;   // a fill that is the foreground keeps following it
  for (const k of SHAPE_EDIT_KEYS) if (sh[k] != null) T.shape[k] = sh[k];
  if (followFg) T.shape.fillColor = null;
  lastShapeOpts = shapeOpts();
  buildOptions();
}
listeners.add((w) => { if (w === 'options') syncShapeOptions(); else if (w === 'doc' || w === 'tool') loadShapeLayerOptions(); });

/** Turns the outline (stroke) of a shape layer on, as one history step, and shows the Shape tool's options for it. */
function outlineShapeLayer(L) {
  flushShapeEdit();
  selectTool('shape');
  T.shape.stroke = true; saveToolOptions();
  emit('options');   // edits the layer when its stroke was off
  buildOptions();
}

/* ---------- the options bar ---------- */
/** A colour swatch of the bar (key: fillColor or strokeColor). It opens the picker; the layer follows the colour live. */
function shapeSwatch(key, labelKey) {
  const cur = () => (key === 'fillColor' ? shapeFillColor(T.shape) : shapeStrokeColor(T.shape));
  const b = h('button', { type: 'button', class: 'opt-swatch', title: O(labelKey), 'aria-label': O(labelKey) });
  b.style.background = cur();
  b.addEventListener('click', async () => {
    flushShapeEdit();
    const was = T.shape[key];
    const set = (v) => { T.shape[key] = v; b.style.background = v; saveToolOptions(); };
    const c = await pickColorDialog(O(labelKey), cur(), (v) => { set(v); syncShapeOptions('hold'); });
    if (c) { set(c); syncShapeOptions('hold'); flushShapeEdit(); return; }
    T.shape[key] = was; saveToolOptions(); lastShapeOpts = shapeOpts(); b.style.background = cur();
    cancelShapeEdit();
  });
  return b;
}
/** The kind (names: photoslop.chrome.<kind>). Picking Rounded Rectangle with no radius sets 32. */
function shapeKindSelect() {
  const s = h('select', { 'aria-label': O('shape_kind') }, SHAPE_KINDS.map((k) => h('option', { value: k, selected: T.shape.kind === k }, O(k))));
  s.addEventListener('change', () => {
    T.shape.kind = s.value;
    if (T.shape.kind === 'rounded' && !T.shape.radius) T.shape.radius = 32;
    saveToolOptions(); emit('options'); buildOptions();
  });
  return h('label', { class: 'opt' }, s);
}
/** The Shape tool's part of the options bar (ui/chrome.js buildOptions). */
function buildShapeOptions(add) {
  const o = T.shape, line = o.kind === 'line';
  add(shapeKindSelect());
  if (!line) add(optCheck(O('fill'), o, 'fill'), shapeSwatch('fillColor', 'fill_color'), optCheck(O('stroke'), o, 'stroke'));
  add(shapeSwatch('strokeColor', 'stroke_color'), optRange(O('stroke_width'), o, 'strokeW', 1, 200));
  if (!line) add(optSelect(O('stroke_pos'), o, 'strokePos', [['inside', O('pos_inside')], ['center', O('pos_center')], ['outside', O('pos_outside')]]));
  if (SHAPE_RADIUS_KINDS.includes(o.kind)) add(optRange(O('radius'), o, 'radius', 0, 500));
  if (SHAPE_SIDES_KINDS.includes(o.kind)) add(optRange(O('sides'), o, 'sides', 3, 40));
}
