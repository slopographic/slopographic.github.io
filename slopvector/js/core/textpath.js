/* SlopVector — core: text on a path (round badges, stamps, curved logo text). A text object with o.onPath =
   { subs, offset } is drawn along subs (its own copy of the path, in the text's local coordinates relative to o.x, o.y,
   so moving the text moves the path; o.m turns and scales both) from offset (0–100, a percentage of the path's length),
   its lines joined with spaces; the alignment is the text-anchor at that point. The SVG is a native <textPath>
   (core/svgout.js); PDF has no text on a path, so io/pdf.js places each glyph with glyphs() (arc-length sampling of the
   flattened path, one rotation per glyph). SV.textPath:
     subs(o) → the path in local coordinates     text(o) → the one line drawn     box(o, asc) → local bounds
     at(table, s) → { x, y, a } (a: the tangent's angle)   table(subs) → the arc-length table of the first subpath
     glyphs(o, widthOf) → [{ ch, x, y, a, w }] in local coordinates (widthOf(ch) → advance, tracking included)
     canPut(sel) → [text, shape] or null         put(text, shape)   release(text) → a path object (the curve) */
(function () {
  'use strict';
  var G = window.SVGeom;
  var SV = window.SV = window.SV || {};
  var TP = SV.textPath = {};

  TP.subs = function (o) { return G.transformSubs(o.onPath.subs, [1, 0, 0, 1, o.x, o.y]); };
  TP.text = function (o) { return String(o.text).replace(/\s*\n\s*/g, ' '); };
  /** Cumulative lengths along the first subpath, flattened finely enough for type. */
  TP.table = function (subs) {
    var poly = G.flatten(subs.slice(0, 1), 0.25)[0] || { pts: [], closed: false }, pts = poly.pts.slice();
    if (poly.closed && pts.length) pts.push(pts[0]);
    var L = [0];
    for (var i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    return { pts: pts, L: L, total: L[L.length - 1] || 0, closed: poly.closed };
  };
  /** The point at arc length s (past either end: along the end's tangent, as SVG lays it out) and its direction. */
  TP.at = function (tb, s) {
    var p = tb.pts, L = tb.L, n = p.length;
    if (n < 2) return { x: n ? p[0].x : 0, y: n ? p[0].y : 0, a: 0 };
    if (tb.closed && tb.total > 0) s = ((s % tb.total) + tb.total) % tb.total;
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (L[mid] <= s) lo = mid; else hi = mid; }
    var a = p[lo], b = p[hi], seg = L[hi] - L[lo] || 1, t = (s - L[lo]) / seg;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) };
  };
  TP.glyphs = function (o, widthOf) {
    var tb = TP.table(TP.subs(o)), chars = Array.from(TP.text(o)), ws = chars.map(widthOf);
    var total = ws.reduce(function (n, w) { return n + w; }, 0), al = o.font.align;
    var s = tb.total * (o.onPath.offset || 0) / 100 - (al === 'center' ? total / 2 : al === 'right' ? total : 0);
    return chars.map(function (ch, i) {
      var mid = TP.at(tb, s + ws[i] / 2), c = Math.cos(mid.a), sn = Math.sin(mid.a);
      var g = { ch: ch, w: ws[i], a: mid.a, x: mid.x - c * ws[i] / 2, y: mid.y - sn * ws[i] / 2 };
      s += ws[i];
      return g;
    });
  };
  TP.box = function (o, asc) {
    var b = G.subsBBox(TP.subs(o)) || { x: o.x, y: o.y, w: 0, h: 0 };
    return { x: b.x - asc, y: b.y - asc, w: b.w + 2 * asc, h: b.h + 2 * asc };
  };

  var PATHLIKE = { path: 1, rect: 1, ellipse: 1, polygon: 1, star: 1 };
  /** The selection is one text (not yet on a path) and one shape to put it on. */
  TP.canPut = function (sel) {
    if (!sel || sel.length !== 2) return null;
    var t = sel.filter(function (o) { return o.type === 'text' && !o.onPath; })[0], p = sel.filter(function (o) { return PATHLIKE[o.type]; })[0];
    return t && p ? [t, p] : null;
  };
  /** The text takes the shape's outline (in its own coordinates) as its path; the caller removes the shape. */
  TP.put = function (t, shape) {
    var subs = G.transformSubs(G.transformSubs(SV.docSubs(shape), G.inv(t.m)), [1, 0, 0, 1, -t.x, -t.y]);
    t.onPath = { subs: subs.slice(0, 1), offset: 0 };
    return t;
  };
  /** The text back on a straight line where its path began, and the path as an unpainted curve to keep. */
  TP.release = function (t) {
    var subs = G.transformSubs(TP.subs(t), t.m), start = TP.at(TP.table(TP.subs(t)), 0);
    t.x = start.x; t.y = start.y;
    delete t.onPath;
    return SV.mk.path(subs, { fill: null, stroke: '#000000', sw: 1 });
  };
})();
