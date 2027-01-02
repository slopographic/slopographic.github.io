/* Slop Diagram: the panel's first section, what is selected (js/panel.js puts it in the right panel).
 *   one box      its text, shape, fill, outline and size; Duplicate, Delete, Bring to front, Send to back
 *   one link     its text, line (solid, dashed, thick), arrows (none, at the end, both), path (around the boxes, straight,
 *                curved) and colour; Reverse, Delete
 *   several      align (left, centre, right, top, middle, bottom) and spread them out evenly; their fill and outline;
 *                Link in order (the order they were selected), Duplicate, Delete
 *   nothing      how to select
 *   DG.panelSel.section() → the section for SlopFramePanel   paint()   kind() → 'none' | 'node' | 'edge' | 'many'   Classic script. */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, M = D.model, S = () => g.DG.state, O = () => g.DG.ops;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const FILLS = [[null, 'default'], ['#ffffff', 'white'], ['#e5e7eb', 'grey'], ['#fef08a', 'yellow'], ['#fed7aa', 'orange'], ['#fecaca', 'red'],
    ['#fbcfe8', 'pink'], ['#ddd6fe', 'purple'], ['#bfdbfe', 'blue'], ['#bbf7d0', 'green'], ['#1f2937', 'dark']];
  const LINES = [[null, 'default'], ['#111827', 'black'], ['#6b7280', 'grey'], ['#ca8a04', 'yellow'], ['#ea580c', 'orange'], ['#dc2626', 'red'],
    ['#db2777', 'pink'], ['#7c3aed', 'purple'], ['#2563eb', 'blue'], ['#16a34a', 'green']];
  const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids); return n; };
  let P = null;
  const field = (label, control) => el('label', { class: 'sf-field' }, el('span', { class: 'sf-lab' }, label), control);
  const group = (label, control) => el('div', { class: 'sf-field', role: 'group', 'aria-label': label }, el('span', { class: 'sf-lab', 'aria-hidden': 'true' }, label), control);
  function btn(id, key, run, cls = 'sui-btn') { const b = el('button', { type: 'button', class: cls, id }); b.dataset.key = key; b.addEventListener('click', run); return b; }
  /** A row of colour swatches (and a picker for any other colour) that sets one property. */
  function swatches(id, list, set) {
    const row = el('div', { class: 'dg-swatches', id });
    for (const [hex, name] of list) {
      const b = el('button', { type: 'button', class: 'dg-sw' + (hex ? '' : ' dg-sw-none'), 'data-hex': hex || '', 'data-name': name, 'aria-pressed': 'false' });
      if (hex) b.style.background = hex;
      b.addEventListener('click', () => set(hex));
      row.append(b);
    }
    const other = el('input', { type: 'color', class: 'dg-sw-other', id: id + '-other' });
    other.addEventListener('change', () => set(other.value));
    row.append(other);
    return row;
  }
  function seg(id, values, set) {
    const row = el('div', { class: 'sf-seg', id });
    for (const v of values) { const b = el('button', { type: 'button', class: 'sui-btn', 'data-value': v, 'aria-pressed': 'false' }); b.addEventListener('click', () => set(v)); row.append(b); }
    return row;
  }
  function build() {
    const shape = el('select', { id: 'dg-p-shape' }), text = el('textarea', { id: 'dg-p-text', rows: '2', maxlength: String(M.LIMITS.text) });
    const w = el('input', { type: 'number', id: 'dg-p-w', min: String(M.LIMITS.min), max: String(M.LIMITS.max), step: '10' }), h = el('input', { type: 'number', id: 'dg-p-h', min: String(M.LIMITS.min), max: String(M.LIMITS.max), step: '10' });
    const etext = el('input', { type: 'text', id: 'dg-p-etext', maxlength: String(M.LIMITS.text), autocomplete: 'off' });
    P = { shape, text, w, h, etext,
      fill: swatches('dg-p-fill', FILLS, (v) => O().setNodes({ fill: v })), stroke: swatches('dg-p-stroke', LINES, (v) => O().setNodes({ stroke: v })),
      ecolor: swatches('dg-p-ecolor', LINES, (v) => O().setEdges({ color: v })),
      line: seg('dg-p-line', M.LINES, (v) => O().setEdges({ line: v })), head: seg('dg-p-head', M.HEADS, (v) => O().setEdges({ head: v })),
      route: seg('dg-p-route', M.ROUTES, (v) => O().setEdges({ route: v })),
      align: el('div', { class: 'dg-align', id: 'dg-p-align' }), spread: el('div', { class: 'dg-align dg-spread', id: 'dg-p-spread' }),
      nodeActs: el('div', { class: 'dg-acts' }), edgeActs: el('div', { class: 'dg-acts' }), manyActs: el('div', { class: 'dg-acts' }), note: el('p', { class: 'sf-note', id: 'dg-p-none' }) };
    shape.addEventListener('change', () => O().setNodes({ shape: shape.value }));
    text.addEventListener('input', () => O().setNodes({ text: text.value }, 'ptext'));
    etext.addEventListener('input', () => O().setEdges({ text: etext.value }, 'petext'));
    w.addEventListener('change', () => O().setNodes({ w: w.value }));
    h.addEventListener('change', () => O().setNodes({ h: h.value }));
    for (const a of ['left', 'center', 'right', 'top', 'middle', 'bottom']) P.align.append(btn('dg-align-' + a, 'diagram.panel.align_' + a, () => O().align(a), 'sui-btn dg-ab'));
    for (const [a, k] of [['h', 'across'], ['v', 'down']]) P.spread.append(btn('dg-spread-' + a, 'diagram.panel.spread_' + k, () => O().distribute(a), 'sui-btn dg-ab'));
    P.nodeActs.append(btn('dg-p-dup', 'diagram.panel.duplicate', () => O().duplicate()), btn('dg-p-del', 'diagram.panel.delete', () => O().remove()),
      btn('dg-p-front', 'diagram.panel.front', () => O().toFront()), btn('dg-p-back', 'diagram.panel.back', () => O().toBack()));
    P.edgeActs.append(btn('dg-p-reverse', 'diagram.panel.reverse', () => O().reverse()), btn('dg-p-edel', 'diagram.panel.delete', () => O().remove()));
    P.manyActs.append(btn('dg-p-connect', 'diagram.panel.connect', () => O().connect()), btn('dg-p-mdup', 'diagram.panel.duplicate', () => O().duplicate()),
      btn('dg-p-mdel', 'diagram.panel.delete', () => O().remove()));
  }
  function kind() {
    const n = S().nodes().length, e = S().edges().length;
    return !n && !e ? 'none' : n === 1 && !e ? 'node' : e === 1 && !n ? 'edge' : 'many';
  }
  /** The words of every control in the current language. */
  function words() {
    P.shape.replaceChildren(...M.SHAPES.map((s) => el('option', { value: s }, t('diagram.shape.' + s))));
    for (const row of [P.fill, P.stroke, P.ecolor]) for (const b of row.querySelectorAll('.dg-sw')) { const s = t('diagram.color.' + b.dataset.name); b.title = s; b.setAttribute('aria-label', s); }
    for (const o of [P.fill, P.stroke, P.ecolor]) { const i = o.querySelector('.dg-sw-other'); i.title = t('diagram.color.other'); i.setAttribute('aria-label', t('diagram.color.other')); }
    for (const [row, pre] of [[P.line, 'line'], [P.head, 'head'], [P.route, 'route']]) for (const b of row.children) b.textContent = t(`diagram.${pre}.${b.dataset.value}`);
    for (const b of [...P.nodeActs.children, ...P.edgeActs.children, ...P.manyActs.children]) b.textContent = t(b.dataset.key);
    for (const b of [...P.align.children, ...P.spread.children]) { b.textContent = t(b.dataset.key); b.title = t(b.dataset.key); }
    P.note.textContent = t('diagram.panel.none');
  }
  function section() {
    if (!P) build();
    words();
    const k = kind();
    if (k === 'node') return { title: t('diagram.panel.box'), key: 'sel', settings: [field(t('diagram.panel.text'), P.text), field(t('diagram.panel.shape'), P.shape),
      group(t('diagram.panel.fill'), P.fill), group(t('diagram.panel.outline'), P.stroke),
      el('div', { class: 'dg-size' }, field(t('diagram.panel.width'), P.w), field(t('diagram.panel.height'), P.h)), P.nodeActs] };
    if (k === 'edge') return { title: t('diagram.panel.link'), key: 'sel', settings: [field(t('diagram.panel.text'), P.etext), group(t('diagram.panel.line'), P.line),
      group(t('diagram.panel.arrows'), P.head), group(t('diagram.panel.path'), P.route), group(t('diagram.panel.colour'), P.ecolor), P.edgeActs] };
    if (k === 'many') {
      const n = S().nodes().length, out = [];
      if (n >= 2) out.push(group(t('diagram.panel.align'), P.align));
      if (n >= 3) out.push(group(t('diagram.panel.spread'), P.spread));
      if (n) out.push(group(t('diagram.panel.fill'), P.fill), group(t('diagram.panel.outline'), P.stroke));
      P.manyActs.querySelector('#dg-p-connect').hidden = n < 2;
      out.push(P.manyActs);
      return { title: t('diagram.panel.n_selected', { n: S().selected().length }), key: 'sel', settings: out };
    }
    return { title: t('diagram.panel.selection'), key: 'sel', settings: [P.note] };
  }
  const press = (row, v) => { for (const b of row.querySelectorAll('[data-value],[data-hex]')) b.setAttribute('aria-pressed', String((b.dataset.value != null ? b.dataset.value : b.dataset.hex) === (v || ''))); };
  /** Puts the selection's values into the controls, except the one being typed in. */
  function paint() {
    if (!P) return;
    const a = document.activeElement, ns = S().nodes(), es = S().edges();
    const same = (list, k) => (list.length && list.every((x) => x[k] === list[0][k]) ? list[0][k] : '\u0000');
    if (ns.length === 1) {
      const n = ns[0];
      if (a !== P.text) P.text.value = n.text;
      P.shape.value = n.shape;
      if (a !== P.w) P.w.value = n.w;
      if (a !== P.h) P.h.value = n.h;
    }
    press(P.fill, same(ns, 'fill')); press(P.stroke, same(ns, 'stroke'));
    // the picker for any other colour shows the colour there is (white for the theme's own)
    const pick = (row, v) => { const i = row.querySelector('.dg-sw-other'); if (i && a !== i) i.value = /^#[0-9a-f]{6}$/.test(v || '') ? v : '#ffffff'; };
    pick(P.fill, same(ns, 'fill')); pick(P.stroke, same(ns, 'stroke'));
    if (es.length === 1) {
      const e = es[0];
      if (a !== P.etext) P.etext.value = e.text;
      press(P.line, e.line); press(P.head, e.head); press(P.route, e.route); press(P.ecolor, e.color); pick(P.ecolor, e.color);
    }
  }
  g.DG.panelSel = { section, paint, kind, FILLS, LINES, parts: () => P };
})(window);
