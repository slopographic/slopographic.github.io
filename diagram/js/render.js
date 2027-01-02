/* Slop Diagram: drawing the diagram on the page. The boxes and links are SVG in the world group (js/view.js moves and
 * scales it), drawn from the same outlines as the export (core/svg.js), with the theme's colours (css/canvas.css: a box
 * without colours of its own follows the theme). Over them, the overlay: the selection, the corner handles that resize a
 * box, the four connection points that start a link, a selected link's two ends (drag them to another box), the box
 * selection's rectangle and a link being drawn. Every handle keeps its size on screen at any zoom.
 *   DG.render.mount(svg)   draw() (now) / schedule() (once the current changes are made)   overlay()   geo() → the links' geometry (core/connect.js)
 *   set({ hover, marquee, ghost, target })   what the pointer shows: a box under it, the selection rectangle, a link being
 *   drawn ({ from, to } points) and the box it would join. Classic script. */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, S = () => g.DG.state, V = () => g.DG.view;
  const esc = (s) => D.svg.esc(s);
  const r1 = (v) => Math.round(v * 10) / 10;
  let edgesG = null, nodesG = null, overG = null, geo = new Map(), pending = false, full = false, only = null;
  const cache = new Map(), shown = { hover: null, marquee: null, ghost: null, target: null };
  const coarse = () => g.matchMedia && g.matchMedia('(pointer: coarse)').matches;
  const editing = (id) => (g.DG.edit && g.DG.edit.current() === id ? ' is-editing' : '');
  const attrs = (o) => Object.keys(o).map((k) => `${k}="${esc(o[k])}"`).join(' ');

  function nodeHtml(n) {
    const css = (n.fill ? `--dg-fill:${n.fill};--dg-ink:${D.mermaidWrite.ink(n.fill)};` : '') + (n.stroke ? `--dg-line:${n.stroke};` : '');
    const parts = D.svg.outline(n).map((p) => `<${p.tag} class="${p.deco ? 'dg-deco' : 'dg-shape'}" ${attrs(p.attrs)}/>`);
    if (n.text) parts.push(`<text class="dg-label">${D.svg.textLines(n).map((l) => `<tspan x="${l.x}" y="${l.y}">${esc(l.s)}</tspan>`).join('')}</text>`);
    return `<g class="dg-node${S().isSel(n.id) ? ' is-sel' : ''}${editing(n.id)}" data-node="${esc(n.id)}" data-shape="${n.shape}"${css ? ` style="${css}"` : ''}>${parts.join('')}</g>`;
  }
  function edgeHtml(e, m) {
    const out = [`<g class="dg-edge${S().isSel(e.id) ? ' is-sel' : ''}${editing(e.id)}" data-edge="${esc(e.id)}" data-line="${e.line}"${e.color ? ` style="--dg-edge:${e.color}"` : ''}>`,
      `<path class="dg-hit" d="${m.d}"/>`, `<path class="dg-line" d="${m.d}"/>`];
    for (const a of m.arrows) out.push(`<polygon class="dg-arrow" points="${D.connect.arrowPoints(a, e.line === 'thick' ? 13 : 11)}"/>`);
    if (e.text) {
      const b = D.svg.labelBox(e, m.label), lh = 13 * D.text.LINE, top = m.label.y - ((b.lines.length - 1) * lh) / 2;
      out.push(`<rect class="dg-lbg" x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" rx="4"/>`,
        `<text class="dg-elabel">${b.lines.map((l, i) => `<tspan x="${r1(m.label.x)}" y="${r1(top + i * lh)}">${esc(l)}</tspan>`).join('')}</text>`);
    }
    out.push('</g>');
    return out.join('');
  }
  /** Draws everything now. only: the ids of the links to route again (a drag); the others keep their last route. */
  function draw(opts = {}) {
    pending = false; full = false; only = null;
    if (!nodesG) return;
    const doc = S().doc();
    geo = D.connect.geometry(doc, { cache, only: opts.only || null, prev: geo });
    edgesG.innerHTML = doc.edges.map((e) => (geo.has(e.id) ? edgeHtml(e, geo.get(e.id)) : '')).join('');
    nodesG.innerHTML = doc.nodes.map(nodeHtml).join('');
    overlay();
  }
  function schedule(opts = {}) {
    if (!opts.only) full = true; else only = [...(only || []), ...opts.only];
    if (pending) return;
    pending = true;   // once, after the current task's changes (not a frame: a hidden page gets no frames)
    queueMicrotask(() => { if (pending) draw({ only: full ? null : only }); });
  }
  function handle(cls, x, y, r, data) {
    return `<circle class="${cls}" cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" ${Object.keys(data).map((k) => `data-${k}="${esc(data[k])}"`).join(' ')}/>`;
  }
  function overlay() {
    if (!overG) return;
    const doc = S().doc(), z = V().zoom(), big = coarse(), out = [], sel = S().nodes(), es = S().edges(), dragging = S().dragging();
    const hr = (big ? 9 : 5) / z, pr = (big ? 9 : 5.5) / z;
    for (const n of sel) out.push(`<rect class="dg-selbox" x="${r1(n.x - 4 / z)}" y="${r1(n.y - 4 / z)}" width="${r1(n.w + 8 / z)}" height="${r1(n.h + 8 / z)}" rx="${r1(4 / z)}" style="stroke-width:${r1(1.5 / z)}"/>`);
    const one = sel.length === 1 && !es.length ? sel[0] : null;
    const portsOf = (n) => D.model.SIDES.map((sd) => { const p = D.geom.portPoint(n, sd, 0.5), [nx, ny] = D.geom.NORMAL[sd]; return handle('dg-port', p.x + nx * 10 / z, p.y + ny * 10 / z, pr, { port: sd, node: n.id }); });
    if (one && !dragging) {
      for (const [h, x, y] of [['nw', one.x, one.y], ['ne', one.x + one.w, one.y], ['sw', one.x, one.y + one.h], ['se', one.x + one.w, one.y + one.h]])
        out.push(`<rect class="dg-handle dg-h-${h}" data-h="${h}" data-node="${esc(one.id)}" x="${r1(x - hr)}" y="${r1(y - hr)}" width="${r1(2 * hr)}" height="${r1(2 * hr)}" rx="${r1(1.5 / z)}" style="stroke-width:${r1(1.2 / z)}"/>`);
      out.push(...portsOf(one));
    }
    const hov = shown.hover && !dragging ? D.model.nodeById(doc, shown.hover) : null;
    if (hov && hov !== one) out.push(...portsOf(hov));
    if (es.length === 1 && !sel.length && geo.has(es[0].id) && !dragging) {
      const m = geo.get(es[0].id);
      out.push(handle('dg-end', m.pts[0].x, m.pts[0].y, hr * 1.1, { end: 'from', edge: es[0].id }), handle('dg-end', m.pts[m.pts.length - 1].x, m.pts[m.pts.length - 1].y, hr * 1.1, { end: 'to', edge: es[0].id }));
    }
    const tg = shown.target && D.model.nodeById(doc, shown.target);
    if (tg) out.push(`<rect class="dg-target" x="${r1(tg.x - 6 / z)}" y="${r1(tg.y - 6 / z)}" width="${r1(tg.w + 12 / z)}" height="${r1(tg.h + 12 / z)}" rx="${r1(6 / z)}" style="stroke-width:${r1(2 / z)}"/>`);
    if (shown.ghost) out.push(`<path class="dg-ghost" d="M${r1(shown.ghost.from.x)} ${r1(shown.ghost.from.y)}L${r1(shown.ghost.to.x)} ${r1(shown.ghost.to.y)}" style="stroke-width:${r1(1.6 / z)};stroke-dasharray:${r1(6 / z)} ${r1(4 / z)}"/>`);
    const mq = shown.marquee;
    if (mq) out.push(`<rect class="dg-marquee" x="${r1(mq.x)}" y="${r1(mq.y)}" width="${r1(mq.w)}" height="${r1(mq.h)}" style="stroke-width:${r1(1 / z)}"/>`);
    overG.innerHTML = out.join('');
  }
  /** The selection's marks on what is drawn, without drawing it again (a double click needs the same elements). */
  function marks() {
    if (!nodesG) return;
    for (const el of nodesG.children) el.classList.toggle('is-sel', S().isSel(el.dataset.node));
    for (const el of edgesG.children) el.classList.toggle('is-sel', S().isSel(el.dataset.edge));
    overlay();
  }
  function set(patch) {
    let any = false;
    for (const k of Object.keys(patch)) if (shown[k] !== patch[k]) { shown[k] = patch[k]; any = true; }
    if (any) overlay();
  }
  function mount(svg) {
    svg.innerHTML = '<g id="dg-world"><g class="dg-edges"></g><g class="dg-nodes"></g><g class="dg-over"></g></g>';
    edgesG = svg.querySelector('.dg-edges'); nodesG = svg.querySelector('.dg-nodes'); overG = svg.querySelector('.dg-over');
    return svg.querySelector('#dg-world');
  }
  g.DG.render = { mount, draw, schedule, overlay, marks, set, geo: () => geo, shown: () => shown };
})(window);
