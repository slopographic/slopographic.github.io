/* Slop Diagram: placing boxes by themselves. Pure, no DOM; a UMD module (window.SlopDiagram.layout, or require()).
 *   layered(nodes, edges, dir, { nodeSep, rankSep }) → Map(id → { x, y })   a layered drawing (the classic way flowcharts
 *       are drawn): loops are broken, every box gets a rank (its longest path from a start), long links pass through
 *       placeholders, the order in each rank is swept by the median of the neighbours to cut crossings, and each box is
 *       pulled toward its neighbours without overlapping. dir: TD (ranks top to bottom), BT, LR, RL.
 *   place(doc, ids, dir) → Map(id → { x, y })   spots for new boxes next to the boxes they link to (the text mode adds
 *       boxes this way, so the boxes already drawn stay where they are)
 * The top-left corner of the drawing is at (40, 40). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopDiagram = root.SlopDiagram || {}).layout = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const ORIGIN = 40, DUMMY = 24;

  function layered(nodes, edges, dir = 'TD', opts = {}) {
    const nodeSep = opts.nodeSep || 46, rankSep = opts.rankSep || 64;
    const across = dir === 'LR' || dir === 'RL';
    const breadth = (n) => (across ? n.h : n.w), depth = (n) => (across ? n.w : n.h);
    const ids = nodes.map((n) => n.id), byId = new Map(nodes.map((n) => [n.id, n])), order0 = new Map(ids.map((id, i) => [id, i]));
    const succ = new Map(ids.map((id) => [id, []])), pred = new Map(ids.map((id) => [id, []]));
    const seen = new Set();
    for (const e of edges) {
      if (e.from === e.to || !byId.has(e.from) || !byId.has(e.to) || seen.has(e.from + '>' + e.to)) continue;
      seen.add(e.from + '>' + e.to);
      succ.get(e.from).push(e.to);
    }
    // 1. break loops: a link back to a box on the current path is turned around (DFS from the boxes nobody links to)
    const state = new Map(), dag = new Map(ids.map((id) => [id, []]));
    const roots = [...ids.filter((id) => !edges.some((e) => e.to === id && e.from !== id)), ...ids];
    for (const r of roots) {
      if (state.has(r)) continue;
      const stack = [[r, 0]];
      state.set(r, 1);
      while (stack.length) {
        const top = stack[stack.length - 1], [v, k] = top, out = succ.get(v);
        if (k >= out.length) { state.set(v, 2); stack.pop(); continue; }
        top[1]++;
        const w = out[k];
        if (state.get(w) === 1) dag.get(w).push(v);   // back edge: reversed
        else { dag.get(v).push(w); if (!state.has(w)) { state.set(w, 1); stack.push([w, 0]); } }
      }
    }
    for (const [v, out] of dag) for (const w of out) pred.get(w).push(v);
    // 2. ranks: the longest path from a start; a start is then pulled down to just above its first child
    const rank = new Map(), indeg = new Map(ids.map((id) => [id, pred.get(id).length])), topo = [];
    const queue = ids.filter((id) => !indeg.get(id));
    while (queue.length) {
      const v = queue.shift();
      topo.push(v);
      rank.set(v, Math.max(0, ...pred.get(v).map((u) => rank.get(u) + 1)));
      for (const w of dag.get(v)) { indeg.set(w, indeg.get(w) - 1); if (!indeg.get(w)) queue.push(w); }
    }
    for (const v of [...topo].reverse()) if (!pred.get(v).length && dag.get(v).length) rank.set(v, Math.min(...dag.get(v).map((w) => rank.get(w))) - 1);
    // 3. the ranks' rows, with a placeholder on every rank a long link passes
    const rows = [], up = new Map(), down = new Map(), size = new Map(), real = new Set(ids);
    const put = (id, r) => { (rows[r] = rows[r] || []).push(id); up.set(id, up.get(id) || []); down.set(id, down.get(id) || []); };
    for (const id of [...ids].sort((a, b) => rank.get(a) - rank.get(b) || order0.get(a) - order0.get(b))) { put(id, rank.get(id)); size.set(id, breadth(byId.get(id))); }
    let dn = 0;
    for (const v of topo) for (const w of dag.get(v)) {
      let a = v;
      for (let r = rank.get(v) + 1; r < rank.get(w); r++) { const d = '\u0000d' + dn++; put(d, r); size.set(d, DUMMY); down.get(a).push(d); up.get(d).push(a); a = d; }
      down.get(a).push(w); up.get(w).push(a);
    }
    for (let r = 0; r < rows.length; r++) rows[r] = rows[r] || [];
    // 4. order in each row: median sweeps, keeping the order with the fewest crossings
    const pos = new Map();
    const index = () => rows.forEach((row) => row.forEach((id, i) => pos.set(id, i)));
    index();
    const crossings = () => {
      let c = 0;
      for (let r = 0; r + 1 < rows.length; r++) {
        const segs = [];
        for (const v of rows[r]) for (const w of down.get(v)) segs.push([pos.get(v), pos.get(w)]);
        for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) if ((segs[i][0] - segs[j][0]) * (segs[i][1] - segs[j][1]) < 0) c++;
      }
      return c;
    };
    const median = (list) => { if (!list.length) return -1; const s = list.map((x) => pos.get(x)).sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
    let best = rows.map((r) => [...r]), bestC = crossings();
    for (let it = 0; it < 8 && bestC; it++) {
      const downward = it % 2 === 0;
      for (let k = 0; k < rows.length; k++) {
        const r = downward ? k : rows.length - 1 - k, nb = downward ? up : down;
        const keyed = rows[r].map((id, i) => [id, median(nb.get(id)), i]);
        keyed.sort((a, b) => (a[1] < 0 || b[1] < 0 ? a[2] - b[2] : a[1] - b[1] || a[2] - b[2]));
        rows[r] = keyed.map((x) => x[0]);
        rows[r].forEach((id, i) => pos.set(id, i));
      }
      const c = crossings();
      if (c < bestC) { bestC = c; best = rows.map((row) => [...row]); }
    }
    best.forEach((row, r) => { rows[r] = row; });
    index();
    // 5. across each row: packed, then pulled toward the neighbours' middle (down, up, down…) without overlapping
    const cx = new Map(), gap = (a, b) => (size.get(a) + size.get(b)) / 2 + (real.has(a) && real.has(b) ? nodeSep : nodeSep / 2);
    for (const row of rows) { let x = 0; row.forEach((id, i) => { if (i) x += gap(row[i - 1], id); cx.set(id, x); }); const mid = x / 2; row.forEach((id) => cx.set(id, cx.get(id) - mid)); }
    const settle = (row, want) => {
      const a = row.map((id, i) => want[i]), b = [...a];
      for (let i = 1; i < row.length; i++) a[i] = Math.max(a[i], a[i - 1] + gap(row[i - 1], row[i]));
      for (let i = row.length - 2; i >= 0; i--) b[i] = Math.min(b[i], b[i + 1] - gap(row[i], row[i + 1]));
      const c = a.map((v, i) => (v + b[i]) / 2);
      for (let i = 1; i < row.length; i++) c[i] = Math.max(c[i], c[i - 1] + gap(row[i - 1], row[i]));
      row.forEach((id, i) => cx.set(id, c[i]));
    };
    for (let it = 0; it < 6; it++) {
      const downward = it % 2 === 0;
      for (let k = 0; k < rows.length; k++) {
        const r = downward ? k : rows.length - 1 - k, nb = downward ? up : down;
        const want = rows[r].map((id) => { const l = nb.get(id); return l.length ? l.reduce((s, x) => s + cx.get(x), 0) / l.length : cx.get(id); });
        settle(rows[r], want);
      }
    }
    // 6. the rows' depth, then the corners in the chosen direction
    const thick = rows.map((row) => Math.max(0, ...row.filter((id) => real.has(id)).map((id) => depth(byId.get(id)))));
    const at = [];
    thick.reduce((y, t, r) => { at[r] = y; return y + t + rankSep; }, 0);
    const minX = Math.min(...ids.map((id) => cx.get(id) - size.get(id) / 2)), total = at.length ? at[at.length - 1] + thick[thick.length - 1] : 0;
    const out = new Map();
    rows.forEach((row, r) => row.forEach((id) => {
      if (!real.has(id)) return;
      const n = byId.get(id);
      let b = cx.get(id) - size.get(id) / 2 - minX, d = at[r] + (thick[r] - depth(n)) / 2;
      if (dir === 'BT' || dir === 'RL') d = total - d - depth(n);
      out.set(id, across ? { x: Math.round(ORIGIN + d), y: Math.round(ORIGIN + b) } : { x: Math.round(ORIGIN + b), y: Math.round(ORIGIN + d) });
    }));
    return out;
  }

  /** Spots for new boxes: below (or after, in the drawing's direction) a box they are linked with, moved aside until
   * they overlap nothing; a box with no placed neighbour goes after the drawing. */
  function place(doc, ids, dir = 'TD') {
    const out = new Map(), newSet = new Set(ids), byId = new Map(doc.nodes.map((n) => [n.id, n]));
    const placed = doc.nodes.filter((n) => !newSet.has(n.id)).map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h }));
    const free = (r) => !placed.some((p) => r.x < p.x + p.w + 24 && p.x < r.x + r.w + 24 && r.y < p.y + p.h + 24 && p.y < r.y + r.h + 24);
    const step = { TD: [0, 1], BT: [0, -1], LR: [1, 0], RL: [-1, 0] }[dir] || [0, 1];
    for (const id of ids) {
      const n = byId.get(id);
      if (!n) continue;
      const parents = doc.edges.filter((e) => e.to === id).map((e) => e.from), children = doc.edges.filter((e) => e.from === id).map((e) => e.to);
      const nb = [...parents, ...children].map((x) => byId.get(x)).find((m) => m && m.id !== id && (!newSet.has(m.id) || out.has(m.id)));
      let x, y;
      if (nb) {
        const p = out.get(nb.id) || nb, back = parents.includes(nb.id) ? 1 : -1;   // a parent's box: after it; a child's: before it
        x = p.x + (nb.w - n.w) / 2 + step[0] * back * (Math.max(nb.w, n.w) + 70);
        y = p.y + (nb.h - n.h) / 2 + step[1] * back * (Math.max(nb.h, n.h) + 60);
      } else {
        const all = placed.length ? placed : [{ x: ORIGIN, y: ORIGIN, w: 0, h: 0 }];
        x = step[0] ? Math.max(...all.map((p) => p.x + p.w)) + 70 : Math.min(...all.map((p) => p.x));
        y = step[0] ? Math.min(...all.map((p) => p.y)) : Math.max(...all.map((p) => p.y + p.h)) + (placed.length ? 60 : 0);
      }
      const side = [step[1], step[0]];   // move across the direction of the drawing to find room
      let best = { x, y, w: n.w, h: n.h };
      for (let k = 1; k < 60 && !free(best); k++) {
        const o = Math.ceil(k / 2) * (k % 2 ? 1 : -1) * ((side[0] ? n.w : n.h) + 30);
        best = { x: x + side[0] * o, y: y + side[1] * o, w: n.w, h: n.h };
      }
      best.x = Math.round(best.x); best.y = Math.round(best.y);
      out.set(id, { x: best.x, y: best.y });
      placed.push(best);
    }
    return out;
  }
  return { layered, place };
});
