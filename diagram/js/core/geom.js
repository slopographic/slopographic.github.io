/* Slop Diagram: geometry of the boxes. Pure, no DOM; a UMD module (window.SlopDiagram.geom, or require() in Node).
 *   portPoint(n, side, t)    the point on the box's outline on that side, t along it (0.5: the middle; diamond and circle
 *                            narrow t to where the outline faces that side, portRange)
 *   boundaryPoint(n, p)      where the line from the box's centre to p leaves its outline (straight links)
 *   autoSides(a, b)          the sides a link from a to b leaves and enters by: the ones that face each other
 *   align(nodes, how)        new top-left corners: left, center, right, top, middle, bottom of the group's rectangle
 *   distribute(nodes, axis)  new corners with equal gaps between neighbours: 'h' (left to right) or 'v' (top to bottom)
 *   nearest(nodes, from, dir)  the box nearest to one in a direction (arrow keys: up, down, left, right), or null
 *   distToPolyline(p, pts), lengthOf(pts), pointAt(pts, s)  for the links' hit test and their label's place
 * Every function returns new values; none changes a box. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopDiagram = root.SlopDiagram || {}).geom = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const NORMAL = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
  const center = (n) => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });
  const inflate = (r, d) => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });
  const contains = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  const intersects = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const vertical = (side) => side === 'top' || side === 'bottom';
  /** The part of a side where links may join (t from lo to hi): a diamond's and a circle's middle only. */
  const portRange = (shape) => (shape === 'diamond' ? [0.5, 0.5] : shape === 'circle' ? [0.36, 0.64] : [0.18, 0.82]);
  /** The cylinder's lid and base are ellipses of this height. */
  const lid = (n) => Math.min(n.h * 0.18, 18);

  /** The outline's farthest point toward a side at an offset u along it (box units from the corner). */
  function edgeAt(n, side, u) {
    const hw = n.w / 2, hh = n.h / 2, c = center(n);
    if (n.shape === 'diamond' || n.shape === 'circle') {
      const along = vertical(side) ? u - hw : u - hh, half = vertical(side) ? hw : hh, other = vertical(side) ? hh : hw;
      const q = Math.min(1, Math.abs(along) / half);
      const reach = n.shape === 'diamond' ? other * (1 - q) : other * Math.sqrt(Math.max(0, 1 - q * q));
      return vertical(side) ? { x: c.x + along, y: c.y + (side === 'top' ? -reach : reach) } : { x: c.x + (side === 'left' ? -reach : reach), y: c.y + along };
    }
    if (n.shape === 'cylinder' && vertical(side)) {
      const ry = lid(n) / 2, q = Math.min(1, Math.abs(u - hw) / hw), dy = ry * Math.sqrt(Math.max(0, 1 - q * q));
      return { x: n.x + u, y: side === 'top' ? n.y + ry - dy : n.y + n.h - ry + dy };
    }
    if (side === 'top') return { x: n.x + u, y: n.y };
    if (side === 'bottom') return { x: n.x + u, y: n.y + n.h };
    if (side === 'left') return { x: n.x, y: n.y + u };
    return { x: n.x + n.w, y: n.y + u };
  }
  function portPoint(n, side, t = 0.5) {
    const [lo, hi] = portRange(n.shape), tt = lo + (hi - lo) * Math.min(1, Math.max(0, t));
    return edgeAt(n, side, (vertical(side) ? n.w : n.h) * tt);
  }
  /** Where the ray from the centre toward p crosses the outline (the centre itself when p is the centre). */
  function boundaryPoint(n, p) {
    const c = center(n), dx = p.x - c.x, dy = p.y - c.y, hw = n.w / 2, hh = n.h / 2;
    if (!dx && !dy) return c;
    let k;
    if (n.shape === 'diamond') k = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
    else if (n.shape === 'circle') k = 1 / Math.sqrt((dx * dx) / (hw * hw) + (dy * dy) / (hh * hh));
    else k = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
    return { x: c.x + dx * k, y: c.y + dy * k };
  }
  /** The sides that face each other: up and down when the boxes are more apart that way, else left and right. */
  function autoSides(a, b) {
    const gv = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h)), gh = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
    const ca = center(a), cb = center(b);
    if (gv >= gh) return cb.y >= ca.y ? ['bottom', 'top'] : ['top', 'bottom'];
    return cb.x >= ca.x ? ['right', 'left'] : ['left', 'right'];
  }
  const snap = (v, grid) => (grid > 0 ? Math.round(v / grid) * grid : v);

  function align(nodes, how) {
    const out = new Map();
    if (nodes.length < 2) return out;
    const x0 = Math.min(...nodes.map((n) => n.x)), y0 = Math.min(...nodes.map((n) => n.y));
    const x1 = Math.max(...nodes.map((n) => n.x + n.w)), y1 = Math.max(...nodes.map((n) => n.y + n.h));
    for (const n of nodes) {
      let { x, y } = n;
      if (how === 'left') x = x0; else if (how === 'right') x = x1 - n.w; else if (how === 'center') x = Math.round((x0 + x1) / 2 - n.w / 2);
      else if (how === 'top') y = y0; else if (how === 'bottom') y = y1 - n.h; else if (how === 'middle') y = Math.round((y0 + y1) / 2 - n.h / 2);
      out.set(n.id, { x, y });
    }
    return out;
  }
  function distribute(nodes, axis) {
    const out = new Map();
    if (nodes.length < 3) return out;
    const h = axis !== 'v', pos = (n) => (h ? n.x : n.y), size = (n) => (h ? n.w : n.h);
    const list = [...nodes].sort((a, b) => pos(a) - pos(b) || (h ? a.y - b.y : a.x - b.x));
    const first = list[0], last = list[list.length - 1];
    const span = pos(last) + size(last) - pos(first), used = list.reduce((s, n) => s + size(n), 0);
    const gap = (span - used) / (list.length - 1);
    let at = pos(first);
    for (const n of list) { out.set(n.id, h ? { x: Math.round(at), y: n.y } : { x: n.x, y: Math.round(at) }); at += size(n) + gap; }
    return out;
  }
  /** The nearest box in a direction from another (its centre in a 90° cone that way), for keyboard moves. */
  function nearest(nodes, from, dir) {
    const c = center(from), v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    let best = null, score = Infinity;
    for (const n of nodes) {
      if (n.id === from.id) continue;
      const p = center(n), dx = p.x - c.x, dy = p.y - c.y, ahead = dx * v[0] + dy * v[1], side = Math.abs(dx * v[1] - dy * v[0]);
      if (ahead <= 0 || side > ahead * 1.2) continue;
      const s = ahead + side * 2;
      if (s < score) { score = s; best = n; }
    }
    return best;
  }
  function distToSegment(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }
  function distToPolyline(p, pts) {
    let d = Infinity;
    for (let i = 1; i < pts.length; i++) d = Math.min(d, distToSegment(p, pts[i - 1], pts[i]));
    return d;
  }
  const lengthOf = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return s; };
  /** The point at a distance along a polyline, with the direction it goes there (radians). */
  function pointAt(pts, s) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
      if (s <= l || i === pts.length - 1) { const k = l ? Math.min(1, s / l) : 0; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: Math.atan2(b.y - a.y, b.x - a.x) }; }
      s -= l;
    }
    return pts.length ? { x: pts[0].x, y: pts[0].y, angle: 0 } : { x: 0, y: 0, angle: 0 };
  }
  return { NORMAL, center, inflate, contains, intersects, vertical, portRange, lid, edgeAt, portPoint, boundaryPoint, autoSides, snap,
    align, distribute, nearest, distToSegment, distToPolyline, lengthOf, pointAt };
});
