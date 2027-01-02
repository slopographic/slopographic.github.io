/* Slop Diagram: where every link runs. Pure, no DOM; a UMD module (window.SlopDiagram.connect, or require() in Node).
 * Needs geom.js and route.js. A link stays attached to its boxes: its ends are computed from the boxes each time.
 *   geometry(doc, { cache, only, prev }) → Map(edge id → { pts, d, label, arrows, sides, ports })
 *     pts     the polyline from the first box to the second (a curve is sampled into one)
 *     d       the SVG path (corners rounded; a curve as a cubic Bézier)
 *     label   { x, y } where its text sits: the middle of its longest run
 *     arrows  [{ x, y, angle }] the arrow heads (the tip and the direction it points)
 *     sides   [from side, to side]
 *   Links leaving one side of a box share it: their ports are spread along the side in the order of the boxes they go
 *   to, so they never start on top of each other. cache: a Map kept between calls (a route is computed again only when
 *   its ends or the boxes near it moved); only + prev: recompute only some links (a drag) and keep the others from prev.
 *   pathD(pts, r) the SVG path of a polyline with rounded corners. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geom.js'), require('./route.js'));
  else { const D = (root.SlopDiagram = root.SlopDiagram || {}); D.connect = factory(D.geom, D.route); }
})(typeof window !== 'undefined' ? window : globalThis, function (G, R) {
  'use strict';
  const GAP = 18, ARROW = 11;
  const r1 = (v) => Math.round(v * 10) / 10;

  function pathD(pts, r = 8) {
    if (!pts.length) return '';
    let d = `M${r1(pts[0].x)} ${r1(pts[0].y)}`;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i], a = pts[i - 1], b = pts[i + 1];
      if (!b) { d += `L${r1(p.x)} ${r1(p.y)}`; break; }
      const l1 = Math.hypot(p.x - a.x, p.y - a.y), l2 = Math.hypot(b.x - p.x, b.y - p.y), k = Math.min(r, l1 / 2, l2 / 2);
      if (k < 0.5) { d += `L${r1(p.x)} ${r1(p.y)}`; continue; }
      const q1 = { x: p.x - ((p.x - a.x) / l1) * k, y: p.y - ((p.y - a.y) / l1) * k }, q2 = { x: p.x + ((b.x - p.x) / l2) * k, y: p.y + ((b.y - p.y) / l2) * k };
      d += `L${r1(q1.x)} ${r1(q1.y)}Q${r1(p.x)} ${r1(p.y)} ${r1(q2.x)} ${r1(q2.y)}`;
    }
    return d;
  }
  const bez = (p0, c0, c1, p1, t) => { const u = 1 - t; return { x: u * u * u * p0.x + 3 * u * u * t * c0.x + 3 * u * t * t * c1.x + t * t * t * p1.x, y: u * u * u * p0.y + 3 * u * u * t * c0.y + 3 * u * t * t * c1.y + t * t * t * p1.y }; };
  /** A loop out of the right side and back in at the top, for a link from a box to itself. */
  function loop(n) {
    const x = n.x + n.w, y = n.y, cy = n.y + n.h / 2, cx = n.x + n.w / 2 + Math.min(20, n.w / 4), o = 28;
    return [{ x, y: cy }, { x: x + o, y: cy }, { x: x + o, y: y - o }, { x: cx, y: y - o }, { x: cx, y }];
  }
  /** The arrow head at the end of a polyline: the tip and the direction of the last run. */
  function head(pts, atStart) {
    const a = atStart ? pts[1] : pts[pts.length - 2], b = atStart ? pts[0] : pts[pts.length - 1];
    return { x: b.x, y: b.y, angle: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  /** Shortens the line by the arrow head's length at its ends, so a thick line never pokes through the tip. */
  function trim(pts, start, end) {
    const out = pts.map((p) => ({ x: p.x, y: p.y })), cut = (i, j) => {
      const p = out[i], q = out[j], l = Math.hypot(q.x - p.x, q.y - p.y), k = Math.min(ARROW * 0.8, l / 2);
      if (l) { p.x += ((q.x - p.x) / l) * k; p.y += ((q.y - p.y) / l) * k; }
    };
    if (start && out.length > 1) cut(0, 1);
    if (end && out.length > 1) cut(out.length - 1, out.length - 2);
    return out;
  }
  const rect = (n) => ({ x: n.x, y: n.y, w: n.w, h: n.h });

  function geometry(doc, opts = {}) {
    const byId = new Map(doc.nodes.map((n) => [n.id, n]));
    const out = new Map(), only = opts.only ? new Set(opts.only) : null, cache = opts.cache || null;
    const live = doc.edges.filter((e) => byId.has(e.from) && byId.has(e.to));
    // 1. sides: pinned, or the ones that face each other
    const sides = new Map();
    for (const e of live) {
      const a = byId.get(e.from), b = byId.get(e.to), auto = G.autoSides(a, b);
      sides.set(e.id, [e.fromSide || auto[0], e.toSide || auto[1]]);
    }
    // 2. ports: the links on one side of a box, spread along it in the order of where they go
    const groups = new Map();
    for (const e of live) {
      if (e.from === e.to || e.route === 'straight') continue;
      const [sa, sb] = sides.get(e.id);
      for (const [nid, side, other, end] of [[e.from, sa, e.to, 0], [e.to, sb, e.from, 1]]) {
        const k = nid + '|' + side;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push({ e, end, c: G.center(byId.get(other)) });
      }
    }
    const t = new Map();
    for (const [k, list] of groups) {
      const v = G.vertical(k.split('|')[1]);
      list.sort((p, q) => (v ? p.c.x - q.c.x : p.c.y - q.c.y) || (p.e.id < q.e.id ? -1 : 1));
      list.forEach((it, i) => t.set(it.e.id + ':' + it.end, (i + 1) / (list.length + 1)));
    }
    const rects = doc.nodes.map(rect);
    for (const e of live) {
      if (only && !only.has(e.id) && opts.prev && opts.prev.has(e.id)) { out.set(e.id, opts.prev.get(e.id)); continue; }
      const a = byId.get(e.from), b = byId.get(e.to), [sa, sb] = sides.get(e.id);
      let pts, d;
      if (e.from === e.to) { pts = loop(a); }
      else if (e.route === 'straight') { pts = [G.boundaryPoint(a, G.center(b)), G.boundaryPoint(b, G.center(a))]; }
      else {
        const pa = G.portPoint(a, sa, t.get(e.id + ':0')), pb = G.portPoint(b, sb, t.get(e.id + ':1'));
        if (e.route === 'curve') {
          const k = Math.max(40, Math.hypot(pb.x - pa.x, pb.y - pa.y) / 2.5), [ax, ay] = G.NORMAL[sa], [bx, by] = G.NORMAL[sb];
          const c0 = { x: pa.x + ax * k, y: pa.y + ay * k }, c1 = { x: pb.x + bx * k, y: pb.y + by * k };
          pts = Array.from({ length: 25 }, (_, i) => bez(pa, c0, c1, pb, i / 24));
          const arrowsC = arrowsOf(e, pts), tp = trim(pts, e.head === 'both', e.head !== 'none');
          d = `M${r1(tp[0].x)} ${r1(tp[0].y)}C${r1(c0.x)} ${r1(c0.y)} ${r1(c1.x)} ${r1(c1.y)} ${r1(tp[tp.length - 1].x)} ${r1(tp[tp.length - 1].y)}`;
          out.set(e.id, { pts, d, label: G.pointAt(pts, G.lengthOf(pts) / 2), arrows: arrowsC, sides: [sa, sb], ports: [pa, pb] });
          continue;
        }
        // the cache key: the two ports and every box near them (a box far away moving keeps the route)
        const m = 440, x0 = Math.min(a.x, b.x) - m, y0 = Math.min(a.y, b.y) - m, x1 = Math.max(a.x + a.w, b.x + b.w) + m, y1 = Math.max(a.y + a.h, b.y + b.h) + m;
        const key = cache && [pa.x, pa.y, sa, pb.x, pb.y, sb].map((v) => (typeof v === 'number' ? r1(v) : v)).join(',') + '|' +
          rects.filter((r) => r.x < x1 && r.x + r.w > x0 && r.y < y1 && r.y + r.h > y0).map((r) => r.x + ',' + r.y + ',' + r.w + ',' + r.h).join(';');
        if (cache && cache.has(key)) pts = cache.get(key);
        else {
          pts = R.route(pa, sa, pb, sb, rect(a), rect(b), rects, { gap: GAP });
          if (cache) { if (cache.size > 4000) cache.clear(); cache.set(key, pts); }
        }
      }
      const arrows = arrowsOf(e, pts);
      d = pathD(trim(pts, e.head === 'both', e.head !== 'none'), e.route === 'straight' ? 0 : 10);
      out.set(e.id, { pts, d, label: labelAt(pts), arrows, sides: [sa, sb], ports: [pts[0], pts[pts.length - 1]] });
    }
    return out;
  }
  /** Where a link's text sits: the middle of its longest run (not on a corner), the middle of a short link's length. */
  function labelAt(pts) {
    let best = 1, len = -1;
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); if (l > len + 0.5) { len = l; best = i; } }
    const a = pts[best - 1], b = pts[best];
    return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, angle: Math.atan2(b.y - a.y, b.x - a.x) } : G.pointAt(pts, 0);
  }
  function arrowsOf(e, pts) {
    const out = [];
    if (pts.length < 2) return out;
    if (e.head !== 'none') out.push(head(pts, false));
    if (e.head === 'both') out.push(head(pts, true));
    return out;
  }
  /** The arrow head's triangle as SVG points text, for a tip and an angle. */
  function arrowPoints(a, size = ARROW) {
    const c = Math.cos(a.angle), s = Math.sin(a.angle), w = size * 0.45;
    const bx = a.x - c * size, by = a.y - s * size;
    return [[a.x, a.y], [bx - s * w, by + c * w], [bx + s * w, by - c * w]].map(([x, y]) => r1(x) + ',' + r1(y)).join(' ');
  }
  return { GAP, ARROW, geometry, pathD, arrowPoints, loop };
});
