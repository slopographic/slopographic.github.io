/* Slop Diagram: what can be done to the diagram, each one undo step. The toolbar, the panel, the right-click menus, the
 * keys, Ctrl+K and the assistant all call these. Classic script.
 *   add(shape, { at, from, text })  a box: at a point, else beside the selected box and linked from it, else in the middle
 *   addNext(dir)                    a linked box beside the selected one (Alt+arrow keys); the same shape, a box after a decision
 *   remove()  duplicate()  copy()  cut()  paste()  selectAll()  nudge(dx, dy)  toFront()  toBack()
 *   align(how)  distribute(axis)  connect() (the selected boxes in the order they were selected)  reverse()
 *   setNodes(patch, tag)  setEdges(patch, tag)   the selected boxes' or links' shape, text, fill, stroke / line, head, route, color
 *   tidy(dir)  fresh()  example(id) */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, M = D.model, G = D.geom, S = () => g.DG.state, V = () => g.DG.view;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let clip = null;
  const snap = (v) => (S().ui().snap ? G.snap(v, S().ui().grid) : Math.round(v));
  const STEP = { TD: [0, 1], BT: [0, -1], LR: [1, 0], RL: [-1, 0] };
  const overlaps = (doc, r, skip) => doc.nodes.some((n) => n.id !== skip && r.x < n.x + n.w + 16 && n.x < r.x + r.w + 16 && r.y < n.y + n.h + 16 && n.y < r.y + r.h + 16);
  /** A free spot for a w × h box near a centre, moving along dir (and then aside) until nothing is in the way. */
  function spot(doc, cx, cy, w, h, dir) {
    const [sx, sy] = dir || [0, 1];
    for (let k = 0; k < 40; k++) {
      const along = Math.floor(k / 5), aside = [0, 1, -1, 2, -2][k % 5];
      const x = snap(cx - w / 2 + sx * along * (w + 40) + sy * aside * (w + 40)), y = snap(cy - h / 2 + sy * along * (h + 40) + sx * aside * (h + 40));
      if (!overlaps(doc, { x, y, w, h })) return { x, y };
    }
    return { x: snap(cx - w / 2), y: snap(cy - h / 2) };
  }
  function show(id) { S().select(id); const n = M.nodeById(S().doc(), id); if (n) V().reveal(n); }

  function add(shape, opts = {}) {
    const doc = S().doc(), [w, h] = M.SIZE[shape] || M.SIZE.box;
    const one = S().nodes().length === 1 && !S().edges().length ? S().nodes()[0] : null, from = opts.from === undefined ? one : opts.from;
    let p;
    if (opts.at) p = { x: snap(opts.at.x - w / 2), y: snap(opts.at.y - h / 2) };
    else if (from) { const st = STEP[doc.direction] || STEP.TD, c = G.center(from); p = spot(doc, c.x + st[0] * (from.w / 2 + 80 + w / 2), c.y + st[1] * (from.h / 2 + 70 + h / 2), w, h, st); }
    else { const c = V().middle(); p = spot(doc, c.x, c.y, w, h, [1, 0]); }
    const id = S().commit(t('diagram.undo.add'), (d) => {
      const n = M.addNode(d, { shape, x: p.x, y: p.y, w, h, text: opts.text || '' });
      if (from) M.addEdge(d, from.id, n.id);
      return n.id;
    });
    show(id);
    return id;
  }
  function addNext(dir) {
    const one = S().nodes().length === 1 ? S().nodes()[0] : null;
    if (!one) return null;
    const v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir], doc = S().doc();
    const shape = one.shape === 'diamond' || one.shape === 'circle' ? 'box' : one.shape, [w, h] = M.SIZE[shape], c = G.center(one);
    const p = spot(doc, c.x + v[0] * (one.w / 2 + 80 + w / 2), c.y + v[1] * (one.h / 2 + 70 + h / 2), w, h, v);
    const id = S().commit(t('diagram.undo.add'), (d) => { const n = M.addNode(d, { shape, x: p.x, y: p.y, w, h }); M.addEdge(d, one.id, n.id); return n.id; });
    show(id);
    return id;
  }
  function remove() {
    const ids = S().selected();
    if (!ids.length) return 0;
    const r = S().commit(t('diagram.undo.delete'), (d) => M.remove(d, ids));
    S().clearSel();
    return r.nodes + r.edges;
  }
  /** The selected boxes and the links between them (a link alone when only links are selected). */
  function picked() {
    const doc = S().doc(), ids = new Set(S().nodes().map((n) => n.id));
    return { nodes: M.clone(S().nodes()), edges: M.clone(doc.edges.filter((e) => ids.has(e.from) && ids.has(e.to))) };
  }
  function paste(from = clip, dx = 40, dy = 40) {
    if (!from || !from.nodes.length) return [];
    const ids = S().commit(t('diagram.undo.paste'), (d) => {
      const map = new Map(), out = [];
      for (const n of from.nodes) { const c = M.addNode(d, Object.assign({}, n, { id: null, key: null, x: n.x + dx, y: n.y + dy })); map.set(n.id, c.id); out.push(c.id); }
      for (const e of from.edges) { const c = M.addEdge(d, map.get(e.from), map.get(e.to), Object.assign({}, e, { id: null })); if (c) out.push(c.id); }
      return out;
    });
    S().select(ids);
    if (from === clip) clip = { nodes: clip.nodes.map((n) => Object.assign({}, n, { x: n.x + dx, y: n.y + dy })), edges: clip.edges };   // the next paste lands further on
    return ids;
  }
  const copy = () => { const p = picked(); if (p.nodes.length) clip = p; return p.nodes.length; };
  const cut = () => { const n = copy(); if (n) { S().commit(t('diagram.undo.cut'), (d) => M.remove(d, S().selected())); S().clearSel(); } return n; };
  const duplicate = () => paste(picked(), S().ui().grid || 20, S().ui().grid || 20);
  const selectAll = () => S().select(S().doc().nodes.map((n) => n.id).concat(S().doc().edges.map((e) => e.id)));
  function nudge(dx, dy) {
    const ids = new Set(S().nodes().map((n) => n.id));
    if (!ids.size) return;
    S().commit(t('diagram.undo.move'), (d) => { for (const n of d.nodes) if (ids.has(n.id)) { n.x += dx; n.y += dy; } }, { tag: 'nudge' });
    V().reveal(M.bounds(S().nodes()));
  }
  function moveTo(map, label) {
    if (!map.size) return 0;
    S().commit(label, (d) => { for (const n of d.nodes) { const p = map.get(n.id); if (p) { n.x = p.x; n.y = p.y; } } });
    return map.size;
  }
  const align = (how) => moveTo(G.align(S().nodes(), how), t('diagram.undo.align'));
  const distribute = (axis) => moveTo(G.distribute(S().nodes(), axis), t('diagram.undo.distribute'));
  function order(front) {
    const ids = new Set(S().nodes().map((n) => n.id));
    if (!ids.size) return;
    S().commit(t(front ? 'diagram.undo.front' : 'diagram.undo.back'), (d) => {
      const a = d.nodes.filter((n) => ids.has(n.id)), b = d.nodes.filter((n) => !ids.has(n.id));
      d.nodes = front ? b.concat(a) : a.concat(b);
    });
  }
  function connect() {
    const list = S().selected().map((id) => M.nodeById(S().doc(), id)).filter(Boolean);
    if (list.length < 2) return 0;
    S().commit(t('diagram.undo.connect'), (d) => { for (let i = 1; i < list.length; i++) M.addEdge(d, list[i - 1].id, list[i].id); });
    return list.length - 1;
  }
  function setNodes(patch, tag) {
    const ids = new Set(S().nodes().map((n) => n.id));
    if (!ids.size) return;
    S().commit(t('diagram.undo.change'), (d) => {
      for (const n of d.nodes) {
        if (!ids.has(n.id)) continue;
        if (patch.shape && patch.shape !== n.shape) { const [w, h] = D.text.fitSize(patch.shape, n.text); const c = G.center(n); n.shape = patch.shape; n.w = w; n.h = h; n.x = Math.round(c.x - w / 2); n.y = Math.round(c.y - h / 2); }
        for (const k of ['text', 'fill', 'stroke']) if (k in patch) n[k] = k === 'text' ? String(patch[k]).slice(0, M.LIMITS.text) : M.colour(patch[k]);
        for (const k of ['w', 'h']) if (k in patch) n[k] = Math.max(M.LIMITS.min, Math.min(M.LIMITS.max, Math.round(+patch[k] || n[k])));
      }
    }, { tag });
  }
  function setEdges(patch, tag) {
    const ids = new Set(S().edges().map((e) => e.id));
    if (!ids.size) return;
    S().commit(t('diagram.undo.change'), (d) => {
      for (const e of d.edges) {
        if (!ids.has(e.id)) continue;
        if (patch.line && M.LINES.includes(patch.line)) e.line = patch.line;
        if (patch.head && M.HEADS.includes(patch.head)) e.head = patch.head;
        if (patch.route && M.ROUTES.includes(patch.route)) e.route = patch.route;
        if ('color' in patch) e.color = M.colour(patch.color);
        if ('text' in patch) e.text = String(patch.text).slice(0, M.LIMITS.text);
      }
    }, { tag });
  }
  function reverse() {
    const ids = new Set(S().edges().map((e) => e.id));
    if (!ids.size) return;
    S().commit(t('diagram.undo.reverse'), (d) => { for (const e of d.edges) if (ids.has(e.id)) { [e.from, e.to] = [e.to, e.from]; [e.fromSide, e.toSide] = [e.toSide, e.fromSide]; } });
  }
  function tidy(dir) {
    const doc = S().doc();
    if (!doc.nodes.length) return false;
    S().replace(D.sync.tidy(doc, dir || doc.direction), t('diagram.undo.tidy'), { keepSel: true });
    V().fit();
    return true;
  }
  const fresh = () => { const r = S().replace(M.empty(t('diagram.app.untitled')), t('diagram.undo.new')); V().fit(); return r; };
  function example(id) {
    const ex = D.examples.find((x) => x.id === id) || D.examples[0], r = D.sync.fromText(ex.text, null);
    r.doc.title = t('diagram.ex.' + ex.id);
    S().replace(r.doc, t('diagram.undo.example'));
    V().fit();
    return r.doc;
  }
  g.DG.ops = { add, addNext, remove, copy, cut, paste, duplicate, selectAll, nudge, align, distribute, toFront: () => order(true), toBack: () => order(false),
    connect, setNodes, setEdges, reverse, tidy, fresh, example, hasClip: () => !!(clip && clip.nodes.length) };
})(window);
