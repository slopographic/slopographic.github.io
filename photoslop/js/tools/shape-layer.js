/* PhotoSlop shape layers. Every kind the Shape tool draws (rectangle, rounded rectangle, ellipse, polygon, star, heart,
 * line) keeps a record, and the layer's canvas is drawn from it:
 *   L.shape = { v: 2, kind, r: { x, y, w, h }, radius, sides, a, b, fill, fillColor, stroke, strokeColor, strokeW, strokePos }
 * r is the box in layer coordinates (the layer sits at x = y = 0 when drawn); a and b are a line's two ends.
 * strokePos is 'center', 'inside' or 'outside'. A record from before v2 ({ fill, stroke, strokeW, fg, bg }) is read as it
 * was drawn then: fill = fg, and the stroke (bg when filled, fg when not) shows when stroke is on or fill is off.
 * Moving keeps the record; pixel edits, transforms, crops and resizes rasterize or drop it, as for type layers.
 * Editing a record from the options bar: tools/shape-edit.js. */
'use strict';

const SHAPE_RADIUS_KINDS = ['rect', 'rounded'];
const SHAPE_SIDES_KINDS = ['polygon', 'star'];
const SHAPE_KINDS = ['rect', 'rounded', 'ellipse', 'polygon', 'star', 'heart', 'line'];

/** A record in the v2 form (an older one mapped to the colours it was drawn with). The record itself is not changed. */
function normShape(sh) {
  if (!sh) return sh;
  const out = Object.assign({ radius: 0, sides: 5, strokeW: 6, strokePos: 'center' }, sh);
  if (sh.v !== 2) {
    out.v = 2;
    out.fillColor = sh.fg || '#000000';
    out.stroke = !!(sh.stroke || !sh.fill);
    out.strokeColor = (sh.fill ? sh.bg : sh.fg) || '#000000';
    delete out.fg; delete out.bg;
  }
  if (out.kind === 'line') {
    if (!out.a) out.a = { x: out.r.x, y: out.r.y };
    if (!out.b) out.b = { x: out.r.x + out.r.w, y: out.r.y + out.r.h };
  }
  return out;
}
/** The shape's outline as a Path2D (shapePath in stroke.js draws onto anything with the canvas path methods). */
function shapePath2D(sh) {
  const p = new Path2D();
  if (sh.kind === 'line') { p.moveTo(sh.a.x, sh.a.y); p.lineTo(sh.b.x, sh.b.y); return p; }
  const pen = { beginPath() {} };
  for (const k of ['moveTo', 'lineTo', 'arcTo', 'ellipse', 'bezierCurveTo', 'closePath']) pen[k] = (...a) => p[k](...a);
  shapePath(pen, sh.kind, sh.r, sh);
  return p;
}
/** Draws a shape record onto a context in layer space: its fill, then its stroke (centred, inside or outside the edge). */
function drawShape(g, sh0) {
  const sh = normShape(sh0), p = shapePath2D(sh), w = Math.max(0, +sh.strokeW || 0);
  g.save();
  g.lineJoin = 'round';
  if (sh.kind === 'line') {
    if (w > 0) { g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = sh.strokeColor; g.stroke(p); }
    g.restore();
    return;
  }
  if (sh.fill) { g.fillStyle = sh.fillColor; g.fill(p); }
  if (sh.stroke && w > 0) {
    g.strokeStyle = sh.strokeColor;
    if (sh.strokePos === 'inside') { g.clip(p); g.lineWidth = w * 2; }
    else if (sh.strokePos === 'outside') { const q = new Path2D(); q.rect(-1e5, -1e5, 2e5, 2e5); q.addPath(p); g.clip(q, 'evenodd'); g.lineWidth = w * 2; }
    else g.lineWidth = w;
    g.stroke(p);
  }
  g.restore();
}
/** A full-document canvas drawn from a shape record. */
function renderShapeLayer(sh) { const c = mkCanvas(D.w, D.h); drawShape(cx(c), sh); return c; }
/** The tool's options as the colours of a new shape: no fill colour chosen yet means the foreground. */
const shapeFillColor = (o) => o.fillColor || C.fg;
const shapeStrokeColor = (o) => o.strokeColor || '#000000';
/** The record for a shape the Shape tool just drew. r: its box; ends: { a, b } for a line. */
function shapeRecord(o, r, ends) {
  const rec = { v: 2, kind: o.kind, r, radius: Math.max(0, +o.radius || 0), sides: Math.max(3, +o.sides || 5),
    fill: !!o.fill, fillColor: shapeFillColor(o), stroke: o.kind === 'line' ? true : !!o.stroke, strokeColor: shapeStrokeColor(o),
    strokeW: Math.max(1, +o.strokeW || 1), strokePos: o.strokePos || 'center' };
  if (ends) { rec.a = ends.a; rec.b = ends.b; }
  return rec;
}
/** A line's far end: Shift snaps it to 45°. */
function lineEnd(a, b, snap) {
  if (!snap) return { x: b.x, y: b.y };
  const t = Math.atan2(b.y - a.y, b.x - a.x), sn = Math.round(t / (Math.PI / 4)) * (Math.PI / 4), d = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: a.x + Math.cos(sn) * d, y: a.y + Math.sin(sn) * d };
}
/** The record for a drag of the Shape tool from a to b (e: the pointer event, for Shift and Alt). */
function shapeFromDrag(a, b0, e) {
  if (T.shape.kind === 'line') {
    const b = lineEnd(a, b0, e.shiftKey);
    return shapeRecord(T.shape, { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }, { a: { x: a.x, y: a.y }, b });
  }
  return shapeRecord(T.shape, rectFrom(a, b0, e.shiftKey, e.altKey));
}
/** The record as another kind (the options bar's kind on a shape layer): a line becomes its box, a box its diagonal. */
function shapeAsKind(sh, kind) {
  const out = Object.assign({}, normShape(sh), { kind });
  if (kind === 'line' && sh.kind !== 'line') { out.a = { x: out.r.x, y: out.r.y }; out.b = { x: out.r.x + out.r.w, y: out.r.y + out.r.h }; out.stroke = true; }
  if (kind !== 'line' && sh.kind === 'line') { delete out.a; delete out.b; }
  return out;
}
