/* Slop Calendar Maker: the right panel (shared/frame): style, calendar, holidays, look, paper, pictures, your dates and
 * the watermark, with Download PDF stuck to its foot. Built once per language; values follow the design after each change.
 * Classic script.  CalApp.panel = { build(frame), sync(), footer() } */
(function (g) {
  'use strict';
  const app = g.CalApp, D = g.CalDesign, $ = (id) => document.getElementById(id);
  const t = (k, v) => g.SlopI18n.t(k, v);
  const LANGS = 'en-GB en-US sv-SE nb-NO da-DK fi-FI is-IS de-DE fr-FR es-ES es-MX pt-BR pt-PT it-IT nl-NL pl-PL cs-CZ sk-SK hu-HU ro-RO bg-BG hr-HR sl-SI sr-RS el-GR tr-TR ru-RU uk-UA et-EE lv-LV lt-LT ar-SA ar-EG he-IL fa-IR hi-IN bn-BD th-TH vi-VN id-ID ms-MY sw-KE ja-JP zh-CN zh-TW ko-KR'.split(' ');
  let panel = null;

  const languageName = (tag) => { try { return new Intl.DisplayNames([g.SlopI18n.get()], { type: 'language' }).of(tag); } catch (e) { return tag; } };
  const monthName = (m) => new Intl.DateTimeFormat(g.SlopI18n.get(), { month: 'long', timeZone: 'UTC', calendar: 'gregory' }).format(Date.UTC(2023, m - 1, 15));
  const dayName = (d) => new Intl.DateTimeFormat(g.SlopI18n.get(), { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2023, 0, 1 + d));

  /** A setting chosen from a list: [value, label]. */
  const pick = (key, options, cast = (v) => v) => app.fields.select(options, () => app.design[key], (v) => app.set({ [key]: cast(v) }));
  const num = (key, min, max) => app.fields.number(() => app.design[key], (v) => app.set({ [key]: v }), min, max);
  /** A size as a slider, in percent of the usual. */
  function slider(label, get, set, min, max) {
    const { el, bound } = app.fields;
    const node = el('input', { class: 'cm-range', type: 'range', min, max, step: 5, 'aria-label': label });
    const out = el('output', { class: 'cm-range-out' });
    node.addEventListener('input', () => { out.textContent = node.value + ' %'; });
    node.addEventListener('change', () => set(Number(node.value)));
    bound(() => { node.value = String(get()); out.textContent = get() + ' %'; });
    return el('div', { class: 'cm-slider' }, node, out);
  }
  const widthOf = (i) => app.design.colSizes[i] || 100;
  const setWidth = (i, v) => app.set({ colSizes: app.design.columns.map((c, k) => (k === i ? v : widthOf(k))) });
  /** Several of a list, as checkboxes. */
  function several(key, items) {
    const { el, bound } = app.fields;
    return el('div', { class: 'cm-several' }, items.map((item) => {
      const box = el('input', { type: 'checkbox', onchange: () => app.set({ [key]: box.checked ? [...app.design[key], item.id] : app.design[key].filter((x) => x !== item.id) }) });
      bound(() => { box.checked = app.design[key].includes(item.id); });
      return el('label', { class: 'cm-check' }, box, el('span', {}, (g.SlopI18n.get() || '').startsWith('sv') ? item.sv : item.en));
    }));
  }
  const more = (label, ...kids) => app.fields.el('details', { class: 'cm-more' }, app.fields.el('summary', {}, label), ...kids);

  function style() {
    const { field, bound } = app.fields;
    const art = pick('art', D.ARTS.map((a) => [a, t('calendar-maker.art.' + (a || 'none'))]));
    const place = field(t('calendar-maker.art.place'), pick('artPlace', [['banner', t('calendar-maker.art.banner')], ['corners', t('calendar-maker.art.corners')]]));
    bound(() => { const s = g.SlopArt.STYLES.find((x) => x.id === app.design.art); place.hidden = !s || !s.corners; });
    const size = field(t('calendar-maker.art.size'), slider(t('calendar-maker.art.size'), () => app.design.picture, (v) => app.set({ picture: v }), 50, 150));
    bound(() => { const d = app.design; size.hidden = d.layout === 'week' || (d.photo === 'none' && (!d.art || d.artPlace !== 'banner')); });
    const dates = field(t('calendar-maker.look.date_size'), slider(t('calendar-maker.look.date_size'), () => app.design.numberSize, (v) => app.set({ numberSize: v }), 60, 220));
    return [app.looks.build(), field(t('calendar-maker.art.label'), art), place, size, dates];
  }

  /** What the list, planner and birthday layouts add: columns, halves, months to a page. */
  function options(host) {
    const { el, field, check, number, select, bound } = app.fields;
    const word = (k) => t('calendar-maker.cols.' + k);
    const SETS = { family: ['', '', '', '', ''], notes: [''], daytimes: ['morning', 'afternoon', 'evening'], meals: ['breakfast', 'lunch', 'dinner'], work: ['work', 'home'], habits: ['', '', '', '', '', ''] };
    const names = (id) => SETS[id].map((k) => (k ? word(k) : ''));
    const match = () => Object.keys(SETS).find((id) => app.design.boxes === (id === 'habits') && JSON.stringify(app.design.columns) === JSON.stringify(names(id))) || '';
    const preset = select([...Object.keys(SETS).map((id) => [id, t('calendar-maker.list.' + id)]), ['', t('calendar-maker.list.own')]], match,
      (id) => { if (id) app.set({ columns: names(id), boxes: id === 'habits' }); });
    const count = number(() => app.design.columns.length, (n) => app.set({ columns: Array.from({ length: Math.min(8, Math.max(1, n)) }, (_, i) => app.design.columns[i] || '') }), 1, 8);
    const inputs = el('div', { class: 'cm-cols' });
    bound(() => {
      while (inputs.children.length > app.design.columns.length) inputs.lastChild.remove();
      app.design.columns.forEach((value, i) => {
        let row = inputs.children[i], input = row && row.querySelector('input[type="text"]');
        if (!row) {
          input = el('input', { class: 'sui-input', type: 'text', maxlength: 24, placeholder: t('calendar-maker.list.name', { n: i + 1 }), 'aria-label': t('calendar-maker.list.name', { n: i + 1 }),
            onchange: () => app.set({ columns: app.design.columns.map((c, k) => (k === i ? input.value : c)) }) });
          row = el('div', { class: 'cm-col' }, input, slider(t('calendar-maker.list.width', { n: i + 1 }), () => widthOf(i), (v) => setWidth(i, v), 40, 300));
          inputs.append(row);
        }
        if (document.activeElement !== input) input.value = value;
        row.querySelector('input[type="range"]').value = String(widthOf(i));
        row.querySelector('output').textContent = widthOf(i) + ' %';
      });
    });
    const side = pick('dateSide', [['start', t('calendar-maker.list.date_start')], ['end', t('calendar-maker.list.date_end')]]);
    const tall = select([1, 2, 3].map((n) => [n, t('calendar-maker.list.height_' + n)]), () => app.design.monthPages, (v) => app.set({ monthPages: Number(v) }));
    const list = el('div', { class: 'cm-group' }, field(t('calendar-maker.list.preset'), preset), field(t('calendar-maker.list.count'), count), inputs,
      check('boxes', t('calendar-maker.list.boxes')), check('headRow', t('calendar-maker.list.head_row')), check('halves', t('calendar-maker.list.halves')), field(t('calendar-maker.list.height'), tall), field(t('calendar-maker.list.sub_size'), slider(t('calendar-maker.list.sub_size'), () => app.design.subSize, (v) => app.set({ subSize: v }), 50, 100)),
      field(t('calendar-maker.list.date_side'), side),
      field(t('calendar-maker.list.date_size'), slider(t('calendar-maker.list.date_size'), () => app.design.dateSize, (v) => app.set({ dateSize: v }), 60, 200)), el('p', { class: 'sf-note' }, t('calendar-maker.list.hint')));
    const per = (values) => select(values.map((v) => [v, v ? String(v) : t('calendar-maker.list.per_auto')]), () => Math.min(values[values.length - 1], app.design.perPage), (v) => app.set({ perPage: Number(v) }));
    const planner = field(t('calendar-maker.list.per_page'), per([0, 1, 2, 3, 4, 6, 12])), birthday = field(t('calendar-maker.list.per_page'), per([0, 1, 2, 3]));
    bound(() => {
      const layout = app.design.layout;
      list.hidden = layout !== 'list'; planner.hidden = layout !== 'planner'; birthday.hidden = layout !== 'birthday';
      const section = host.querySelector('.cm-sec-options');
      if (section) section.hidden = !['list', 'planner', 'birthday'].includes(layout);
    });
    return [list, planner, birthday];
  }

  /** Own words for printed names, one "as printed = own" a line. */
  function renames() {
    const { el, bound } = app.fields;
    const area = el('textarea', { class: 'sui-input cm-renames', rows: 4, maxlength: 4000, spellcheck: 'false', 'aria-label': t('calendar-maker.cal.renames'),
      placeholder: t('calendar-maker.cal.renames_example'), onchange: () => app.set({ renames: area.value }) });
    bound(() => { if (document.activeElement !== area) area.value = app.design.renames; });
    return area;
  }

  function calendar() {
    const { field, text, check, bound } = app.fields;
    const only = (key, layout) => { const row = check(key, t('calendar-maker.cal.' + key)); bound(() => { row.hidden = app.design.layout !== layout; }); return row; };
    const weeks = [['auto', t('calendar-maker.cal.week_auto')], ...[1, 2, 3, 4, 5, 6, 0].map((d) => [d, dayName(d)])];
    return [
      field(t('calendar-maker.cal.year'), num('year', 1900, 2100)),
      field(t('calendar-maker.cal.start'), pick('start', Array.from({ length: 12 }, (_, i) => [i + 1, monthName(i + 1)]), Number)),
      field(t('calendar-maker.cal.count'), num('count', 1, 24)),
      field(t('calendar-maker.cal.lang'), pick('lang', [['', t('calendar-maker.cal.lang_auto')], ...LANGS.map((l) => [l, languageName(l)])])),
      field(t('calendar-maker.cal.week_start'), pick('weekStart', weeks, (v) => (v === 'auto' ? v : Number(v)))),
      field(t('calendar-maker.cal.day_names'), pick('dayNames', ['auto', 'long', 'short', 'letter'].map((v) => [v, t('calendar-maker.cal.day_names_' + v)]))),
      field(t('calendar-maker.cal.week_nums'), pick('weekNums', ['off', 'iso', 'us'].map((v) => [v, t('calendar-maker.cal.week_' + v)]))),
      field(t('calendar-maker.cal.title'), text(() => app.design.title, (v) => app.set({ title: v }), t('calendar-maker.cal.title_hint'))),
      only('cover', 'month'), only('undated', 'week'),
      more(t('calendar-maker.cal.renames'), renames(), app.fields.el('p', { class: 'sf-note' }, t('calendar-maker.cal.renames_hint'))),
    ];
  }

  function holidays() {
    const { field, check } = app.fields;
    return [
      app.countries.build(),
      field(t('calendar-maker.hol.names'), pick('names', ['auto', 'local', 'english'].map((v) => [v, t('calendar-maker.hol.names_' + v)]))),
      check('observances', t('calendar-maker.hol.observances')),
      more(t('calendar-maker.hol.faiths'), several('sets', g.SlopFaiths.SETS)),
      more(t('calendar-maker.hol.extras'), several('extras', g.SlopHolidays.EXTRAS)),
      field(t('calendar-maker.hol.second'), pick('second', D.SECONDS.map((v) => [v, t(v ? 'calendar-maker.second.' + v : 'calendar-maker.hol.second_none')]))),
    ];
  }

  function look() {
    const { el, field, check, color, bound } = app.fields;
    const themes = el('div', { class: 'cm-themes', role: 'group', 'aria-label': t('calendar-maker.look.theme') }, D.THEMES.map((id) => {
      const c = g.CalLayout.THEMES[id];
      const b = el('button', { type: 'button', class: 'cm-theme', title: t('calendar-maker.theme.' + id), 'aria-label': t('calendar-maker.theme.' + id), onclick: () => app.set({ theme: id, accent: '' }) },
        el('span'), el('span'), el('span'));
      [c.paper, c.accent, c.off].forEach((v, i) => { b.children[i].style.background = v; });
      bound(() => b.setAttribute('aria-pressed', String(app.design.theme === id)));
      return b;
    }));
    const fonts = g.SlopPageFonts.FAMILIES;
    return [themes,
      el('div', { class: 'cm-row' }, field(t('calendar-maker.look.accent'), color(() => app.design.accent || g.CalLayout.THEMES[app.design.theme].accent, (v) => app.set({ accent: v }))),
        el('button', { type: 'button', class: 'sui-btn', onclick: () => app.set({ accent: '' }) }, t('calendar-maker.look.accent_reset'))),
      field(t('calendar-maker.look.title_font'), pick('titleFont', [['', t('calendar-maker.look.title_same')], ...fonts.filter((f) => f.title).map((f) => [f.id, f.name])])),
      field(t('calendar-maker.look.font'), pick('font', fonts.filter((f) => !f.title).map((f) => [f.id, f.name]))),
      field(t('calendar-maker.look.header'), pick('header', ['centered', 'classic'].map((v) => [v, t('calendar-maker.look.header_' + v)]))),
      field(t('calendar-maker.look.text'), pick('text', ['s', 'm', 'l'].map((v) => [v, t('calendar-maker.look.text_' + v)]))),
      check('redWeekend', t('calendar-maker.look.red_weekend')), check('redSaturday', t('calendar-maker.look.red_saturday')), check('adjacent', t('calendar-maker.look.adjacent')), check('mini', t('calendar-maker.look.mini')),
      check('legend', t('calendar-maker.look.legend')), check('notes', t('calendar-maker.look.notes')), check('grey', t('calendar-maker.look.grey'))];
  }

  function paper() {
    const { el, field, check, number, bound } = app.fields;
    const name = (id) => (id === 'custom' || id === 'card' || id === 'bookmark' ? t('calendar-maker.paper.' + id) : g.SlopPaper.NAMES[id]);
    const side = (k) => number(() => app.design.custom[k], (v) => app.set({ custom: Object.assign({}, app.design.custom, { [k]: v }) }), 30, 2000);
    const custom = el('div', { class: 'cm-row' }, field(t('calendar-maker.paper.width'), side('w')), field(t('calendar-maker.paper.height'), side('h')));
    bound(() => { custom.hidden = app.design.paper !== 'custom'; });
    return [
      field(t('calendar-maker.paper.size'), pick('paper', D.PAPERS.map((p) => [p, name(p)]))), custom,
      field(t('calendar-maker.paper.orient'), pick('orient', [['auto', t('calendar-maker.paper.orient_auto')], ['portrait', t('calendar-maker.paper.portrait')], ['landscape', t('calendar-maker.paper.landscape')]])),
      field(t('calendar-maker.paper.margin'), num('margin', 0, 40)),
      field(t('calendar-maker.paper.bleed'), pick('bleed', [[0, t('calendar-maker.paper.bleed_none')], [3, '3 mm'], [3.175, '⅛″'], [5, '5 mm']], Number)),
      check('marks', t('calendar-maker.paper.marks')), check('binding', t('calendar-maker.paper.binding')), check('hole', t('calendar-maker.paper.hole')),
    ];
  }

  /** The sections' names in a row that stays at the top: on a phone the settings are eight screens long. */
  function jump(host) {
    const { el, bound } = app.fields;
    const sections = [...host.querySelectorAll('.sf-sec')].filter((s) => s.querySelector('.sf-h'));
    const row = el('div', { class: 'cm-jump-row' }, sections.map((s) => el('button', { type: 'button', class: 'sui-btn',
      onclick: () => s.scrollIntoView({ block: 'start', behavior: g.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, s.querySelector('.sf-h').textContent)));
    bound(() => sections.forEach((s, i) => { row.children[i].hidden = s.hidden; }));
    return el('nav', { class: 'cm-jump', 'aria-label': t('calendar-maker.app.settings') }, row);
  }

  function footer() {
    const busy = app.out.busy();
    panel.footer(busy !== null
      ? [{ id: 'cm-busy', label: t('calendar-maker.act.make', { pct: Math.round(busy * 100) + ' %' }), primary: true, disabled: true, run: () => {} }]
      : [{ id: 'cm-pdf', label: t('calendar-maker.act.pdf'), primary: true, run: () => app.out.download() }, { id: 'cm-print', label: t('calendar-maker.act.print'), run: () => app.out.print() }],
    { more: t('calendar-maker.act.more') });
  }

  function build() {
    app.fields.clear();
    const host = $('cm-panel');
    host.replaceChildren();
    panel = g.SlopFrame.panel(host, { title: t('calendar-maker.app.settings') });
    const section = (key, settings, cls) => ({ key, cls, title: t('calendar-maker.sec.' + key), settings });
    panel.render([section('style', style()), section('options', options(host), 'cm-sec-options'), section('calendar', calendar()), section('holidays', holidays()), section('look', look()),
      section('paper', paper()), section('pictures', app.photoUI.build()), section('dates', app.dates.build()), section('watermark', app.watermarkUI.build())]);
    host.querySelector('.sf-p-body').prepend(jump(host));
    app.fields.sync();   // the options section hides itself now that it is on the page
    footer();
  }

  app.panel = { build, footer, sync: () => app.fields.sync() };
})(window);
