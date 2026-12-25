/* Slopnodes canvas: draws the node boxes and the wires, and handles the pointer. It reports what the person does to the app
 * through handlers (it changes no graph data itself). Classic script. Exposes window.SlopNodesView:
 *   mount(stage, world, handlers)   stage = the scrolling box, world = the zoomed layer (positioned children)
 *   sync(graph)                     make the boxes match graph.nodes; wires match graph.links
 *   paint(results, cycles)          result lines and states
 *   zoom(z) / zoomNow()             the zoom (0.5 to 1.6)
 *   select(kind, id) / selection()  kind 'node' | 'link' | null; selection() also has ids, every selected node
 *   selectNodes(ids) / toggle(id)   several nodes: Shift, Ctrl or Cmd + click toggles one, Shift + drag on the canvas
 *                                   draws a box round some (a plain drag still pans), and a drag moves them all
 * Handlers: move([{ id, x, y }], done), formula(id, text), rename(id, text), connect(from, to), detach(linkId, to|null),
 *   context(clientX, clientY, kind, id) (the ⋯ button), menuFor(clientX, clientY, kind, id) → items (the context menu),
 *   select(kind, id, ids), changed(). */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const W = 230, HEAD = 34, MIN_Z = 0.5, MAX_Z = 1.6;
  const t = (k, v) => (window.SlopI18n ? window.SlopI18n.t(k, v) : k);
  const KIND = (type) => t(`nodes.kind.${type in { value: 1, output: 1, note: 1 } ? type : 'formula'}`);
  let stage = null, world = null, wires = null, temp = null, H = {}, boxes = new Map(), z = 1, sel = { kind: null, id: null, ids: [] };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const svg = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const at = (clientX, clientY) => { const r = world.getBoundingClientRect(); return { x: (clientX - r.left) / z, y: (clientY - r.top) / z }; };

  function mount(s, w, handlers) {
    stage = s; world = w; H = handlers || {};
    wires = svg('svg', { class: 'sn-wires', 'aria-hidden': 'true' });
    temp = svg('path', { class: 'sn-wire sn-temp', hidden: '' });
    wires.append(temp);
    world.prepend(wires);
    // A touch surface (shared/input): one finger drags nodes, wires or the canvas (never a page scroll); two fingers
    // pinch the zoom and pan the stage.
    stage.setAttribute('data-touch-surface', '');
    stage.touchSurface = { zoom: (f) => zoomBy(f), pan: (dx, dy) => { stage.scrollLeft -= dx; stage.scrollTop -= dy; } };
    // The context menu (SlopCtx, shared/ctxmenu.js): a right-click or a long press at the pointer, and the Menu key or
    // Shift+F10 for the focused node (its name, formula or ⋯), so the keyboard reaches every menu too.
    if (window.SlopCtx) window.SlopCtx.bind(world, (target, e) => {
      const node = target.closest('.sn-node'), hit = target.closest('.sn-hit');
      const kind = node ? 'node' : hit ? 'link' : 'canvas', id = node ? node.dataset.id : hit ? hit.dataset.id : null;
      if (kind !== 'canvas' && !(kind === 'node' && sel.ids.includes(id))) select(kind, id);   // a menu on a selected node acts on them all
      const r = e ? null : target.getBoundingClientRect();
      return H.menuFor ? H.menuFor(e ? e.clientX : r.left + 24, e ? e.clientY : r.bottom, kind, id) : null;
    });
    world.addEventListener('pointerdown', background);
    world.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY); } }, { passive: false });
  }

  const adds = (e) => e.shiftKey || e.ctrlKey || e.metaKey;   // a click that adds to the selection, or takes one off

  /** Empty canvas: a click clears the selection; a drag pans the stage; Shift (Ctrl, Cmd) + drag draws a selection box. */
  function background(e) {
    if (e.button !== 0 || e.target.closest('.sn-node, .sn-hit')) return;
    if (adds(e)) { marquee(e); return; }
    select(null, null);
    let x = e.clientX, y = e.clientY;
    const move = (ev) => { stage.scrollLeft -= (ev.clientX - x); stage.scrollTop -= (ev.clientY - y); x = ev.clientX; y = ev.clientY; };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  /** The selection box: the nodes it touches join the ones selected before it. */
  function marquee(e) {
    e.preventDefault();
    const before = sel.ids.slice(), a = at(e.clientX, e.clientY), band = el('div', 'sn-marquee');
    world.append(band);
    const draw = (ev) => {
      const b = at(ev.clientX, ev.clientY);
      const r = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
      Object.assign(band.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
      const hit = [...boxes].filter(([, box]) => {
        const x = parseFloat(box.style.left) || 0, y = parseFloat(box.style.top) || 0;
        return x < r.x + r.w && x + box.offsetWidth > r.x && y < r.y + r.h && y + box.offsetHeight > r.y;
      }).map(([id]) => id);
      selectNodes(before.concat(hit));
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', draw); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (ev.type === 'pointerup') draw(ev);
      band.remove();
    };
    window.addEventListener('pointermove', draw);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function select(kind, id) { mark(kind, id, kind === 'node' && id ? [id] : []); }
  /** Selects these nodes (the last one is the one a single-node action uses). */
  function selectNodes(ids) { const list = [...new Set(ids)].filter((id) => boxes.has(id)); mark(list.length ? 'node' : null, list[list.length - 1] || null, list); }
  function toggle(id) { selectNodes(sel.ids.includes(id) ? sel.ids.filter((x) => x !== id) : sel.ids.concat(id)); }
  function mark(kind, id, ids) {
    sel = { kind, id, ids };
    for (const [nid, box] of boxes) box.classList.toggle('is-sel', ids.includes(nid));
    wires.querySelectorAll('.sn-wire[data-id]').forEach((p) => p.classList.toggle('is-sel', kind === 'link' && p.dataset.id === id));
    if (H.select) H.select(kind, id, ids.slice());
  }
  const selection = () => ({ ...sel, ids: sel.ids.slice() });

  /** One box per node: a head (type, name, menu), the formula or note text, the result, and two ports. */
  function build(n) {
    const box = el('div', 'sn-node');
    box.dataset.id = n.id; box.dataset.type = n.type;
    const head = el('div', 'sn-head');
    head.append(el('span', 'sn-kind', KIND(n.type)));
    const name = el('input', 'sn-name'); name.spellcheck = false; name.autocomplete = 'off';
        name.addEventListener('input', () => H.rename && H.rename(n.id, name.value));
    const more = el('button', 'sn-more', '⋯'); more.type = 'button'; more.dataset.i18nAttr = 'aria-label:nodes.view.menu'; more.setAttribute('aria-label', t('nodes.view.menu'));
    more.addEventListener('click', (e) => { const r = more.getBoundingClientRect(); if (!sel.ids.includes(n.id)) select('node', n.id); H.context && H.context(r.left, r.bottom, 'node', n.id); e.stopPropagation(); });
    head.append(name, more);
    let body;
    if (n.type === 'note') {
      body = el('textarea', 'sn-note'); body.spellcheck = true;
      body.dataset.i18nAttr = 'aria-label:nodes.view.note_aria'; body.setAttribute('aria-label', t('nodes.view.note_aria'));
    } else {
      body = el('input', 'sn-expr'); body.spellcheck = false; body.autocomplete = 'off';
    }
    body.addEventListener('input', () => H.formula && H.formula(n.id, body.value));
    const res = el('p', 'sn-res'); res.setAttribute('aria-live', 'polite');
    box.append(head, body, res);
    if (n.type !== 'note') {
      const pin = el('span', 'sn-port sn-in'); pin.dataset.id = n.id; pin.dataset.i18nAttr = 'title:nodes.view.pin_in'; pin.title = t('nodes.view.pin_in');
      const pout = el('span', 'sn-port sn-out'); pout.dataset.id = n.id; pout.dataset.i18nAttr = 'title:nodes.view.pin_out'; pout.title = t('nodes.view.pin_out');
      box.append(pin, pout);
      pin.addEventListener('pointerdown', (e) => portDown(e, n.id, 'in'));
      pout.addEventListener('pointerdown', (e) => portDown(e, n.id, 'out'));
    }
    // Shift, Ctrl or Cmd + click adds the node to the selection or takes it off; a press on a selected node keeps the others
    box.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.sn-port')) return;
      if (adds(e)) { e.preventDefault(); toggle(n.id); return; }
      if (e.target.closest('.sn-head') && !e.target.closest('input, button')) dragNode(e, box, n.id);
      else if (!sel.ids.includes(n.id) && (e.target === box || e.target.closest('.sn-res, .sn-head'))) select('node', n.id);
    });
    box._parts = { name, body, res, type: n.type };
    return box;
  }

  function place(box, n) {
    box.style.left = n.x + 'px'; box.style.top = n.y + 'px';
    box.dataset.type = n.type;
    box.classList.toggle('is-sel', sel.ids.includes(n.id));
    box.querySelector('.sn-kind').textContent = KIND(n.type);
    const p = box._parts;
    if (document.activeElement !== p.name) p.name.value = n.name;
    p.name.setAttribute('aria-label', t(`nodes.view.name_${n.type in { value: 1, output: 1, note: 1 } ? n.type : 'formula'}`));
    if (n.type !== 'note') p.body.setAttribute('aria-label', n.name ? t('nodes.view.expr_aria', { name: n.name }) : t('nodes.view.expr_aria_any'));
    if (document.activeElement !== p.body && p.body.value !== n.expr) p.body.value = n.expr;
  }

  function sync(graph) {
    const keep = new Set(graph.nodes.map((n) => n.id));
    for (const [id, box] of boxes) if (!keep.has(id)) { box.remove(); boxes.delete(id); }
    if (sel.ids.some((id) => !keep.has(id))) sel = { ...sel, ids: sel.ids.filter((id) => keep.has(id)) };
    for (const n of graph.nodes) {
      let box = boxes.get(n.id);
      if (!box || box._parts.type !== n.type) { if (box) box.remove(); box = build(n); boxes.set(n.id, box); world.append(box); }
      place(box, n);
    }
    drawWires(graph);
  }

  /** The wires: a visible curve and a wide invisible one for pointing at it. */
  function drawWires(graph) {
    wires.querySelectorAll('.sn-wire[data-id], .sn-hit[data-id]').forEach((p) => p.remove());
    const at2 = new Map(graph.nodes.map((n) => [n.id, n]));
    for (const l of graph.links) {
      const a = at2.get(l.from), b = at2.get(l.to);
      if (!a || !b) continue;
      const x1 = a.x + W, y1 = a.y + HEAD / 2, x2 = b.x, y2 = b.y + HEAD / 2, dx = Math.max(60, Math.abs(x2 - x1) / 2);
      const d = `M${x1} ${y1} C${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
      const hit = svg('path', { d, class: 'sn-hit', 'data-id': l.id });
      hit.addEventListener('pointerdown', (e) => { e.stopPropagation(); select('link', l.id); });
      const vis = svg('path', { d, class: 'sn-wire' + (sel.kind === 'link' && sel.id === l.id ? ' is-sel' : ''), 'data-id': l.id });
      wires.insertBefore(hit, temp); wires.insertBefore(vis, temp);
    }
  }

  function paint(results, cycles) {
    for (const [id, box] of boxes) {
      const r = results.get(id), p = box._parts;
      if (p.type === 'note') { p.res.hidden = true; continue; }
      p.res.hidden = false;
      p.res.textContent = !r ? '' : r.ok ? r.text : r.error.message;
      p.res.classList.toggle('sn-err', !!r && !r.ok);
      p.res.classList.toggle('is-big', !!r && r.ok && p.type === 'output');
      box.classList.toggle('is-cycle', cycles.has(id));
      box.classList.toggle('is-bad', !!r && !r.ok && !cycles.has(id));
    }
  }

  /** Dragging a node by its head, with the other selected nodes when it is one of them. The moves are reported live and
   *  once more at the end (done = true). The group keeps its shape at the canvas edge. A press that does not move picks
   *  that node alone. */
  function dragNode(e, box, id) {
    if (e.button !== 0) return;
    const group = sel.ids.length > 1 && sel.ids.includes(id);
    if (!group) select('node', id);
    const parts = (group ? sel.ids : [id]).map((nid) => boxes.get(nid)).filter(Boolean)
      .map((b) => ({ id: b.dataset.id, b, x0: parseFloat(b.style.left) || 0, y0: parseFloat(b.style.top) || 0 }));
    const start = at(e.clientX, e.clientY), left = Math.min(...parts.map((q) => q.x0)), top = Math.min(...parts.map((q) => q.y0));
    let moved = false;
    try { box.setPointerCapture(e.pointerId); } catch (err) { /* a finished or synthetic pointer */ }
    parts.forEach((q) => q.b.classList.add('is-drag'));
    const to = (ev) => {
      const p = at(ev.clientX, ev.clientY), dx = Math.round(Math.max(-left, p.x - start.x)), dy = Math.round(Math.max(-top, p.y - start.y));
      return parts.map((q) => ({ id: q.id, x: Math.round(q.x0 + dx), y: Math.round(q.y0 + dy) }));
    };
    const move = (ev) => {
      const list = to(ev);
      moved = true;
      list.forEach((m, i) => { parts[i].b.style.left = m.x + 'px'; parts[i].b.style.top = m.y + 'px'; });
      if (H.move) H.move(list, false);
    };
    const up = (ev) => {
      box.removeEventListener('pointermove', move); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up);
      parts.forEach((q) => q.b.classList.remove('is-drag'));
      if (H.move) H.move(to(ev), true);
      if (group && !moved && ev.type === 'pointerup') select('node', id);
    };
    box.addEventListener('pointermove', move);
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', up); // a second finger (the pinch) or the system took it: it stays where it is
  }

  /** Ports. From an output: a wire follows the pointer and lands on an input. From an input that has wires: the last wire
   *  into it is picked up at its input end; dropped on another input it moves, dropped elsewhere it is removed. */
  function portDown(e, id, side) {
    if (e.button !== 0) return;
    e.stopPropagation(); e.preventDefault();
    const linkFrom = side === 'in' ? lastLinkInto(id) : null;
    const fromId = side === 'out' ? id : (linkFrom ? linkFrom.from : null);
    if (!fromId) return;
    const linkId = linkFrom ? linkFrom.id : null;
    const src = H.nodeOf ? H.nodeOf(fromId) : null;
    if (!src) return;
    const sx = src.x + W, sy = src.y + HEAD / 2;
    temp.removeAttribute('hidden');
    const draw = (p) => {
      const dx = Math.max(50, Math.abs(p.x - sx) / 2);
      temp.setAttribute('d', `M${sx} ${sy} C${sx + dx} ${sy}, ${p.x - dx} ${p.y}, ${p.x} ${p.y}`);
    };
    const move = (ev) => draw(at(ev.clientX, ev.clientY));
    const up = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      temp.setAttribute('hidden', '');
      if (ev.type === 'pointercancel') return;
      const target = document.elementFromPoint(ev.clientX, ev.clientY);
      const port = target && target.closest && target.closest('.sn-in');
      const to = port ? port.dataset.id : null;
      if (side === 'out') { if (to && H.connect) H.connect(fromId, to); }
      else if (linkId) { if (H.detach) H.detach(linkId, to); }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    draw(at(e.clientX, e.clientY));
  }
  function lastLinkInto(id) { const links = H.linksInto ? H.linksInto(id) : []; return links.length ? links[links.length - 1] : null; }

  function zoomNow() { return z; }
  function zoom(v) {
    z = Math.max(MIN_Z, Math.min(MAX_Z, Math.round(v * 100) / 100));
    world.style.transform = `scale(${z})`;
    const sizer = world.parentElement;
    if (sizer) { sizer.style.width = (2400 * z) + 'px'; sizer.style.height = (1600 * z) + 'px'; }
    if (H.changed) H.changed();
  }
  function zoomBy(f, clientX, clientY) { zoom(z * f); }

  window.SlopNodesView = { mount, sync, paint, zoom, zoomNow, select, selectNodes, toggle, selection, drawWires, W, HEAD };
})();
