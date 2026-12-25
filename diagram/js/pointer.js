/* Slop Diagram: the mouse, a finger and a pen on the canvas (pointer events only; the stage is a touch surface whose two
 * fingers pinch and pan through SlopTouch's hooks, shared/input).
 *   a box             click selects it (Shift, Ctrl or ⌘ adds or removes it); drag moves the selection (snapped to the
 *                     grid unless Alt is held); double click edits its text
 *   a corner handle   resizes the box          a connection point   drag to another box links them (onto one of its
 *                     points pins both sides); drop it on the canvas for a new linked box; a click adds one that way
 *   a link            click selects it; drag one of its ends to another box to move that end; double click edits its text
 *   the canvas        drag draws a box selection (Shift adds to it); a finger, the middle button or Space + drag pans;
 *                     double click adds a box there; the wheel pans, Ctrl + wheel (and a pinch) zooms at the pointer
 * DG.pointer.mount(stage)   space(on)   Classic script. */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, M = D.model, G = D.geom, S = () => g.DG.state, V = () => g.DG.view, R = () => g.DG.render;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let stage = null, gest = null, spaceDown = false;
  const SIDE_DIR = { top: 'up', bottom: 'down', left: 'left', right: 'right' };
  const finger = (e) => e.pointerType === 'touch';
  const hitOf = (el) => {
    const h = el && el.closest ? el.closest('[data-h],[data-port],[data-end],[data-node],[data-edge]') : null;
    if (!h) return { kind: 'empty' };
    const d = h.dataset;
    if (d.h) return { kind: 'handle', id: d.node, h: d.h };
    if (d.port) return { kind: 'port', id: d.node, side: d.port };
    if (d.end) return { kind: 'end', id: d.edge, end: d.end };
    if (d.node) return { kind: 'node', id: d.node };
    return { kind: 'edge', id: d.edge };
  };
  /** The box (and its connection point) under a screen point, other than skip. */
  function nodeAt(x, y, skip) {
    for (const el of document.elementsFromPoint(x, y)) {
      const h = hitOf(el);
      if ((h.kind === 'node' || h.kind === 'port') && h.id !== skip) return { id: h.id, side: h.kind === 'port' ? h.side : null };
    }
    return null;
  }
  const snapOn = (e) => S().ui().snap && !e.altKey;
  const sn = (v, e) => (snapOn(e) ? G.snap(v, S().ui().grid) : Math.round(v));

  function down(e) {
    if (gest || !e.isPrimary || (e.target.closest && e.target.closest('.dg-empty-card, .dg-inline'))) return;
    const pan = e.button === 1 || (e.button === 0 && spaceDown);
    if (e.button !== 0 && !pan) return;
    if (g.DG.edit && g.DG.edit.isOpen()) g.DG.edit.commit();
    stage.focus({ preventScroll: true });
    const h = pan ? { kind: 'pan' } : hitOf(e.target), p = V().toWorld(e.clientX, e.clientY), doc = S().doc();
    const add = e.shiftKey || e.ctrlKey || e.metaKey;
    gest = Object.assign({ pid: e.pointerId, start: p, c0: { x: e.clientX, y: e.clientY }, last: { x: e.clientX, y: e.clientY }, moved: false, add }, h);
    if (h.kind === 'empty' && finger(e)) gest.kind = 'pan';
    if (h.kind === 'node') {
      if (add) { if (S().isSel(h.id)) gest.toggleUp = true; else S().select(h.id, { add: true }); }
      else if (!S().isSel(h.id)) S().select(h.id);
      gest.orig = new Map(S().nodes().map((n) => [n.id, { x: n.x, y: n.y }]));
      gest.lead = h.id;
    } else if (h.kind === 'edge') {
      S().select(h.id, add ? { toggle: true } : {});
    } else if (h.kind === 'handle') {
      const n = M.nodeById(doc, h.id);
      gest.rect = { x: n.x, y: n.y, w: n.w, h: n.h };
    } else if (h.kind === 'port') {
      const n = M.nodeById(doc, h.id);
      gest.from = G.portPoint(n, h.side, 0.5);
    } else if (h.kind === 'end') {
      const m = R().geo().get(h.id);
      if (!m) { gest = null; return; }
      gest.from = h.end === 'from' ? m.pts[m.pts.length - 1] : m.pts[0];
    } else if (h.kind === 'empty') {
      gest.base = add ? S().selected() : [];
    }
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
    e.preventDefault();
  }
  /** Pans a little when a drag nears the stage's edge, so a box can be taken beyond what is in view. */
  function edgePan(e) {
    const r = stage.getBoundingClientRect(), m = 28, k = 12;
    const dx = e.clientX < r.left + m ? k : e.clientX > r.right - m ? -k : 0, dy = e.clientY < r.top + m ? k : e.clientY > r.bottom - m ? -k : 0;
    if (dx || dy) V().panBy(dx, dy);
  }
  function move(e) {
    if (!gest) {
      if (e.pointerType === 'mouse' && !e.buttons) { const h = hitOf(e.target); R().set({ hover: h.kind === 'node' || h.kind === 'port' || h.kind === 'handle' ? h.id : null }); }
      return;
    }
    if (e.pointerId !== gest.pid) return;
    if (!gest.moved && Math.hypot(e.clientX - gest.c0.x, e.clientY - gest.c0.y) < (finger(e) ? 8 : 3)) return;
    if (!gest.moved) {
      gest.moved = true;
      if (gest.kind === 'node') S().begin(t('diagram.undo.move'));
      if (gest.kind === 'handle') S().begin(t('diagram.undo.resize'));
    }
    if (gest.kind === 'pan') { V().panBy(e.clientX - gest.last.x, e.clientY - gest.last.y); gest.last = { x: e.clientX, y: e.clientY }; return; }
    if (gest.kind !== 'edge') edgePan(e);
    const p = V().toWorld(e.clientX, e.clientY), dx = p.x - gest.start.x, dy = p.y - gest.start.y;
    if (gest.kind === 'node') {
      const lead = gest.orig.get(gest.lead), mx = sn(lead.x + dx, e) - lead.x, my = sn(lead.y + dy, e) - lead.y;
      S().preview((d) => { for (const n of d.nodes) { const o = gest.orig.get(n.id); if (o) { n.x = o.x + mx; n.y = o.y + my; } } });
    } else if (gest.kind === 'handle') {
      const r = gest.rect, west = gest.h.includes('w'), north = gest.h.includes('n'), min = M.LIMITS.min;
      let x0 = west ? sn(r.x + dx, e) : r.x, x1 = west ? r.x + r.w : sn(r.x + r.w + dx, e);
      let y0 = north ? sn(r.y + dy, e) : r.y, y1 = north ? r.y + r.h : sn(r.y + r.h + dy, e);
      if (x1 - x0 < min) { if (west) x0 = x1 - min; else x1 = x0 + min; }
      if (y1 - y0 < min) { if (north) y0 = y1 - min; else y1 = y0 + min; }
      if (e.shiftKey && gest.rect.w && gest.rect.h) {   // Shift keeps the proportions
        const k = Math.max((x1 - x0) / r.w, (y1 - y0) / r.h), w = Math.round(r.w * k), h = Math.round(r.h * k);
        if (west) x0 = x1 - w; else x1 = x0 + w;
        if (north) y0 = y1 - h; else y1 = y0 + h;
      }
      S().preview((d) => { const n = M.nodeById(d, gest.id); Object.assign(n, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }); });
    } else if (gest.kind === 'port' || gest.kind === 'end') {
      const skip = gest.kind === 'port' ? gest.id : null, tg = nodeAt(e.clientX, e.clientY, skip);
      gest.target = tg;
      R().set({ ghost: { from: gest.from, to: p }, target: tg ? tg.id : null });
    } else if (gest.kind === 'empty') {
      const r = { x: Math.min(p.x, gest.start.x), y: Math.min(p.y, gest.start.y), w: Math.abs(dx), h: Math.abs(dy) };
      const hits = S().doc().nodes.filter((n) => G.intersects(r, n)).map((n) => n.id), set = new Set(hits);
      const links = S().doc().edges.filter((ed) => set.has(ed.from) && set.has(ed.to)).map((ed) => ed.id);
      S().select([...gest.base, ...hits, ...links]);
      R().set({ marquee: r });
    }
  }
  function up(e) {
    if (!gest || e.pointerId !== gest.pid) return;
    const k = gest, doc = S().doc();
    gest = null;
    const p = V().toWorld(e.clientX, e.clientY);
    if (k.kind === 'node') {
      if (!k.moved && k.toggleUp) S().select(k.id, { toggle: true });
      else if (!k.moved && !k.add && S().selected().length > 1) S().select(k.id);
      S().end();
    } else if (k.kind === 'handle') S().end();
    else if (k.kind === 'port') {
      R().set({ ghost: null, target: null });
      if (!k.moved) { S().select(k.id); g.DG.ops.addNext(SIDE_DIR[k.side]); }
      else if (k.target) {
        const pin = k.target.side ? { fromSide: k.side, toSide: k.target.side } : {};
        S().commit(t('diagram.undo.connect'), (d) => M.addEdge(d, k.id, k.target.id, pin));
        S().select(k.target.id);
      } else {
        const src = M.nodeById(doc, k.id), shape = src.shape === 'diamond' || src.shape === 'circle' ? 'box' : src.shape;
        g.DG.ops.add(shape, { at: p, from: src });
      }
    } else if (k.kind === 'end') {
      R().set({ ghost: null, target: null });
      const ed = M.edgeById(doc, k.id);
      if (k.target && ed) {
        S().commit(t('diagram.undo.connect'), (d) => {
          const x = M.edgeById(d, k.id);
          if (k.end === 'from') { x.from = k.target.id; x.fromSide = k.target.side; } else { x.to = k.target.id; x.toSide = k.target.side; }
        });
      }
    } else if (k.kind === 'empty') {
      R().set({ marquee: null });
      if (!k.moved && !k.add) S().clearSel();
    } else if (k.kind === 'pan' && !k.moved && finger(e)) S().clearSel();
    R().schedule();
  }
  function cancel(e) {
    if (!gest || e.pointerId !== gest.pid) return;
    const k = gest;
    gest = null;
    if ((k.kind === 'node' || k.kind === 'handle') && k.moved) S().cancel();
    R().set({ ghost: null, target: null, marquee: null });
    R().schedule();
  }
  /** What is under a screen point: a click's target can be the stage itself (the pointer was captured by it). */
  function hitAt(x, y) {
    for (const el of document.elementsFromPoint(x, y)) { const h = hitOf(el); if (h.kind !== 'empty') return h; if (el === stage) break; }
    return { kind: 'empty' };
  }
  function dbl(e) {
    if (e.target.closest && e.target.closest('.dg-empty-card, .dg-inline')) return;
    const h = hitAt(e.clientX, e.clientY);
    if (h.kind === 'node') g.DG.edit.open(h.id);
    else if (h.kind === 'edge') g.DG.edit.open(h.id);
    else if (h.kind === 'empty') { const id = g.DG.ops.add('box', { at: V().toWorld(e.clientX, e.clientY), from: null }); g.DG.edit.open(id); }
  }
  function wheel(e) {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    if (e.ctrlKey || e.metaKey) V().zoomAt(Math.exp(-e.deltaY * unit * 0.0018), e.clientX, e.clientY);
    else if (e.shiftKey && !e.deltaX) V().panBy(-e.deltaY * unit, 0);
    else V().panBy(-e.deltaX * unit, -e.deltaY * unit);
  }
  function mount(el) {
    stage = el;
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', cancel);
    stage.addEventListener('pointerleave', (e) => { if (!gest && e.pointerType === 'mouse') R().set({ hover: null }); });
    stage.addEventListener('dblclick', dbl);
    stage.addEventListener('wheel', wheel, { passive: false });
    // two fingers: pinch zooms at their middle, and they pan together (shared/input, SlopTouch)
    const hooks = { zoom: (scale, cx, cy) => V().zoomAt(scale, cx, cy), pan: (dx, dy) => V().panBy(dx, dy) };
    if (g.SlopTouch && g.SlopTouch.surface) g.SlopTouch.surface(stage, hooks); else stage.touchSurface = hooks;
  }
  g.DG.pointer = { mount, space: (on) => { spaceDown = !!on; stage.classList.toggle('dg-panning', spaceDown); }, busy: () => !!gest };
})(window);
