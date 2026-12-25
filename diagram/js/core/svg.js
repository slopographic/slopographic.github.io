/* Slop Diagram: the drawing as SVG. Pure, no DOM; a UMD module (window.SlopDiagram.svg). Needs geom.js, connect.js,
 * text.js and mermaid-write.js (ink: black or white text on a fill).
 *   outline(n) → [{ tag, attrs, deco }]   a shape's SVG elements: the outline first (filled), then lines drawn over it
 *       (deco: the cylinder's rim, the note's folded corner). The screen (js/render.js) and the export draw the same.
 *   textLines(n) → [{ x, y, s }]          the box's text lines, centred
 *   toSvg(doc, { background, padding, embed, title }) → text   a standalone SVG of the whole diagram in light colours
 *       (a box without colours is white with a dark outline); background null leaves it transparent. With embed (the
 *       default) the diagram's .json rides along in <metadata>, so Slop Diagram opens the SVG again as a diagram.
 *   readEmbedded(svgText) → the embedded diagram object, or null   size(doc) → the export's { x, y, w, h } */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geom.js'), require('./connect.js'), require('./text.js'), require('./mermaid-write.js'));
  else { const D = (root.SlopDiagram = root.SlopDiagram || {}); D.svg = factory(D.geom, D.connect, D.text, D.mermaidWrite); }
})(typeof window !== 'undefined' ? window : globalThis, function (G, C, T, W) {
  'use strict';
  const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  const NS = 'https://slopographic.com/ns/diagram';
  const LIGHT = { fill: '#ffffff', stroke: '#374151', text: '#111827', edge: '#4b5563', label: '#ffffff' };
  const r1 = (v) => Math.round(v * 10) / 10;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function outline(n) {
    const { x, y, w, h } = n;
    if (n.shape === 'rounded') return [{ tag: 'rect', attrs: { x, y, width: w, height: h, rx: Math.min(16, h / 2), ry: Math.min(16, h / 2) } }];
    if (n.shape === 'diamond') return [{ tag: 'polygon', attrs: { points: [[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]].map((p) => p.map(r1).join(',')).join(' ') } }];
    if (n.shape === 'circle') return [{ tag: 'ellipse', attrs: { cx: r1(x + w / 2), cy: r1(y + h / 2), rx: r1(w / 2), ry: r1(h / 2) } }];
    if (n.shape === 'cylinder') {
      const rx = r1(w / 2), ry = r1(G.lid(n) / 2);
      return [{ tag: 'path', attrs: { d: `M${x} ${r1(y + ry)}A${rx} ${ry} 0 0 1 ${x + w} ${r1(y + ry)}L${x + w} ${r1(y + h - ry)}A${rx} ${ry} 0 0 1 ${x} ${r1(y + h - ry)}Z` } },
        { tag: 'path', deco: true, attrs: { d: `M${x} ${r1(y + ry)}A${rx} ${ry} 0 0 0 ${x + w} ${r1(y + ry)}` } }];
    }
    if (n.shape === 'note') {
      const f = r1(Math.min(16, w / 4, h / 3));
      return [{ tag: 'path', attrs: { d: `M${x} ${y}H${r1(x + w - f)}L${x + w} ${r1(y + f)}V${y + h}H${x}Z` } },
        { tag: 'path', deco: true, attrs: { d: `M${r1(x + w - f)} ${y}V${r1(y + f)}H${x + w}` } }];
    }
    return [{ tag: 'rect', attrs: { x, y, width: w, height: h, rx: 3, ry: 3 } }];
  }
  function textLines(n) {
    const L = T.lines(n), x = r1(n.x + n.w / 2), top = L.cy - ((L.lines.length - 1) * L.lineH) / 2;
    return L.lines.map((s, i) => ({ x, y: r1(top + i * L.lineH), s }));
  }
  const attrs = (o) => Object.keys(o).map((k) => `${k}="${esc(o[k])}"`).join(' ');
  /** The rectangle of a link's label (its text on one or more lines). */
  function labelBox(e, at) {
    const ls = String(e.text).split('\n'), w = Math.max(...ls.map((l) => T.measure(l, 13))) + 12, h = ls.length * 13 * T.LINE + 6;
    return { x: at.x - w / 2, y: at.y - h / 2, w, h, lines: ls };
  }
  /** Everything the drawing covers: the boxes, the links and their labels. */
  function size(doc, geo = C.geometry(doc)) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    for (const n of doc.nodes) { add(n.x, n.y); add(n.x + n.w, n.y + n.h); }
    for (const e of doc.edges) {
      const g = geo.get(e.id);
      if (!g) continue;
      for (const p of g.pts) add(p.x, p.y);
      if (e.text) { const b = labelBox(e, g.label); add(b.x, b.y); add(b.x + b.w, b.y + b.h); }
    }
    if (x0 === Infinity) return { x: 0, y: 0, w: 0, h: 0 };
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function edgeSvg(e, g, P) {
    const col = e.color || P.edge, out = [];
    const dash = e.line === 'dashed' ? ' stroke-dasharray="7 5"' : '';
    out.push(`<path d="${g.d}" fill="none" stroke="${col}" stroke-width="${e.line === 'thick' ? 3.2 : 1.6}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`);
    for (const a of g.arrows) out.push(`<polygon points="${C.arrowPoints(a, e.line === 'thick' ? 13 : 11)}" fill="${col}"/>`);
    if (e.text) {
      const b = labelBox(e, g.label), top = g.label.y - ((b.lines.length - 1) * 13 * T.LINE) / 2;
      out.push(`<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" rx="4" fill="${P.label}" fill-opacity="0.92"/>`);
      out.push(`<text font-size="13" fill="${P.text}" text-anchor="middle" dominant-baseline="central">${b.lines.map((l, i) => `<tspan x="${r1(g.label.x)}" y="${r1(top + i * 13 * T.LINE)}">${esc(l)}</tspan>`).join('')}</text>`);
    }
    return out.join('');
  }
  function nodeSvg(n, P) {
    const fill = n.fill || P.fill, stroke = n.stroke || P.stroke, ink = n.fill ? W.ink(n.fill) : P.text;
    const parts = outline(n).map((p) => `<${p.tag} ${attrs(p.attrs)} fill="${p.deco ? 'none' : fill}" stroke="${stroke}" stroke-width="1.6"/>`);
    if (n.text) parts.push(`<text font-size="${T.SIZE}" fill="${ink}" text-anchor="middle" dominant-baseline="central">${textLines(n).map((l) => `<tspan x="${l.x}" y="${l.y}">${esc(l.s)}</tspan>`).join('')}</text>`);
    return '<g>' + parts.join('') + '</g>';
  }
  /** JSON that is also plain XML text: < > & as \u escapes (only strings hold them, so it stays the same JSON). */
  const xmlJson = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
  function toSvg(doc, opts = {}) {
    const P = Object.assign({}, LIGHT, opts.palette || {}), pad = opts.padding == null ? 24 : opts.padding;
    const geo = C.geometry(doc), b = size(doc, geo), x = r1(b.x - pad), y = r1(b.y - pad), w = Math.ceil(b.w + 2 * pad), h = Math.ceil(b.h + 2 * pad);
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}" font-family="${esc(FONT)}">`];
    out.push(`<title>${esc(opts.title || doc.title || 'Diagram')}</title>`);
    if (opts.embed !== false) out.push(`<metadata><slop-diagram xmlns="${NS}">${xmlJson({ format: 'slop-diagram', version: 1, title: doc.title, direction: doc.direction, nodes: doc.nodes, edges: doc.edges })}</slop-diagram></metadata>`);
    if (opts.background !== null) out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${opts.background || '#ffffff'}"/>`);
    for (const e of doc.edges) { const g = geo.get(e.id); if (g) out.push(edgeSvg(e, g, P)); }
    for (const n of doc.nodes) out.push(nodeSvg(n, P));
    out.push('</svg>');
    return out.join('\n') + '\n';
  }
  function readEmbedded(text) {
    const m = /<slop-diagram\b[^>]*>([\s\S]*?)<\/slop-diagram>/.exec(String(text));
    if (!m) return null;
    try { return JSON.parse(m[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')); } catch (e) { return null; }
  }
  return { FONT, LIGHT, outline, textLines, labelBox, size, toSvg, readEmbedded, esc };
});
