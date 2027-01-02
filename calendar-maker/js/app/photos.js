/* Slop Calendar Maker: the Pictures section: a slot for every month. An empty one takes a picture for that month; a filled
 * one opens it, to choose what shows of it in the frame, move it to another month, change or remove it. Classic script.
 *   CalApp.photoUI = { build() -> [elements], edit(index), choose(index) -> Promise } */
(function (g) {
  'use strict';
  const app = g.CalApp;
  const t = (k, v) => g.SlopI18n.t('calendar-maker.pic.' + k, v);
  const monthName = (m) => new Intl.DateTimeFormat(g.SlopI18n.get(), { month: 'long', timeZone: 'UTC', calendar: 'gregory' }).format(Date.UTC(2023, m - 1, 15));
  const months = () => g.CalDesign.months(app.design);
  const nameOf = (i) => { const m = months()[i]; return m ? monthName(m.m) : String(i + 1); };
  const again = (what) => g.SlopUndo.toast(what, () => app.undo());

  let wanted = 0;
  /** Asks for a picture for one month. */
  function choose(index) {
    wanted = index;
    const to = g.SlopIntake.part({ id: 'calendar-maker.month', limit: 1, accept: { types: ['image/*'], exts: ['.heic'], noun: 'calendar-maker.pic.noun' },
      process: async (file) => {
        if (!(await app.setPhoto(wanted, file))) throw new Error(t('unread', { name: file.name }));
        if (app.design.photo === 'none') app.set({ photo: 'top' });
      } });
    return g.SlopIntake.pick({ to, accept: 'image/*,.heic', multiple: false });
  }
  function remove(index) { const name = nameOf(index); app.setPhoto(index, null).then(() => again(t('removed', { name }))); }

  /** The picture in its frame, dragged to choose the part that shows. */
  function frame(index) {
    const { el } = app.fields, p = app.photos[index], f = app.photoFrame || { w: 4, h: 3 };
    let at = app.photoSpot(p, f.w, f.h), from = null;
    const img = el('img', { src: p.url, alt: '', draggable: 'false' });
    const box = el('div', { class: 'cm-crop', role: 'group', tabindex: 0, 'aria-label': t('drag'), style: `aspect-ratio:${f.w} / ${f.h}` }, img);
    const show = () => { img.style.objectPosition = `${at.x * 100}% ${at.y * 100}%`; };
    /** By so many px of the frame: the picture follows the finger. */
    const move = (start, dx, dy) => {
      const r = box.getBoundingClientRect(), w = p.image.naturalWidth, h = p.image.naturalHeight, scale = Math.max(r.width / w, r.height / h);
      const hang = (size, room) => size * scale - room, part = (v, d, over) => (over > 1 ? Math.min(1, Math.max(0, v - d / over)) : v);
      at = { x: part(start.x, dx, hang(w, r.width)), y: part(start.y, dy, hang(h, r.height)) };
      show();
    };
    box.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY, at }; try { box.setPointerCapture(e.pointerId); } catch (err) { /* a test's event */ } });   // touch-ok: .cm-crop has touch-action: none
    box.addEventListener('pointermove', (e) => { if (from) move(from.at, e.clientX - from.x, e.clientY - from.y); });
    for (const end of ['pointerup', 'pointercancel']) box.addEventListener(end, () => { if (from) { from = null; app.setPhotoAt(index, at); } });
    box.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key];
      if (!by) return;
      e.preventDefault();
      move(at, by[0], by[1]);
      app.setPhotoAt(index, at);
    });
    show();
    return box;
  }

  function edit(index) {
    if (!app.photos[index]) { choose(index); return; }
    const { el, field } = app.fields, name = nameOf(index);
    let dlg = null;
    const to = el('select', { class: 'sui-input', onchange: () => { app.movePhoto(index, Number(to.value)); dlg.close(true); } },
      months().slice(0, 24).map((m, i) => el('option', { value: i }, monthName(m.m) + (app.photos[i] && i !== index ? ' ⇄' : ''))));
    to.value = String(index);
    dlg = g.SlopUI.dialog({ title: t('for', { name }), cls: 'cm-dlg', body: el('div', { class: 'cm-form' }, frame(index), el('p', { class: 'sf-note' }, t('drag')), field(t('month'), to)),
      buttons: [{ label: t('take_away'), act: () => remove(index) }, { label: t('replace'), act: () => { choose(index); } }, { label: g.SlopI18n.t('menu.ok'), primary: true }] });
  }

  function build() {
    const { el, field, bound, select } = app.fields;
    const slots = el('div', { class: 'cm-photos' });
    const paint = () => slots.replaceChildren(...months().slice(0, 24).map((m, i) => {
      const p = app.photos[i], label = monthName(m.m);
      if (!p) return el('button', { type: 'button', class: 'cm-photo cm-photo-empty', 'data-month': i, 'aria-label': t('add_to', { name: label }), title: t('add_to', { name: label }), onclick: () => choose(i) }, el('span', {}, '+ ' + label));
      const at = app.photoSpot(p, 4, 3);
      return el('div', { class: 'cm-photo', 'data-month': i },
        el('button', { type: 'button', class: 'cm-photo-open', 'aria-label': t('edit', { name: label }), title: t('edit', { name: label }), onclick: () => edit(i) },
          el('img', { src: p.url, alt: '', style: `object-position:${at.x * 100}% ${at.y * 100}%` }), el('span', { class: 'cm-photo-name' }, label)),
        el('button', { type: 'button', class: 'cm-x', 'aria-label': t('remove', { name: label }), title: t('remove', { name: label }), onclick: () => remove(i) }, '×'));
    }));
    const clear = el('button', { type: 'button', class: 'sui-btn cm-wide cm-clear', onclick: async () => {
      if (!(await g.SlopUI.confirm(t('clear'), t('clear_text')))) return;
      app.clearPhotos();
      app.set({ photo: 'none' });
    } }, t('clear'));
    let drawn = '';
    bound(() => {   // only when a picture or a month changed: a redraw would take the focus from the slots
      const d = app.design, now = [g.SlopI18n.get(), d.year, d.start, d.count, ...Array.from(app.photos, (p) => (p ? p.url + JSON.stringify(p.at || '') : ''))].join('|');
      if (now !== drawn) { drawn = now; paint(); }
      clear.hidden = !app.photos.some(Boolean);
    });
    return [
      field(t('layout'), select(['none', 'top', 'left'].map((v) => [v, t(v)]), () => app.design.photo, (v) => app.set({ photo: v }))),
      el('button', { type: 'button', class: 'sui-btn cm-wide', onclick: () => g.SlopIntake.pick({ to: 'calendar-maker', accept: 'image/*,.heic', multiple: true }) }, t('add')),
      el('p', { class: 'sf-note' }, t('note')), slots, clear,
    ];
  }

  app.photoUI = { build, edit, choose };
})(window);
