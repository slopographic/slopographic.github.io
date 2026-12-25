// SlopList: the record list every business app shows (orders, invoices, expenses, customers...). One row per record: a
// title, an amount on the right, and a line of meta (text and status chips). A click or Enter opens a row; the arrow keys,
// Home and End move between rows; right-click or the Menu key opens the row's menu (SlopCtx when the page has it, else
// SlopUI.menu). The app gives the rows; the list draws them, the count and the empty message. Styles: shared/ui/list.css.
// Opt-in multi-select (opts.select): Ctrl or Cmd click, Shift click, Space, Shift+arrows and Ctrl+A pick rows, a bar
// above the list counts them and offers the app's bulk actions (see select() below).
// Classic script. Exposes window.SlopList.mount(host, opts) -> { set(rows), rows(), focusRow(i), selected(), picks, destroy() }
// and SlopList.select(box, o), the same picking on a list the app draws itself (Slop CRM's grid).
//   opts: { key = 'id', label, count: the count line, an i18n plural family ('expenses.li.count' with '#one', '#few',
//           ...: SlopI18n.t(key, { n }) picks the form, so "2 faktury" and "5 faktur" both read right) or count(n);
//           without one "3 items" (ui.list.count),
//           empty (text, or an element such as a message with a button),
//           label and a text empty may be i18n keys (SlopI18n.label): drawn again on a language change,
//           summary (an element for the count), open(rec), menu(rec) -> SlopUI menu items,
//           row(rec) -> { title, amount, meta: [string | { chip, cls }], cls, selected (the record shown beside the list) },
//           select: { actions: [{ label, only?(rec), ask?(recs) -> Promise<bool>, run(rec) -> Result | bool | Promise }],
//                     why?(result) (a refusal's words), after?() (redraw once an action ran), onChange?(recs) } }
(function (g) {
  'use strict';
  /** A word from the shared tables (shared/i18n/ui), the key without SlopI18n. */
  const tr = (key, vars) => (globalThis.SlopI18n ? globalThis.SlopI18n.t(key, vars) : key);
  /** A word the app gave: an i18n key, a function or its own text. */
  const lab = (v) => { const I = globalThis.SlopI18n; return I && I.label ? I.label(v) : typeof v === 'function' ? v() : v; };
  const doc = g.document;

  function el(tag, cls, text) { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  /** One row's element from the app's description of it. */
  function rowEl(rec, d, key, role) {
    const r = el('div', 'sl-row' + (d.cls ? ' ' + d.cls : '') + (d.selected ? ' is-selected' : ''));
    r.setAttribute('role', role); r.tabIndex = -1; r.dataset.key = String(rec[key]);
    if (d.selected) r.setAttribute('aria-current', 'true');
    r.append(el('span', 'sl-title', d.title || ''));
    if (d.amount != null) r.append(el('span', 'sl-amount', d.amount));
    const meta = (d.meta || []).filter((m) => m != null && m !== '');
    if (meta.length) {
      const m = el('div', 'sl-meta');
      for (const x of meta) m.append(typeof x === 'string' ? el('span', null, x) : el('span', 'sl-chip' + (x.cls ? ' ' + x.cls : ''), x.chip));
      r.append(m);
    }
    return r;
  }

  /* ---------- picking rows (multi-select) ---------- */
  /**
   * Picks rows for bulk actions on box, whose rows (its children) carry data-key or data-id. A plain click opens as before
   * and drops the picks; Ctrl or Cmd click adds or removes a row; Shift click picks the range from the last clicked row
   * (Ctrl+Shift adds it); while rows are picked a tap (touch, pen) toggles. On a row: Space toggles, Shift+ArrowUp/Down
   * extends from the anchor, Ctrl+A picks every row, Escape drops the picks. A field or link inside a row keeps its keys.
   *   o: { keys() -> the row keys in order, onChange(keys), focus(key) (puts the keyboard on a row), aria (picked rows
   *        say aria-selected: the box is a listbox), handle: a selector inside a row whose click always toggles (a row's
   *        own checkbox, which the app paints from onChange) }
   *   -> { keys(), has(k), set(keys, quiet), toggle(k), all(), clear(), prune(), paint(), destroy() }
   *   set(keys, true) takes the app's own picks without calling onChange back.
   */
  function select(box, o = {}) {
    let picked = new Set(), anchor = null, touch = false;
    const rowOf = (n) => { while (n && n.parentElement !== box) n = n.parentElement; return n && n.dataset ? n : null; };
    const keyOf = (n) => { const r = rowOf(n); return r ? r.dataset.key || r.dataset.id || null : null; };
    const order = () => (o.keys ? o.keys().map(String) : [...box.children].map(keyOf).filter((k) => k != null));   // compat-ok: keys() is the app's array
    function paint() {
      for (const r of box.children) {
        const k = keyOf(r); if (k == null) continue;
        r.classList.toggle('is-picked', picked.has(k));
        if (o.aria) r.setAttribute('aria-selected', String(picked.has(k)));
      }
    }
    const changed = () => { paint(); if (o.onChange) o.onChange([...picked]); };
    const set = (keys, quiet) => { picked = new Set([...keys].map(String)); if (quiet) paint(); else changed(); };
    function toggle(k) { k = String(k); if (!picked.delete(k)) picked.add(k); anchor = k; changed(); }
    function range(a, b) { const ks = order(), i = ks.indexOf(a), j = ks.indexOf(b); return i < 0 || j < 0 ? [b] : ks.slice(Math.min(i, j), Math.max(i, j) + 1); }
    const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    const own = (e) => !!(e.target.closest && e.target.closest('input, select, textarea, a[href], [contenteditable="true"]'));
    const onDown = (e) => {
      touch = e.pointerType === 'touch' || e.pointerType === 'pen';
      if (e.shiftKey && !touch && keyOf(e.target) != null && !own(e)) e.preventDefault();   // a Shift click picks rows, it does not select their text
    };
    const onClick = (e) => {
      const k = keyOf(e.target);
      if (k == null) return;
      const mod = e.metaKey || e.ctrlKey;
      if (o.handle && e.target.closest(o.handle)) {   // not cancelled: a checkbox keeps the state the app paints
        e.stopImmediatePropagation();
        if (e.shiftKey && anchor != null) set(range(anchor, k)); else toggle(k);
        return;
      }
      if (own(e)) return;
      if (e.shiftKey && anchor != null) { stop(e); set(mod ? [...picked, ...range(anchor, k)] : range(anchor, k)); return; }
      if (mod || (touch && picked.size)) { stop(e); toggle(k); return; }
      anchor = k;
      if (picked.size) set([]);   // a plain click opens the row (the app's own click), and the picks go
    };
    const onKey = (e) => {
      touch = false;
      const k = keyOf(e.target);
      if (k == null || own(e) || e.altKey) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === ' ' && !mod) { stop(e); toggle(k); }
      else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.shiftKey && !mod) {
        stop(e);
        const ks = order(), i = ks.indexOf(k), to = ks[Math.max(0, Math.min(ks.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (anchor == null || !picked.has(anchor)) anchor = k;
        set(range(anchor, to));
        if (o.focus) o.focus(to);
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'a') { stop(e); set(order()); }
      else if (e.key === 'Escape' && picked.size) { stop(e); set([]); }
    };
    box.addEventListener('pointerdown', onDown, true);
    box.addEventListener('click', onClick, true);
    box.addEventListener('keydown', onKey, true);
    return {
      keys: () => [...picked], has: (k) => picked.has(String(k)), set, toggle, all: () => set(order()), clear: () => set([]), paint,
      /** Drops the picks whose rows are gone (after a redraw) and paints the rows again. */
      prune() { const live = new Set(order()); const before = picked.size; picked = new Set([...picked].filter((k) => live.has(k))); if (picked.size !== before) changed(); else paint(); },
      destroy() { box.removeEventListener('pointerdown', onDown, true); box.removeEventListener('click', onClick, true); box.removeEventListener('keydown', onKey, true); },
    };
  }

  /** The bar over a list with picks: how many, the app's bulk actions (each on the picked rows it applies to) and Clear. */
  function bulkBar(cfg, picks, recsOf) {
    const bar = el('div', 'sl-bulk');
    bar.setAttribute('role', 'toolbar'); bar.hidden = true;
    let busy = false;
    async function bulk(a, todo) {
      if (busy || (a.ask && !(await a.ask(todo)))) return;
      busy = true;
      let done = 0, why = '';
      try {
        for (const rec of todo) {
          let r; try { r = await a.run(rec); } catch (err) { r = { ok: false, error: err && err.message }; }
          if (r === false || (r && r.ok === false)) { if (!why) why = cfg.why ? cfg.why(r) : (r && r.error) || ''; } else done++;
        }
      } finally { busy = false; }
      const what = lab(a.label), total = todo.length;
      if (g.SlopUI) g.SlopUI.toast(tr(done < total && why ? 'ui.list.bulk_part' : 'ui.list.bulk_done', { what, done, total, why }), 4000);
      if (cfg.after) cfg.after();
    }
    function paint() {
      const recs = recsOf(picks.keys());
      bar.hidden = !recs.length;
      bar.setAttribute('aria-label', tr('ui.list.bulk_label'));
      if (!recs.length) { bar.replaceChildren(); return; }
      const btn = (text, run, cls) => { const b = el('button', 'sui-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.addEventListener('click', run); return b; };
      const acts = (cfg.actions || []).map((a) => {
        const todo = a.only ? recs.filter(a.only) : recs;
        return todo.length ? btn(todo.length < recs.length ? `${lab(a.label)} (${todo.length})` : lab(a.label), () => bulk(a, todo), a.danger ? 'sui-danger' : '') : null;
      }).filter(Boolean);
      bar.replaceChildren(el('span', 'sl-bulk-n', tr('ui.list.n_picked', { n: recs.length })), ...acts, btn(tr('ui.list.clear_picks'), () => picks.clear(), 'sl-bulk-clear'));
    }
    return { bar, paint };
  }

  function mount(host, opts = {}) {
    const key = opts.key || 'id';
    const box = el('div', 'sl-list' + (opts.open ? '' : ' is-static'));
    const own = !(opts.empty && opts.empty.nodeType), empty = own ? el('p', 'sl-empty') : opts.empty;
    /** "3 expenses": the app's plural family (a key, or a function of n), else "3 items". */
    const countText = (n) => (typeof opts.count === 'function' ? opts.count(n) : tr(opts.count || 'ui.list.count', { n }));
    box.setAttribute('role', opts.select ? 'listbox' : 'list');   // picked rows are options, aria-selected
    if (opts.select) box.setAttribute('aria-multiselectable', 'true');
    let recs = [], drawn = false;   // drawn: set() has run (the count shows from then on)
    /** The list's own words, in the current language (again on every switch). */
    function words() {
      if (opts.label) box.setAttribute('aria-label', lab(opts.label));
      if (own) empty.textContent = opts.empty ? lab(opts.empty) : tr('ui.list.empty_any');
      if (opts.summary && drawn) opts.summary.textContent = countText(recs.length);
    }
    words();
    const I = g.SlopI18n, offLang = I && I.on ? I.on(() => { words(); if (bulk) bulk.paint(); }) : null;
    empty.hidden = true;
    let byKey = new Map(), active = 0;
    const selected = () => (picks ? picks.keys().map((k) => byKey.get(k)).filter(Boolean) : []);   // compat-ok: picks.keys() is an array
    const picks = opts.select ? select(box, { aria: true, keys: () => recs.map((r) => String(r[key])),
      focus: (k) => focusRow(recs.findIndex((r) => String(r[key]) === k)),
      onChange: () => { bulk.paint(); if (opts.select.onChange) opts.select.onChange(selected()); } }) : null;
    const bulk = picks ? bulkBar(opts.select, picks, () => selected()) : null;
    host.replaceChildren(...(bulk ? [bulk.bar] : []), box, empty);

    const rowsEls = () => [...box.children];
    const recOf = (node) => { const r = node && node.closest ? node.closest('.sl-row') : null; return r ? byKey.get(r.dataset.key) : null; };
    /** Moves the keyboard focus to row i (one row is tabbable at a time). */
    function focusRow(i, focus = true) {
      const els = rowsEls(); if (!els.length) return;
      active = Math.max(0, Math.min(els.length - 1, i));
      els.forEach((n, j) => { n.tabIndex = j === active ? 0 : -1; });
      if (focus) els[active].focus();
    }
    /** The row's menu; with picking on, it ends with Select or Deselect (the way in on a touch screen: a long press). */
    function menuOf(rec) {
      const items = opts.menu ? opts.menu(rec) : null, k = String(rec[key]);
      if (!picks) return items;
      return (items || []).concat(items && items.length ? ['-'] : [], [{ label: tr(picks.has(k) ? 'ui.list.unpick' : 'ui.list.pick'), act: () => picks.toggle(k) }]);
    }
    function openMenu(rec, x, y) {
      const items = menuOf(rec);
      if (items && items.length && g.SlopUI) g.SlopUI.menu(items, x, y);
    }

    box.addEventListener('click', (e) => { const rec = recOf(e.target); if (rec && opts.open) opts.open(rec); });
    box.addEventListener('keydown', (e) => {
      const els = rowsEls(), i = els.indexOf(e.target);
      if (i < 0) return;
      const rec = byKey.get(e.target.dataset.key);
      if (e.key === 'Enter' && opts.open) { e.preventDefault(); opts.open(rec); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); focusRow(i + (e.key === 'ArrowDown' ? 1 : -1)); }
      else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); focusRow(e.key === 'Home' ? 0 : els.length - 1); }
      else if (!g.SlopCtx && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) {
        e.preventDefault(); const b = e.target.getBoundingClientRect(); openMenu(rec, b.left + 16, b.bottom);
      }
    });
    if ((opts.menu || picks) && g.SlopCtx) g.SlopCtx.bind(box, (t) => { const rec = recOf(t); return rec ? menuOf(rec) : null; });
    else if (opts.menu || picks) box.addEventListener('contextmenu', (e) => { const rec = recOf(e.target); if (rec) { e.preventDefault(); openMenu(rec, e.clientX, e.clientY); } });

    /** Draws the rows (in the given order), the count and the empty message. Keeps the focused row where it can. */
    function set(list) {
      const had = box.contains(doc.activeElement);
      recs = list || []; drawn = true; byKey = new Map(recs.map((r) => [String(r[key]), r]));
      box.replaceChildren(...recs.map((r) => rowEl(r, opts.row ? opts.row(r) : { title: String(r[key]) }, key, picks ? 'option' : 'listitem')));
      if (picks) { picks.prune(); bulk.paint(); }   // picks of rows still shown stay; the bar follows their new state
      empty.hidden = recs.length > 0;
      if (opts.summary) opts.summary.textContent = countText(recs.length);
      focusRow(Math.min(active, recs.length - 1), had);
    }

    return { set, rows: () => recs.slice(), focusRow, element: box, selected, picks,
      destroy() { if (offLang) offLang(); if (picks) picks.destroy(); host.replaceChildren(); } };
  }

  g.SlopList = { mount, select };
})(typeof window !== 'undefined' ? window : globalThis);
