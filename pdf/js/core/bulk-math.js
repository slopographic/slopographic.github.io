/* Slop PDF — the All pages tool's arithmetic (no DOM), shared by the tool (pdf/js/bulk/) and the node tests
   (tests/node/pdf-bulk.test.mjs). An area is a rectangle { x, y, w, h } in view points of a page as it is shown (its crop
   and its turn: what the person sees, from the top-left). Another page gets it by place(): on each axis, a strip that runs
   nearly edge to edge stretches with the page, one about the middle keeps its distance from the middle, and anything else
   keeps its distance from the edge it is nearer. So a header stays full width at the top, a page number centred at the
   foot and a logo in its corner on a page of another size.
     axes(r, src) → { x, y }, each 'stretch' | 'centre' | 'start' | 'end'
     place(r, src, dst, keep) → the rectangle on a dst page ({ w, h }); keep: the size stays (an annotation never stretches)
     presets(kind, w, h) → [rect]: 'top' or 'bottom' (a strip an inch high, at most a tenth of the page), 'margins' (four
       strips half an inch wide, at most a twentieth)
     pages(scope, n, o) → page indices: scope 'all' | 'page' | 'odd' | 'even' | 'range' | 'picked'; o: { cur, range
       (indices), picked (indices), skipFirst, skip (indices to leave out) }
     toUser(r, g, R) → [x0, y0, x1, y1]: the area in PDF user space of a page of geometry g ({ W, H, x0, y0 }, E.geom) at turn R
     centreIn(a, b) / within(a, b, tol): rectangle tests, on { x, y, w, h } or [x0, y0, x1, y1] (both the same kind)
     ink(px, w, h, box, paper, tol) → the share of the pixels inside the box (RGBA, a pixel in from its edge) that are not
       the paper's colour [r, g, b] (0..255)
     ring(px, w, h, box, d) → [r, g, b]: the commonest colour in a band d pixels wide just outside the box (the paper there)
     lines(items, box) → the text of the items ({ str, x, y, w, h }: user space, y the baseline, h the size) whose centre is
       in the box ([x0, y0, x1, y1]), line by line from the top
     csv(rows) → CSV text (RFC 4180: quotes where a field needs them, CRLF)
   Classic script: window.SlopPdfBulk (needs core/crop-math.js). */
