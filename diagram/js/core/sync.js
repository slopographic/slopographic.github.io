/* Slop Diagram: the text mode's other half, Mermaid text to a drawing that keeps what was already drawn. Pure, no DOM;
 * a UMD module (window.SlopDiagram.sync). Needs model.js, text.js, layout.js, mermaid-parse.js.
 *   apply(parsed, prev, { relayout }) → { doc, added }   the boxes of the text, by name: a box the drawing already has keeps
 *       its id, place and size (it grows when its new text needs more room; a new shape gets the shape's size); a new box
 *       is placed beside the boxes it links to (layout.place); the links keep their route and pinned sides. Everything is
 *       laid out afresh (layout.layered) when all boxes are new, the direction changed, or relayout is asked.
 *   fromText(text, prev) → { doc, errors, warnings }   parse, then apply when there is no error (doc null otherwise)
 *   tidy(doc, dir) → doc   the same boxes and links laid out afresh in a direction */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./model.js'), require('./text.js'), require('./layout.js'), require('./mermaid-parse.js'));
  else { const D = (root.SlopDiagram = root.SlopDiagram || {}); D.sync = factory(D.model, D.text, D.layout, D.mermaidParse); }
})(typeof window !== 'undefined' ? window : globalThis, function (M, T, L, P) {
  'use strict';
  function tidy(doc, dir = doc.direction) {
    const out = M.clone(doc);
    out.direction = dir;
    const at = L.layered(out.nodes, out.edges, dir);
    for (const n of out.nodes) { const p = at.get(n.id); if (p) { n.x = p.x; n.y = p.y; } }
    return out;
  }
  function apply(parsed, prev, opts = {}) {
    const doc = M.empty(prev ? prev.title : parsed.title || 'Untitled diagram');
    if (!prev && parsed.title) doc.title = String(parsed.title).slice(0, M.LIMITS.title);
    doc.direction = parsed.direction || 'TD';
    const old = new Map(prev ? prev.nodes.map((n) => [n.key, n]) : []), fresh = [];
    for (const p of parsed.nodes) {
      const o = old.get(p.key), [fw, fh] = T.fitSize(p.shape, p.text);
      if (o) {
        const same = o.shape === p.shape;
        M.addNode(doc, { id: o.id, key: p.key, shape: p.shape, x: o.x, y: o.y, w: same ? Math.max(o.w, o.text === p.text ? 0 : fw) : fw,
          h: same ? Math.max(o.h, o.text === p.text ? 0 : fh) : fh, text: p.text, fill: p.fill, stroke: p.stroke });
      } else {
        fresh.push(M.addNode(doc, { key: p.key, shape: p.shape, w: fw, h: fh, text: p.text, fill: p.fill, stroke: p.stroke }).id);
      }
    }
    const idOf = new Map(doc.nodes.map((n) => [n.key, n.id])), was = new Map();
    if (prev) {
      const keyOf = new Map(prev.nodes.map((n) => [n.id, n.key]));
      for (const e of prev.edges) { const k = keyOf.get(e.from) + '>' + keyOf.get(e.to); if (!was.has(k)) was.set(k, []); was.get(k).push(e); }
    }
    for (const pe of parsed.edges) {
      const reuse = (was.get(pe.from + '>' + pe.to) || []).shift() || {};
      M.addEdge(doc, idOf.get(pe.from), idOf.get(pe.to), { id: reuse.id, text: pe.text, line: pe.line, head: pe.head, color: pe.color,
        route: reuse.route, fromSide: reuse.fromSide, toSide: reuse.toSide });
    }
    const all = fresh.length === doc.nodes.length || opts.relayout || (prev && prev.direction !== doc.direction && prev.nodes.length);
    const at = all ? L.layered(doc.nodes, doc.edges, doc.direction) : fresh.length ? L.place(doc, fresh, doc.direction) : new Map();
    for (const n of doc.nodes) { const p = at.get(n.id); if (p) { n.x = p.x; n.y = p.y; } }
    return { doc, added: fresh.length };
  }
  function fromText(text, prev, opts) {
    const parsed = P.parse(text);
    if (parsed.errors.length) return { doc: null, errors: parsed.errors, warnings: parsed.warnings };
    return { doc: apply(parsed, prev, opts).doc, errors: [], warnings: parsed.warnings };
  }
  return { apply, fromText, tidy };
});
