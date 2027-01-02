/* Slop Collage: the panel's controls, made once and moved into its sections (shared/frame/panel.js settings): a labelled
 * field, a slider with its value, a row of choices (.sf-seg), a colour with ready swatches, and a layout's thumbnail
 * (the cells drawn at the page's shape). Each control has set(v) to show the state without firing its own change.
 * Classic script; window.CL.parts. */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {}), C = g.SlopCollage;
  const NS = 'http://www.w3.org/2000/svg';
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) if (attrs[k] != null && attrs[k] !== false) n.setAttribute(k, attrs[k] === true ? '' : String(attrs[k]));
    n.append(...kids.filter((k) => k != null));
    return n;
  }
  /** A label over its control (and a note under it). */
  function field(label, control, note, id) {
    const lab = el('span', { class: 'sf-lab', id: id || null }, label), f = el('label', { class: 'sf-field' }, lab, control);
    if (note) f.append(el('span', { class: 'sf-note' }, note));
    return f;
  }
  /** A slider with its value beside the label; onInput(v) while it moves. fmt(v) → the value's text. */
  function range(o) {
    const input = el('input', { type: 'range', id: o.id, min: o.min, max: o.max, step: o.step || 1 }), out = el('output', { class: 'cl-val', for: o.id });
    const lab = el('span', { class: 'sf-lab cl-lab-row' }, el('span', null, o.label), out), wrap = el('label', { class: 'sf-field' }, lab, input);
    const show = (v) => { out.textContent = o.fmt ? o.fmt(v) : String(v); };
    input.addEventListener('input', () => { const v = Number(input.value); show(v); o.onInput(v); });
    return { el: wrap, input, set(v) { if (document.activeElement !== input) input.value = String(v); show(Number(v)); } };
  }
  /** A row of equal buttons, one pressed: options [[value, label, aria?]]. */
  function seg(o) {
    const box = el('div', { class: 'sf-seg', role: 'group', 'aria-label': o.label, id: o.id });
    const btns = o.options.map(([v, label, aria]) => {
      const b = el('button', { type: 'button', class: 'sui-btn', 'data-v': v, 'aria-pressed': 'false', 'aria-label': aria || null, title: aria || null }, label);
      b.addEventListener('click', () => o.onPick(v));
      box.append(b);
      return b;
    });
    const wrap = o.bare ? box : el('div', { class: 'sf-field' }, el('span', { class: 'sf-lab', 'aria-hidden': 'true' }, o.label), box);
    return { el: wrap, set(v) { btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(v)))); } };
  }
  /** A colour: the browser's picker and a row of swatches ([hex, name]). onPick(hex, final) on each change. */
  function colour(o) {
    const input = el('input', { type: 'color', id: o.id, class: 'cl-colour', 'aria-label': o.label });
    const row = el('div', { class: 'cl-swatches', role: 'group', 'aria-label': o.label });
    const sw = o.swatches.map(([hex, name]) => {
      const b = el('button', { type: 'button', class: 'cl-swatch', 'data-hex': hex, 'aria-label': name, title: name, 'aria-pressed': 'false' });
      b.style.background = hex;
      b.addEventListener('click', () => o.onPick(hex));
      row.append(b);
      return b;
    });
    input.addEventListener('input', () => o.onPick(input.value.toLowerCase()));
    const wrap = el('div', { class: 'sf-field' }, el('span', { class: 'sf-lab', 'aria-hidden': 'true' }, o.label), el('div', { class: 'cl-colour-row' }, input, row));
    return { el: wrap, input, set(v) { input.value = v; sw.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hex === v))); } };
  }
  function check(o) {
    const input = el('input', { type: 'checkbox', id: o.id });
    input.addEventListener('change', () => o.onPick(input.checked));
    return { el: el('label', { class: 'cl-check' }, input, el('span', null, o.label)), input, set(v) { input.checked = !!v; } };
  }
  function svg(tag, attrs) { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, String(attrs[k])); return n; }
  /** A layout drawn small at the page's shape (aspect = width / height): its cells, or a freeform layout's frames. */
  function thumb(tpl, aspect) {
    const a = aspect > 0 ? aspect : 1, W = a >= 1 ? 48 : 48 * a, H = a >= 1 ? 48 / a : 48;
    const s = svg('svg', { viewBox: `0 0 ${W.toFixed(2)} ${H.toFixed(2)}`, width: W.toFixed(1), height: H.toFixed(1), 'aria-hidden': 'true', focusable: 'false' });
    s.append(svg('rect', { x: 0, y: 0, width: W.toFixed(2), height: H.toFixed(2), rx: 2, class: 'cl-tp-page' }));
    if (tpl.kind === 'free') {
      C.templates.spots(tpl.n, a).forEach((p) => {
        const f = C.layout.frame(p, 4 / 3, W, H);
        s.append(svg('rect', { x: f.x.toFixed(2), y: f.y.toFixed(2), width: f.w.toFixed(2), height: f.h.toFixed(2), rx: 0.6, class: 'cl-tp-cell',
          transform: `rotate(${f.rot} ${f.cx.toFixed(2)} ${f.cy.toFixed(2)})` }));
      });
    } else {
      C.layout.rects(tpl.cells, W, H, { gap: 2, margin: 2 }).forEach((r) => s.append(svg('rect', { x: r.x.toFixed(2), y: r.y.toFixed(2), width: r.w.toFixed(2), height: r.h.toFixed(2), rx: 1, class: 'cl-tp-cell' })));
    }
    return s;
  }
  CL.parts = { el, field, range, seg, colour, check, thumb };
})(window);
