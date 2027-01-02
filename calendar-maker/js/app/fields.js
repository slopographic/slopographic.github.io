/* Slop Calendar Maker: the small form controls of the settings panel, each bound to one setting of the design: it writes
 * through CalApp.set and shows the value again after every change, an undo or an opened file included. Classic script.
 *   CalApp.fields = { el, t, field(label, control), select(options, get, set), number(get, set, min, max), text(get, set, hint),
 *                     color(get, set), check(key, label), bound(fn), sync(), clear() } */
(function (g) {
  'use strict';
  const app = g.CalApp;
  const t = (k, v) => g.SlopI18n.t(k, v);
  const bound = [];
  let ids = 0;

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat().filter((x) => x != null && x !== false));
    return n;
  }
  const bind = (fn) => { bound.push(fn); fn(); return fn; };
  /** Writes a value into a control the person is not using. */
  const show = (input, value) => { if (document.activeElement !== input && input.value !== String(value)) input.value = String(value); };

  function field(label, control) {
    if (!control.id) control.id = 'cm-f' + ++ids;
    return el('div', { class: 'sf-field' }, el('label', { class: 'sf-lab', for: control.id }, label), control);
  }
  function select(options, get, set) {
    const node = el('select', { class: 'sui-input', onchange: () => set(node.value) }, options.map(([v, label]) => el('option', { value: v }, label)));
    bind(() => { node.value = String(get()); });
    return node;
  }
  function number(get, set, min, max) {
    const node = el('input', { class: 'sui-input', type: 'number', min, max, step: 1, inputmode: 'numeric', onchange: () => { if (node.value !== '') set(Number(node.value)); node.value = String(get()); } });
    bind(() => show(node, get()));
    return node;
  }
  function text(get, set, hint) {
    const node = el('input', { class: 'sui-input', type: 'text', maxlength: 80, placeholder: hint, onchange: () => set(node.value) });
    bind(() => show(node, get()));
    return node;
  }
  function color(get, set) {
    const node = el('input', { class: 'cm-color', type: 'color', onchange: () => set(node.value) });
    bind(() => { node.value = get(); });
    return node;
  }
  function check(key, label) {
    const box = el('input', { type: 'checkbox', onchange: () => app.set({ [key]: box.checked }) });
    bind(() => { box.checked = !!app.design[key]; });
    return el('label', { class: 'cm-check' }, box, el('span', {}, label));
  }

  app.fields = { el, t, field, select, number, text, color, check, bound: bind,
    sync: () => { for (const fn of bound) fn(); }, clear: () => { bound.length = 0; } };
})(window);