(function (root) {
  'use strict';
  var C = root.SlopPdfCrop;
  var B = {};
  B.EDGE = 0.15;   // a side this close to its page edge (a share of the page) counts as at the edge
  B.MID = 0.1;     // a centre this close to the page's middle counts as centred

  function axis(a0, len, total) {
    var m0 = a0 / total, m1 = (total - a0 - len) / total, c = (a0 + len / 2) / total;
    if (m0 < B.EDGE && m1 < B.EDGE) return 'stretch';
    if (Math.abs(c - 0.5) < B.MID) return 'centre';
    return c < 0.5 ? 'start' : 'end';
  }
  B.axes = function (r, src) { return { x: axis(r.x, r.w, src.w), y: axis(r.y, r.h, src.h) }; };
  function put(mode, a0, len, src, dst, keep) {
    if (mode === 'stretch' && !keep) return [a0, Math.max(1, len + dst - src)];   // both edges keep their distance
    if (mode === 'centre' || mode === 'stretch') return [a0 + (dst - src) / 2, len];
    if (mode === 'end') return [a0 + dst - src, len];
    return [a0, len];
  }
  function fit(a0, len, total, keep) {
    if (keep) return [Math.max(0, Math.min(a0, total - len)), len];
    var s = Math.max(0, Math.min(a0, total - 1)), e = Math.max(s + 1, Math.min(total, a0 + len));
    return [s, e - s];
  }
  B.place = function (r, src, dst, keep) {
    if (Math.abs(src.w - dst.w) < 0.01 && Math.abs(src.h - dst.h) < 0.01) return { x: r.x, y: r.y, w: r.w, h: r.h };
    var ax = B.axes(r, src), x = fit.apply(null, put(ax.x, r.x, r.w, src.w, dst.w, keep).concat([dst.w, keep]));
    var y = fit.apply(null, put(ax.y, r.y, r.h, src.h, dst.h, keep).concat([dst.h, keep]));
    return { x: x[0], y: y[0], w: x[1], h: y[1] };
  };

  B.presets = function (kind, w, h) {
    if (kind === 'top' || kind === 'bottom') { var s = Math.min(72, h / 10); return [{ x: 0, y: kind === 'top' ? 0 : h - s, w: w, h: s }]; }
    if (kind !== 'margins') return [];
    var m = Math.min(36, w / 20, h / 20);
    return [{ x: 0, y: 0, w: w, h: m }, { x: 0, y: h - m, w: w, h: m }, { x: 0, y: m, w: m, h: h - 2 * m }, { x: w - m, y: m, w: m, h: h - 2 * m }];
  };

  B.pages = function (scope, n, o) {
    o = o || {};
    var out = [], i;
    if (scope === 'page') out = o.cur == null ? [] : [o.cur];
    else if (scope === 'range') out = (o.range || []).slice();
    else if (scope === 'picked') out = (o.picked || []).slice();
    else for (i = 0; i < n; i++) if (scope === 'all' || (scope === 'odd' && i % 2 === 0) || (scope === 'even' && i % 2 === 1)) out.push(i);
    var skip = new Set(o.skip || []);
    if (o.skipFirst) skip.add(0);
    return out.filter(function (k, j) { return k >= 0 && k < n && !skip.has(k) && out.indexOf(k) === j; }).sort(function (a, b) { return a - b; });
  };

  B.toUser = function (r, g, R) {
    var b = C.viewToBase(R, g.W, g.H, r);
    return [g.x0 + b.x, g.y0 + g.H - b.y - b.h, g.x0 + b.x + b.w, g.y0 + g.H - b.y];
  };
  function box(a) { return Array.isArray(a) ? a : [a.x, a.y, a.x + a.w, a.y + a.h]; }
  B.centreIn = function (a, b) {
    a = box(a); b = box(b);
    var cx = (a[0] + a[2]) / 2, cy = (a[1] + a[3]) / 2;
    return cx >= b[0] && cx <= b[2] && cy >= b[1] && cy <= b[3];
  };
  B.within = function (a, b, tol) {
    a = box(a); b = box(b); tol = tol == null ? 0.5 : tol;
    return a[0] >= b[0] - tol && a[1] >= b[1] - tol && a[2] <= b[2] + tol && a[3] <= b[3] + tol;
  };

  B.ink = function (px, w, h, b, paper, tol) {
    tol = tol == null ? 40 : tol;
    var x0 = Math.max(0, Math.ceil(b.x + 1)), y0 = Math.max(0, Math.ceil(b.y + 1));
    var x1 = Math.min(w, Math.floor(b.x + b.w - 1)), y1 = Math.min(h, Math.floor(b.y + b.h - 1)), n = 0, all = 0;
    for (var y = y0; y < y1; y++) {
      for (var x = x0; x < x1; x++) {
        var i = (y * w + x) * 4;
        all++;
        if (Math.abs(px[i] - paper[0]) > tol || Math.abs(px[i + 1] - paper[1]) > tol || Math.abs(px[i + 2] - paper[2]) > tol) n++;
      }
    }
    return all ? n / all : 0;
  };
  B.ring = function (px, w, h, b, d) {
    d = d || 3;
    var x0 = Math.floor(b.x), y0 = Math.floor(b.y), x1 = Math.ceil(b.x + b.w), y1 = Math.ceil(b.y + b.h), hist = new Map(), best = null;
    for (var y = Math.max(0, y0 - d); y < Math.min(h, y1 + d); y++) {
      for (var x = Math.max(0, x0 - d); x < Math.min(w, x1 + d); x++) {
        if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
        var i = (y * w + x) * 4, k = (px[i] >> 4) * 256 + (px[i + 1] >> 4) * 16 + (px[i + 2] >> 4), e = hist.get(k);
        if (!e) hist.set(k, (e = { n: 0, r: 0, g: 0, b: 0 }));
        e.n++; e.r += px[i]; e.g += px[i + 1]; e.b += px[i + 2];
      }
    }
    hist.forEach(function (e) { if (!best || e.n > best.n) best = e; });
    return best ? [Math.round(best.r / best.n), Math.round(best.g / best.n), Math.round(best.b / best.n)] : [255, 255, 255];
  };
  B.hex = function (c) { return '#' + c.map(function (v) { return ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }).join(''); };

  B.lines = function (items, b) {
    var inBox = items.filter(function (it) {
      var s = it.h || 10, cx = it.x + (it.w || 0) / 2, cy = it.y + 0.3 * s;
      return String(it.str || '').trim() && cx >= b[0] && cx <= b[2] && cy >= b[1] && cy <= b[3];
    }).sort(function (p, q) { return q.y - p.y || p.x - q.x; });
    var rows = [];
    inBox.forEach(function (it) {
      var row = rows[rows.length - 1];
      if (!row || Math.abs(row.y - it.y) > 0.5 * (it.h || 10)) rows.push((row = { y: it.y, items: [] }));
      row.items.push(it);
    });
    return rows.map(function (row) {
      var out = '', end = null;
      row.items.sort(function (p, q) { return p.x - q.x; }).forEach(function (it) {
        if (end != null && it.x - end > 0.1 * (it.h || 10) && !/\s$/.test(out)) out += ' ';
        out += it.str; end = it.x + (it.w || 0);
      });
      return out.replace(/\s+/g, ' ').trim();
    }).filter(Boolean).join('\n');
  };
  B.csv = function (rows) {
    return rows.map(function (r) {
      return r.map(function (v) { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',');
    }).join('\r\n') + '\r\n';
  };

  if (typeof module === 'object' && module.exports) module.exports = B;
  root.SlopPdfBulk = B;
})(typeof window !== 'undefined' ? window : globalThis);
