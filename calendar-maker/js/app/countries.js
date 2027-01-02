/* Slop Calendar Maker: which countries' holidays are shown. The chosen ones with their regions in the panel, and a dialog
 * to search all of them. Classic script.  CalApp.countries = { build() -> element, pick() -> Promise, add(cc, region) } */
(function (g) {
  'use strict';
  const app = g.CalApp, H = g.SlopHolidays, MAX = 8;
  let meta = null;
  const chosen = (cc) => app.design.countries.some((c) => c.cc === cc);
  const toast = (m) => g.SlopUI.toast(m, 3500);

  async function add(cc, region) {
    const { t } = app.fields;
    meta = meta || (await H.index());
    const code = String(cc || '').toUpperCase();
    if (!meta || !meta.countries[code]) return false;
    const others = app.design.countries.filter((c) => c.cc !== code);
    if (others.length >= MAX) { toast(t('calendar-maker.hol.max', { n: MAX })); return false; }
    const known = meta.countries[code].s || {};
    app.set({ countries: [...others, { cc: code, region: region && known[region] ? region : '' }] });
    return true;
  }
  const remove = (cc) => app.set({ countries: app.design.countries.filter((c) => c.cc !== cc) });

  /** Lower case without accents, so "osterreich" finds Österreich. */
  const plain = (s) => String(s).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
  const namer = (lang) => { try { return new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' }); } catch (e) { return null; } };

  /** What a country answers to: its name in this page's and the calendar's language, in English, in its own language and
   * in every language the site speaks, and its code. */
  function names() {
    const shared = [g.SlopI18n.get(), app.lang(), 'en', ...(g.SlopI18n.LANGS || []).map((l) => l.code || l)].map(namer).filter(Boolean);
    return (cc) => {
      const own = namer(String((meta.countries[cc] || {}).l || 'en').split(',')[0].trim().replace('_', '-'));
      return plain([cc, ...new Set([...shared, own].map((d) => { try { return d && d.of(cc); } catch (e) { return ''; } }))].join(' | '));
    };
  }

  /** The faith calendars and other days, findable in the same search. */
  function otherDays() {
    const { el } = app.fields;
    const sv = (g.SlopI18n.get() || '').startsWith('sv');
    return [['sets', g.SlopFaiths.SETS], ['extras', g.SlopHolidays.EXTRAS]].flatMap(([key, items]) => items.map((item) => {
      const box = el('input', { type: 'checkbox', checked: app.design[key].includes(item.id), onchange: () => app.set({ [key]: box.checked ? [...app.design[key], item.id] : app.design[key].filter((x) => x !== item.id) }) });
      return el('label', { class: 'cm-check cm-other', 'data-name': plain([item.en, item.sv, item.id].join(' | ')), hidden: true }, box, el('span', {}, sv ? item.sv : item.en));
    }));
  }

  /** Regions are offered while searching: "California", "Bayern", "Skåne". */
  function regions(q) {
    const { el, t } = app.fields, out = [];
    for (const [cc, c] of Object.entries(meta.countries)) {
      for (const [code, label] of Object.entries(c.s || {})) {
        if (out.length >= 30) return out;
        if (!plain(label).includes(q)) continue;
        out.push(el('button', { type: 'button', class: 'sui-btn cm-region', onclick: () => add(cc, code).then((ok) => { if (ok) toast(t('calendar-maker.hol.added', { name: label })); }) }, label + ' · ' + app.countryName(cc)));
      }
    }
    return out;
  }

  /** The days of the chosen countries whose name has these letters: "Midsommardagen: 26 juni 2027", already in the calendar. */
  async function days(q) {
    const d = app.design, { el } = app.fields, lang = app.lang(), out = [];
    const items = await H.collect({ from: `${d.year}-01-01`, to: `${d.year}-12-31`, countries: d.countries, observances: d.observances, sets: d.sets, extras: d.extras.filter((x) => x !== 'moon') });
    for (const x of items) {
      if (out.length >= 6 || ![x.local, x.en, x.sv].some((name) => name && plain(name).includes(q))) continue;
      const when = new Intl.DateTimeFormat(g.SlopI18n.get(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(x.date + 'T12:00:00Z'));
      out.push(el('p', { class: 'sf-note' }, app.fields.t('calendar-maker.hol.shown', { name: (lang.startsWith('sv') && x.sv) || x.local || x.en, date: when })));
    }
    return out;
  }

  async function pick() {
    const { el, t } = app.fields;
    meta = meta || (await H.index());
    if (!meta) { toast(t('calendar-maker.done.failed', { why: 'vendor/holidays' })); return; }
    const all = Object.keys(meta.countries).map((cc) => [cc, app.countryName(cc)]).sort((a, b) => a[1].localeCompare(b[1], g.SlopI18n.get()));
    const answers = names();
    const list = el('div', { class: 'cm-countries' }, all.map(([cc, name]) => {
      const box = el('input', { type: 'checkbox', value: cc, checked: chosen(cc), onchange: () => { if (box.checked) add(cc).then((ok) => { if (!ok) box.checked = false; }); else remove(cc); } });
      return el('label', { class: 'cm-check', 'data-name': answers(cc) }, box, el('span', {}, name));
    }));
    list.append(...otherDays());
    const found = el('div', { class: 'cm-regions' }), none = el('p', { class: 'sf-note', role: 'status', hidden: true });
    const search = el('input', { class: 'sui-input', type: 'search', placeholder: t('calendar-maker.hol.search'), 'aria-label': t('calendar-maker.hol.search'), autocomplete: 'off',
      oninput: () => {
        const q = plain(search.value.trim());
        for (const row of list.children) row.hidden = row.classList.contains('cm-other') ? q.length < 2 || !row.dataset.name.includes(q) : !!q && !row.dataset.name.includes(q);
        const places = q.length >= 3 ? regions(q) : [];
        found.replaceChildren(...places);
        const empty = () => { none.hidden = !q || found.children.length > 0 || [...list.children].some((row) => !row.hidden); none.textContent = t('calendar-maker.hol.no_match', { text: search.value.trim() }); };
        empty();
        if (q.length >= 3) days(q).then((rows) => { if (plain(search.value.trim()) === q) { found.replaceChildren(...rows, ...places); empty(); } }, () => {});
      } });
    g.SlopUI.dialog({ title: t('calendar-maker.hol.pick_title'), cls: 'cm-dlg', body: el('div', { class: 'cm-pick' }, search, found, none, list), buttons: [{ label: t('menu.ok'), primary: true }] });
    search.focus();
  }

  function build() {
    const { el, t, bound } = app.fields;
    const host = el('div', { class: 'cm-chips' });
    let shape = '';
    const paint = () => {
      const now = JSON.stringify([app.design.countries, !!meta]);
      if (now === shape) return;
      shape = now;
      if (!app.design.countries.length) { host.replaceChildren(el('p', { class: 'sf-note' }, t('calendar-maker.hol.none'))); return; }
      if (!meta) H.index().then((m) => { meta = m; if (m) paint(); });
      host.replaceChildren(...app.design.countries.map((c) => {
        const name = app.countryName(c.cc), regions = meta && meta.countries[c.cc] && meta.countries[c.cc].s;
        const region = regions ? el('select', { class: 'sui-input', 'aria-label': t('calendar-maker.hol.region', { name }),
          onchange: () => app.set({ countries: app.design.countries.map((x) => (x.cc === c.cc ? { cc: x.cc, region: region.value } : x)) }) },
          el('option', { value: '' }, t('calendar-maker.hol.region_all')),
          Object.entries(regions).sort((a, b) => a[1].localeCompare(b[1])).map(([code, label]) => el('option', { value: code }, label))) : null;
        if (region) region.value = c.region;
        return el('div', { class: 'cm-chip' }, el('span', { class: 'cm-chip-name' }, name),
          el('button', { type: 'button', class: 'cm-x', 'aria-label': t('calendar-maker.hol.remove', { name }), title: t('calendar-maker.hol.remove', { name }), onclick: () => remove(c.cc) }, '×'), region);
      }));
    };
    bound(paint);
    return el('div', {}, host, el('button', { type: 'button', class: 'sui-btn cm-wide', onclick: pick }, t('calendar-maker.hol.add')));
  }

  app.countries = { build, pick, add, remove };
})(window);
