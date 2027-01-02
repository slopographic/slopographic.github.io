/* Slop Diagram: the bar over the canvas and the empty canvas's card. The bar: the six shapes (a click adds one, linked
 * from the selected box; a drag puts it where it is dropped), Undo and Redo, the zoom (−, the zoom in per cent: a click
 * goes to 100 %, +, Fit) and the view: Diagram, Split (text and diagram side by side) or Text. The card, while the
 * diagram is empty: add a box, start from an example, write it as text, or open a file.
 *   DG.toolbar.mount(bar, empty)   paint()   ICONS   Classic script. */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, M = D.model, S = () => g.DG.state, V = () => g.DG.view, O = () => g.DG.ops;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const ICONS = {
    box: '<rect x="2.5" y="5.5" width="15" height="9" rx="1"/>', rounded: '<rect x="2.5" y="5.5" width="15" height="9" rx="4.5"/>',
    diamond: '<path d="M10 2.5 17.5 10 10 17.5 2.5 10z"/>', circle: '<circle cx="10" cy="10" r="7"/>',
    cylinder: '<path d="M4 5.5C4 4.1 6.7 3 10 3s6 1.1 6 2.5v9c0 1.4-2.7 2.5-6 2.5s-6-1.1-6-2.5zM4 5.5C4 6.9 6.7 8 10 8s6-1.1 6-2.5"/>',
    note: '<path d="M3 3.5h10l4 4v9H3zM13 3.5v4h4"/>',
    undo: '<path d="M7 12 3 8l4-4"/><path d="M3 8h9a5 5 0 0 1 0 10H9"/>', redo: '<path d="m13 12 4-4-4-4"/><path d="M17 8H8a5 5 0 0 0 0 10h3"/>',
    minus: '<path d="M5 10h10"/>', plus: '<path d="M5 10h10M10 5v10"/>', fit: '<path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/>',
  };
  const icon = (name) => `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
  let bar = null, empty = null, parts = null;
  const el = (tag, cls, attrs = {}) => { const n = document.createElement(tag); if (cls) n.className = cls; for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  function button(id, iconName, labelKey, run) {
    const b = el('button', 'dg-tb', { type: 'button', id });
    b.innerHTML = icon(iconName);
    b.dataset.key = labelKey;
    b.addEventListener('click', run);
    return b;
  }
  /** A shape button: a click adds the shape; a drag carries it to the canvas and drops it there. */
  function shapeButton(shape) {
    const b = button('dg-add-' + shape, shape, 'diagram.shape.add_' + shape, () => { if (!b.dragged) O().add(shape); b.dragged = false; });
    b.classList.add('dg-shape-btn');
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const x0 = e.clientX, y0 = e.clientY;
      let ghost = null;
      const move = (ev) => {
        if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
        if (!ghost) { ghost = el('div', 'dg-drag-ghost'); ghost.innerHTML = icon(shape); document.body.append(ghost); b.dragged = true; }
        ghost.style.transform = `translate(${ev.clientX - 18}px, ${ev.clientY - 18}px)`;
      };
      const up = (ev) => {
        g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
        if (!ghost) return;
        ghost.remove();
        const stage = document.getElementById('dg-stage'), r = stage.getBoundingClientRect();
        if (ev.type === 'pointerup' && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) O().add(shape, { at: V().toWorld(ev.clientX, ev.clientY), from: null });
        setTimeout(() => { b.dragged = false; }, 0);
      };
      g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
    });
    return b;
  }
  function seg(mode) {
    const b = el('button', 'dg-mode', { type: 'button', 'data-mode': mode, 'aria-pressed': 'false' });
    b.addEventListener('click', () => S().setUi({ mode }));
    return b;
  }
  function build() {
    const shapes = el('div', 'dg-tgroup dg-shapes', { role: 'group' }), hist = el('div', 'dg-tgroup', { role: 'group' }), zoom = el('div', 'dg-tgroup dg-zoom', { role: 'group' });
    const modes = el('div', 'dg-tgroup dg-modes', { role: 'group' });
    for (const s of M.SHAPES) shapes.append(shapeButton(s));
    const undo = button('dg-undo', 'undo', 'diagram.tb.undo', () => S().undo()), redo = button('dg-redo', 'redo', 'diagram.tb.redo', () => S().redo());
    hist.append(undo, redo);
    const pct = el('button', 'dg-tb dg-pct', { type: 'button', id: 'dg-zoom-pct' });
    pct.addEventListener('click', () => V().setZoom(1));
    zoom.append(button('dg-zoom-out', 'minus', 'diagram.tb.zoom_out', () => V().zoomBy(0.8)), pct, button('dg-zoom-in', 'plus', 'diagram.tb.zoom_in', () => V().zoomBy(1.25)),
      button('dg-fit', 'fit', 'diagram.tb.fit', () => V().fit()));
    for (const m of ['diagram', 'split', 'text']) modes.append(seg(m));
    bar.append(shapes, hist, zoom, modes);
    parts = { shapes, hist, zoom, modes, undo, redo, pct };
  }
  function buildEmpty() {
    const card = el('div', 'dg-empty-card');
    const h = el('h2', 'dg-empty-h'), p = el('p', 'dg-empty-p'), row = el('div', 'dg-empty-row'), ex = el('div', 'dg-empty-ex');
    const add = el('button', 'sui-btn sui-primary', { type: 'button', id: 'dg-empty-add' }), text = el('button', 'sui-btn', { type: 'button', id: 'dg-empty-text' });
    const open = el('button', 'sui-btn', { type: 'button', id: 'dg-empty-open' }), exh = el('p', 'dg-empty-exh');
    add.addEventListener('click', () => { const id = O().add('box', { from: null }); g.DG.edit.open(id); });
    text.addEventListener('click', () => { S().setUi({ mode: g.matchMedia('(max-width: 900px)').matches ? 'text' : 'split' }); setTimeout(() => document.getElementById('dg-text').focus(), 0); });
    open.addEventListener('click', () => g.SlopIntake.pick({ to: 'diagram' }));
    for (const x of D.examples) {
      const b = el('button', 'sui-btn dg-ex', { type: 'button', 'data-example': x.id });
      b.addEventListener('click', () => O().example(x.id));
      ex.append(b);
    }
    row.append(add, text, open);
    card.append(h, p, row, exh, ex);
    empty.append(card);
    parts.empty = { h, p, add, text, open, exh, ex };
  }
  /** Every word, in the current language (also after a change of language). */
  function words() {
    for (const b of bar.querySelectorAll('.dg-tb[data-key]')) { const s = t(b.dataset.key); b.title = s; b.setAttribute('aria-label', s); }
    parts.shapes.setAttribute('aria-label', t('diagram.tb.shapes'));
    parts.hist.setAttribute('aria-label', t('diagram.tb.history'));
    parts.zoom.setAttribute('aria-label', t('diagram.tb.zoom'));
    parts.modes.setAttribute('aria-label', t('diagram.tb.view'));
    for (const b of parts.modes.children) b.textContent = t('diagram.mode.' + b.dataset.mode);
    parts.pct.title = t('diagram.tb.zoom_100');
    const E = parts.empty;
    E.h.textContent = t('diagram.empty.title'); E.p.textContent = t('diagram.empty.text');
    E.add.textContent = t('diagram.empty.add'); E.text.textContent = t('diagram.empty.write'); E.open.textContent = t('diagram.empty.open');
    E.exh.textContent = t('diagram.empty.examples');
    for (const b of E.ex.children) b.textContent = t('diagram.ex.' + b.dataset.example);
    paint();
  }
  function paint() {
    if (!parts) return;
    parts.undo.disabled = !S().canUndo(); parts.redo.disabled = !S().canRedo();
    const nu = S().history.nextUndo, nr = S().history.nextRedo;
    parts.undo.title = nu ? t('diagram.tb.undo_what', { what: nu }) : t('diagram.tb.undo');
    parts.redo.title = nr ? t('diagram.tb.redo_what', { what: nr }) : t('diagram.tb.redo');
    parts.pct.textContent = Math.round(V().zoom() * 100) + '%';
    parts.pct.setAttribute('aria-label', t('diagram.tb.zoom_is', { n: Math.round(V().zoom() * 100) }));
    for (const b of parts.modes.children) b.setAttribute('aria-pressed', String(b.dataset.mode === S().ui().mode));
    empty.hidden = S().doc().nodes.length > 0 || S().ui().mode === 'text';
  }
  function mount(barEl, emptyEl) {
    bar = barEl; empty = emptyEl;
    build(); buildEmpty(); words();
    S().on('doc', (i) => { if (!i.preview) paint(); });
    S().on('ui', paint);
    V().on(paint);
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(words);
  }
  g.DG.toolbar = { mount, paint, ICONS, icon };
})(window);
