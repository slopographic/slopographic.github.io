/* Serial counter: the photo rows. Each photo is one <li data-id> with its name, its status, a remove button, its serial
 * chips and a form to type a serial. rowsOf(list, h) patches the list in place: a row is built again only when its
 * photo's signature (h.sig: read state, error, serials) changed, so typing in one row survives another photo being read.
 * When the focused control's row is built again or removed, the focus goes to the same control in the new row (or the
 * nearest one: the next chip, the row's text box, the next photo's remove button, else h.empty()). The Delete key on a
 * serial's × removes that serial, and anywhere else in the row but its text box removes the photo. */
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (cls, text, label, role, onClick) => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.dataset.role = role;
  if (label) b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
};

/** h: { t, sig(p), status(p), serials(p), remove(p), drop(p, serial), add(p, text) -> bool (true: the text was taken),
 *  empty() -> the element to focus when the last photo is removed }. Returns { render(photos), reset() }. */
export function rowsOf(list, h) {
  const { t } = h;
  const rows = new Map();   // photo id -> { li, sig }

  function build(p) {
    const li = el('li', 'sr-photo');
    li.dataset.id = String(p.id);
    const head = el('div', 'sr-photo-head');
    head.append(el('span', 'sr-name', p.name), el('span', 'sr-status', h.status(p)),
      button('sr-photo-x', '×', t('serials.app.remove_photo', { name: p.name }), 'remove', () => h.remove(p)));
    li.append(head);
    const chips = el('div', 'sr-chips');
    for (const s of p.read ? h.serials(p) : []) {
      const c = el('span', 'sr-chip', s);
      const x = button('sr-chip-x', '×', t('serials.app.remove_serial', { serial: s, name: p.name }), 'chip', () => h.drop(p, s));
      x.dataset.serial = s;
      c.append(x);
      chips.append(c);
    }
    if (p.read && !chips.childNodes.length) chips.append(el('span', 'sr-none', t('serials.app.no_serial')));
    li.append(chips);
    const form = el('form', 'sr-add');
    const input = el('input');
    input.dataset.role = 'input';
    input.placeholder = t('serials.app.type_serial');
    input.setAttribute('aria-label', t('serials.app.add_serial', { name: p.name }));
    const btn = el('button', null, t('serials.app.add'));
    btn.type = 'submit';
    btn.dataset.role = 'add';
    form.append(input, btn);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input.value;
      if (!text.trim()) return;
      input.value = '';   // the row is built again with an empty box (a refused serial is put back below)
      if (!h.add(p, text)) input.value = text;
    });
    li.append(form);
    li.addEventListener('keydown', (e) => {
      if (e.key !== 'Delete' || e.target === input || e.defaultPrevented) return;
      e.preventDefault();
      if (e.target.dataset.role === 'chip') h.drop(p, e.target.dataset.serial); else h.remove(p);
    });
    return li;
  }

  /** Where the focus is, when it is in a row: the photo, its place in the list and the control. */
  function where() {
    const a = document.activeElement, li = a && list.contains(a) ? a.closest('li[data-id]') : null;
    if (!li) return null;
    const id = li.dataset.id;
    const chips = [...li.querySelectorAll('[data-role="chip"]')];
    return { id, old: [...list.children].indexOf(li), role: a.dataset.role, serial: a.dataset.serial, chip: chips.indexOf(a) };
  }

  function restore(f) {
    const li = list.querySelector(`li[data-id="${f.id}"]`);
    if (li) {
      const chips = li.querySelectorAll('[data-role="chip"]');
      const same = f.role === 'chip' ? [...chips].find((c) => c.dataset.serial === f.serial) : li.querySelector(`[data-role="${f.role}"]`);
      const next = same || (f.role === 'chip' && chips.length ? chips[Math.min(f.chip, chips.length - 1)] : null) || li.querySelector('[data-role="input"]');
      if (next) next.focus();
      return;
    }
    const near = list.children[Math.min(f.old, list.children.length - 1)];
    const target = near ? near.querySelector('[data-role="remove"]') : h.empty();
    if (target) target.focus();
  }

  function render(photos) {
    const focus = where();
    const keep = new Set();
    let prev = null;
    for (const p of photos) {
      const sig = h.sig(p);
      let r = rows.get(p.id);
      if (!r || r.sig !== sig) {
        const li = build(p);
        if (r) {
          li.querySelector('[data-role="input"]').value = r.li.querySelector('[data-role="input"]').value;   // what was being typed
          r.li.replaceWith(li);
        }
        r = { li, sig };
        rows.set(p.id, r);
      }
      keep.add(p.id);
      const want = prev ? prev.nextSibling : list.firstChild;
      if (want !== r.li) list.insertBefore(r.li, want);
      prev = r.li;
    }
    for (const [id, r] of rows) if (!keep.has(id)) { r.li.remove(); rows.delete(id); }
    if (focus && !list.contains(document.activeElement)) restore(focus);
  }

  /** Every row is built again on the next render (a language change). */
  function reset() { rows.clear(); list.replaceChildren(); }

  return { render, reset };
}
