/* Slop Calendar Maker: the two dialogs for the person's own dates. One date (new, or one to change): its day or days, how
 * often it comes back, whether it is a day off, and its colour. And a whole list, pasted or from a .csv file, with a count
 * of what was understood before anything is added. Classic script.
 *   CalApp.dateDialogs = { one(index?), paste(text), how(event) -> 'Every second week' } */
(function (g) {
  'use strict';
  const app = g.CalApp, Own = g.CalOwn;
  const t = (k, v) => g.SlopI18n.t('calendar-maker.date.' + k, v);
  const toast = (m) => g.SlopUI.toast(m, 3500);

  /* The choices: [id, how it is kept, asks for a number]. */
  const CHOICES = [['once', {}], ['year', { yearly: true }], ['month', { repeat: 'month' }], ['nth', { repeat: 'nth' }], ['last', { repeat: 'last' }], ['week', { repeat: 'week' }],
    ['week2', { repeat: 'week', every: 2 }], ['weeks', { repeat: 'week' }, 3], ['days', { repeat: 'day' }, 8], ['months', { repeat: 'month' }, 3], ['years', { yearly: true }, 10]];
  /** The choice that says what an own date does. */
  function choice(e) {
    const kind = Own.how(e), n = e.every || 1;
    if (kind === 'day') return 'days';
    if (kind === 'week') return n === 1 ? 'week' : n === 2 ? 'week2' : 'weeks';
    return n > 1 && (kind === 'month' || kind === 'year') ? kind + 's' : kind;
  }
  function how(e) {
    const id = choice(e);
    return CHOICES.find((c) => c[0] === id)[2] ? t('every_' + id, { n: e.every || 1 }) : t(id);
  }

  function one(index) {
    const { el, field } = app.fields;
    const old = index == null ? null : app.design.events[index];
    const e = old || { date: `${app.design.year}-01-01`, text: '', yearly: true, color: '' };
    const day = (value) => el('input', { class: 'sui-input', type: 'date', value });
    const check = (on, key) => { const box = el('input', { type: 'checkbox', checked: !!on }); return { box, row: el('label', { class: 'cm-check' }, box, el('span', {}, t(key))) }; };
    const date = day(e.date), end = day(e.end || ''), until = day(e.until || '');
    const what = el('input', { class: 'sui-input', type: 'text', maxlength: 120, autocomplete: 'off', value: e.text });
    const repeat = el('select', { class: 'sui-input' }, CHOICES.map(([id]) => el('option', { value: id }, t(id))));
    repeat.value = choice(e);
    const every = el('input', { class: 'sui-input', type: 'number', min: 1, max: 400, step: 1, inputmode: 'numeric', value: e.every || 1 });
    const off = check(e.off, 'off'), age = check(e.age, 'age');
    const color = el('input', { class: 'cm-color', type: 'color', value: e.color || '#0b63c5' });
    let colored = !!e.color;
    color.addEventListener('input', () => { colored = true; });
    const many = field(t('every'), every), stop = field(t('until'), until);
    const show = () => {
      const [id, kept, n] = CHOICES.find((c) => c[0] === repeat.value);
      many.hidden = !n; stop.hidden = id === 'once'; age.row.hidden = !kept.yearly;
    };
    repeat.addEventListener('change', () => { const n = CHOICES.find((c) => c[0] === repeat.value)[2]; if (n) every.value = n; show(); });
    show();
    const done = () => {
      const [, kept, n] = CHOICES.find((c) => c[0] === repeat.value);
      if (end.value && end.value < date.value) { toast(t('bad_end')); return false; }
      const made = Own.event(Object.assign({ date: date.value, text: what.value, color: colored ? color.value : '', end: end.value, until: until.value, skip: e.skip, off: off.box.checked, age: age.box.checked },
        kept, n ? { every: every.value } : {}));
      if (!made) { toast(t('invalid')); return false; }
      if (old) app.dates.replace(index, made); else app.dates.add([made]);
      return true;
    };
    const dlg = g.SlopUI.dialog({ title: t(old ? 'change' : 'add').replace(/…$/, ''), cls: 'cm-dlg',
      body: el('div', { class: 'cm-form' }, field(t('what'), what), el('div', { class: 'cm-row' }, field(t('date'), date), field(t('end'), end)), field(t('repeat'), repeat), many, stop,
        off.row, age.row, field(t('color'), color)),
      buttons: [{ label: g.SlopI18n.t('menu.cancel') }, { label: t(old ? 'save' : 'ok'), primary: true, act: () => done() }] });
    what.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && done()) dlg.close(true); });
    what.focus();
  }

  function paste(text) {
    const { el } = app.fields;
    const area = el('textarea', { class: 'sui-input cm-paste', rows: 9, spellcheck: 'false', 'aria-label': t('paste_title'), placeholder: t('paste_example') });
    area.value = text || '';
    const count = el('p', { class: 'sf-note', role: 'status', 'aria-live': 'polite' });
    const read = () => Own.read(area.value, { year: app.design.year, lang: app.lang() });
    const show = () => { const r = read(); count.textContent = area.value.trim() ? [t('found', { n: r.events.length }), r.skipped ? t('skipped', { n: r.skipped }) : ''].filter(Boolean).join(' · ') : ''; };
    area.addEventListener('input', show);
    show();
    g.SlopUI.dialog({ title: t('paste_title'), cls: 'cm-dlg', body: el('div', { class: 'cm-form' }, el('p', { class: 'sf-note' }, t('paste_hint')), area, count),
      buttons: [{ label: g.SlopI18n.t('menu.cancel') }, { label: t('ok'), primary: true, act: () => {
        const r = read();
        if (!r.events.length) { toast(t('none_found')); return false; }
        toast(t('added', { n: app.dates.add(r.events) }));
        return true;
      } }] });
    area.focus();
  }

  app.dateDialogs = { one, paste, how };
})(window);
