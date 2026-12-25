/* PhotoSlop tools: Free Transform's corner modes. Ctrl/Cmd-drag a corner moves that corner alone (Distort); Ctrl/Cmd-drag
 * a side slides it along itself (Skew). Edit ▸ Transform ▸ Skew, Distort and Perspective, and the Mode list in the options
 * bar (a finger has no Ctrl key), start Free Transform with plain drags doing that; Perspective moves the facing corner
 * the other way, as Photoshop does. Once a corner has moved, TRANSFORM.quad holds the four corners (document px, tl tr br
 * bl) and the pixels follow the projective map from the box to it (tools/quad-warp.js): a mesh of affine triangles while
 * dragging, exact per pixel with bilinear sampling on Enter. Enter is one undo step, as for every transform. */
'use strict';

const QUAD_MODES = ['free', 'skew', 'distort', 'perspective'];
const CORNER_AT = { '-1,-1': 0, '1,-1': 1, '1,1': 2, '-1,1': 3 };
const SIDE_AT = { '0,-1': [0, 1], '1,0': [1, 2], '0,1': [2, 3], '-1,0': [3, 0] };

/** Free Transform in one of QUAD_MODES (menus and the assistant). */
function startTransformMode(mode) {
  startTransform(); if (!TRANSFORM.active) return;
  TRANSFORM.mode = QUAD_MODES.includes(mode) ? mode : 'free';
  emit('tool'); dirty(true);
}
/** The map from the box's source rectangle to the quad, in document px. */
const tfHomography = () => homography(rectQuad(TRANSFORM.x, TRANSFORM.y, TRANSFORM.w, TRANSFORM.h), TRANSFORM.quad);
const quadCentre = (q) => ({ x: (q[0].x + q[1].x + q[2].x + q[3].x) / 4, y: (q[0].y + q[1].y + q[2].y + q[3].y) / 4 });

/** TRANSFORM_TOOL.down with the handle under the pointer: starts a corner, side, move or turn of the quad when the mode
 *  or Ctrl/Cmd asks for one (or the box is a quad already). True when it did; otherwise the affine drag goes on. */
function quadDown(p, e, h) {
  const t = TRANSFORM, mode = t.mode || 'free', mod = !!(e && (e.ctrlKey || e.metaKey));
  const handle = !h.move && !h.rotate;
  if (!t.quad && !(handle && (mode !== 'free' || mod))) return false;
  const corner = handle && h.hx && h.hy;
  const kind = h.move ? 'move' : h.rotate ? 'rotate' : corner ? (mode === 'perspective' ? 'perspective' : 'corner') : (mode === 'distort' ? 'side' : 'skew');
  const q0 = tfCorners(), c = quadCentre(q0);
  t.drag = { h, start: p, quad0: q0, kind, c, a0: Math.atan2(p.y - c.y, p.x - c.x) };
  return true;
}
/** The quad for a drag to p. A shape that folds over itself (a bow tie) has no map, so the box keeps its last good one. */
function quadMove(p, e) {
  const t = TRANSFORM, d = t.drag, q = d.quad0.map((c) => ({ x: c.x, y: c.y }));
  const dx = p.x - d.start.x, dy = p.y - d.start.y, key = d.h.hx + ',' + d.h.hy;
  if (d.kind === 'move') q.forEach((c) => { c.x += dx; c.y += dy; });
  else if (d.kind === 'rotate') {
    let a = Math.atan2(p.y - d.c.y, p.x - d.c.x) - d.a0;
    if (e && e.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12);
    const co = Math.cos(a), si = Math.sin(a);
    q.forEach((c) => { const x = c.x - d.c.x, y = c.y - d.c.y; c.x = d.c.x + co * x - si * y; c.y = d.c.y + si * x + co * y; });
  } else if (d.kind === 'corner') { const i = CORNER_AT[key]; q[i].x += dx; q[i].y += dy; }
  else if (d.kind === 'perspective') {
    // A sideways drag moves the corner on the same top or bottom side the other way; an up or down drag, the one on the same left or right side.
    const i = CORNER_AT[key];
    if (Math.abs(dx) >= Math.abs(dy)) { const j = [1, 0, 3, 2][i]; q[i].x += dx; q[j].x -= dx; }
    else { const j = [3, 2, 1, 0][i]; q[i].y += dy; q[j].y -= dy; }
  } else {
    const [i, j] = SIDE_AT[key];
    let mx = dx, my = dy;
    if (d.kind === 'skew') { // only along the side itself
      const ex = d.quad0[j].x - d.quad0[i].x, ey = d.quad0[j].y - d.quad0[i].y, k = (dx * ex + dy * ey) / (ex * ex + ey * ey || 1);
      mx = ex * k; my = ey * k;
    }
    for (const n of [i, j]) { q[n].x += mx; q[n].y += my; }
  }
  if (quadConvex(q)) t.quad = q;
}

/** One part's source rectangle through the map: its quad in document px. */
function partQuad(part, H) { return rectQuad(part.x, part.y, part.float.width, part.float.height).map((c) => mapPoint(H, c.x, c.y)); }
/** The box around a quad and a layer's own canvas (the rest of the layer stays where it was). */
function quadBounds(q, L) {
  const xs = q.map((p) => p.x).concat([L.x, L.x + L.canvas.width]), ys = q.map((p) => p.y).concat([L.y, L.y + L.canvas.height]);
  const x = Math.floor(Math.min(...xs)), y = Math.floor(Math.min(...ys));
  return { x, y, w: Math.ceil(Math.max(...xs)) - x, h: Math.ceil(Math.max(...ys)) - y };
}
/** Draws img onto the quad q (in g's pixels) as n × n cells of two affine triangles, each clipped a hair wide so no seam shows. */
function drawQuadMesh(g, img, q, interp, n = 8) {
  const H = homography(rectQuad(0, 0, img.width, img.height), q); if (!H) return;
  const at = (i, j) => { const s = { x: (img.width * i) / n, y: (img.height * j) / n }; return { s, d: mapPoint(H, s.x, s.y) }; };
  const tri = (a, b, c) => {
    const s1x = b.s.x - a.s.x, s1y = b.s.y - a.s.y, s2x = c.s.x - a.s.x, s2y = c.s.y - a.s.y, det = s1x * s2y - s2x * s1y; if (!det) return;
    const d1x = b.d.x - a.d.x, d1y = b.d.y - a.d.y, d2x = c.d.x - a.d.x, d2y = c.d.y - a.d.y;
    const m11 = (d1x * s2y - d2x * s1y) / det, m12 = (d2x * s1x - d1x * s2x) / det, m21 = (d1y * s2y - d2y * s1y) / det, m22 = (d2y * s1x - d1y * s2x) / det;
    const ox = (a.d.x + b.d.x + c.d.x) / 3, oy = (a.d.y + b.d.y + c.d.y) / 3, grow = (p) => { const l = Math.hypot(p.x - ox, p.y - oy) || 1; return { x: p.x + ((p.x - ox) / l) * 0.6, y: p.y + ((p.y - oy) / l) * 0.6 }; };
    const [A, B, C] = [a.d, b.d, c.d].map(grow);
    g.save(); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.lineTo(C.x, C.y); g.closePath(); g.clip();
    g.transform(m11, m21, m12, m22, a.d.x - m11 * a.s.x - m12 * a.s.y, a.d.y - m21 * a.s.x - m22 * a.s.y);
    setInterp(g, interp); g.drawImage(img, 0, 0); g.restore();
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p00 = at(i, j), p10 = at(i + 1, j), p11 = at(i + 1, j + 1), p01 = at(i, j + 1); tri(p00, p10, p11); tri(p00, p11, p01); }
}
/** A warpToQuad result as a canvas. */
function warpedCanvas(src, q, w, hh) {
  const c = mkCanvas(w, hh), out = warpToQuad(cxr(src).getImageData(0, 0, src.width, src.height), q, w, hh);
  if (out) cxr(c).putImageData(new ImageData(out.data, w, hh), 0, 0);
  return c;
}
/** The live view of one layer through the quad (transformSurface's quad case); exact: the pixels for commitTransform. */
function quadSurface(L, exact) {
  const t = TRANSFORM, part = t.parts.find((q) => q.id === L.id) || t.parts[0], H = tfHomography();
  const pq = partQuad(part, H), b = quadBounds(pq, L), local = pq.map((p) => ({ x: p.x - b.x, y: p.y - b.y }));
  const c = exact ? mkCanvas(b.w, b.h) : scratchCanvas('b', b.w, b.h), g = cx(c);
  if (part.rest) g.drawImage(part.rest, L.x - b.x, L.y - b.y);
  if (exact) g.drawImage(warpedCanvas(part.float, local, b.w, b.h), 0, 0);
  else drawQuadMesh(g, part.float, local, t.interp);
  return { canvas: c, x: b.x, y: b.y, w: b.w, h: b.h };
}
/** A layer mask through the quad, onto the new layer box s (a Reveal All mask stays open outside its own canvas). */
function quadMask(mask, s) {
  const H = tfHomography(), mq = rectQuad(mask.x, mask.y, mask.canvas.width, mask.canvas.height).map((c) => { const p = mapPoint(H, c.x, c.y); return { x: p.x - s.x, y: p.y - s.y }; });
  const mc = mkCanvas(s.w, s.h), mg = cx(mc);
  if (!mask.def) {
    mg.fillStyle = '#000'; mg.fillRect(0, 0, s.w, s.h);
    mg.globalCompositeOperation = 'destination-out'; mg.beginPath(); mq.forEach((p, i) => (i ? mg.lineTo(p.x, p.y) : mg.moveTo(p.x, p.y))); mg.fill(); mg.globalCompositeOperation = 'source-over';
  }
  mg.drawImage(warpedCanvas(mask.canvas, mq, s.w, s.h), 0, 0);
  return Object.assign({}, mask, { canvas: mc, x: s.x, y: s.y });
}
/** The selection through the quad (a document-size mask). */
function quadSelMask(sel) { const H = tfHomography(); return warpedCanvas(sel.mask, rectQuad(0, 0, D.w, D.h).map((c) => mapPoint(H, c.x, c.y)), D.w, D.h); }
/** The Mode list of the Free Transform options bar. */
function tfModeSelect() { return optSelect(tr('photoslop.tool.tf_mode'), TRANSFORM, 'mode', QUAD_MODES.map((m) => [m, tr('photoslop.tool.tf_' + m)]), () => dirty(true)); }
