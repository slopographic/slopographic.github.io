/* Slop Calendar Maker for the assistant: SlopCmd commands with argument schemas, offered to the AI panel, Ctrl+K, macros,
 * WebMCP agents and the local MCP bridge, loaded by SlopCmd.prepare() (commands.js). They do what the panel does, through
 * CalApp, so both always agree.
 *   new_calendar       year, layout, style, paper, countries … in one go
 *   set_holidays       countries and regions, observances, faith calendars, other days
 *   set_look           style, artwork, colours, fonts
 *   set_page           weeks, week numbers, what the pages show, margins, print shop settings
 *   add_dates          birthdays and other dates of the person's own
 *   set_watermark      the watermark on or off, and its text
 *   list_holidays      what a country (or the design) has between two dates, without changing anything
 *   remove_dates       some of them, or all
 *   export_calendar    PDF, PNG, .ics, print, the design file or its link */
(function () {
  'use strict';
  const C = window.SlopCmd, app = window.CalApp, D = window.CalDesign;
  if (!C || !app || C.get('calendar-maker.ai.new-calendar')) return;
  const add = C.aiAdder('calendar-maker');
  const LOOKS = window.CalPresets.LIST.map((l) => l.id);
  const pick = (a) => Object.fromEntries(Object.entries(a || {}).filter(([, v]) => v !== undefined));
  const listOf = (s) => String(s || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean);
  const places = (s) => listOf(s).map((x) => { const [cc, ...region] = x.split('-'); return { cc: cc.toUpperCase(), region: region.join('-') }; });
  const only = (names, allowed, what) => {
    const bad = names.filter((n) => !allowed.includes(n));
    if (bad.length) throw new Error(`Unknown ${what}: ${bad.join(', ')}. Choose from ${allowed.join(', ')}.`);
    return names;
  };
  const summary = () => {
    const d = app.design;
    return `${d.layout} calendar, ${d.count} months from ${d.year}-${String(d.start).padStart(2, '0')}, ${d.paper} ${D.orientation(d)}, ` +
      `style ${window.CalPresets.match(d) || 'own'}, holidays: ${d.countries.map((c) => c.cc + (c.region ? '-' + c.region : '')).join(', ') || 'none'}` +
      `${d.sets.length ? ', faith calendars: ' + d.sets.join(', ') : ''}, ${d.events.length} own dates, watermark ${app.watermark.on ? 'on' : 'off'}.`;
  };
  async function countries(value) {
    const want = places(value);
    const meta = await window.SlopHolidays.index();
    for (const c of want) {
      const known = meta.countries[c.cc];
      if (!known) throw new Error(`No holiday data for country code ${c.cc} (use ISO codes such as US, GB, SE, IN).`);
      if (c.region) c.region = Object.keys(known.s || {}).find((k) => k.toLowerCase() === c.region.toLowerCase()) || c.region;
      if (c.region && !(known.s || {})[c.region]) throw new Error(`${c.cc} has no region ${c.region}. Regions: ${Object.keys(known.s || {}).join(', ') || 'none'}.`);
    }
    return want;
  }

  /** A language the browser can write dates in, as its tag; "Swedish" is understood too. */
  function language(value) {
    if (!value) return '';
    let tag = '';
    try { tag = Intl.getCanonicalLocales(value)[0]; } catch (e) { tag = ''; }
    if (tag && Intl.DateTimeFormat.supportedLocalesOf(tag).length) return tag;
    const names = new Intl.DisplayNames(['en'], { type: 'language' }), want = String(value).trim().toLowerCase();
    const known = 'en sv nb da fi is de fr es pt it nl pl cs sk hu ro bg hr sl sr el tr ru uk et lv lt ar he fa hi bn th vi id ms sw ja zh ko'.split(' ').find((c) => names.of(c).toLowerCase().includes(want));
    if (!known) throw new Error(`Unknown language: ${value}. Use a tag such as sv-SE.`);
    return known;
  }

  /** "2027-07-05 to 2027-07-25 Holiday day off", "2027-01-05 Bins every 2 weeks until 2027-06-30" as an own date, or null. */
  function dateLine(line) {
    const m = /^(\d{4}-\d\d-\d\d)(?:\s*(?:to|–|-)\s*(\d{4}-\d\d-\d\d))?\s+(.+)$/i.exec(line);
    if (!m || !D.realDate(m[1]) || (m[2] && (!D.realDate(m[2]) || m[2] < m[1]))) return null;
    const e = { date: m[1], end: m[2], text: m[3], yearly: false, color: '' };
    const ENDS = [[/\s+day off$/i, () => { e.off = true; }], [/\s+until\s+(\d{4}-\d\d-\d\d)$/i, (x) => { e.until = x[1]; }], [/\s+(yearly|monthly|weekly|daily)$/i, (x) => often(x[1][0].toLowerCase(), 1)],
      [/\s+every\s+(?:(\d+)\s+|(second|other)\s+)?(day|week|month|year)s?$/i, (x) => often(x[3][0].toLowerCase(), x[2] ? 2 : Number(x[1]) || 1)]];
    const often = (kind, every) => Object.assign(e, kind === 'y' ? { yearly: true } : { repeat: { m: 'month', w: 'week', d: 'day' }[kind] }, { every });
    for (let again = true; again;) {
      again = false;
      for (const [form, set] of ENDS) { const x = form.exec(e.text); if (x) { e.text = e.text.slice(0, x.index); set(x); again = true; } }
    }
    return window.CalOwn.event(e);
  }

  const yes = { type: 'boolean' }, size = (min, max, description) => ({ type: 'number', integer: true, min, max, description });
  /** set_page: the argument, the setting it is, and how it is read when the two differ. */
  const PAGE = [
    ['week_start', 'weekStart', { type: 'enum', values: ['auto', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], description: 'auto: as the country does' },   // i18n-ignore: read by an assistant
      (v) => (v === 'auto' ? v : ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(v))],
    ['week_numbers', 'weekNums', { type: 'enum', values: ['off', 'iso', 'us'] }], ['second_date', 'second', { type: 'enum', values: D.SECONDS.map((x) => x || 'none'), description: 'a second calendar in each day' }, (v) => (v === 'none' ? '' : v)],   // i18n-ignore: read by an assistant
    ['holiday_names', 'names', { type: 'enum', values: ['auto', 'local', 'english'] }], ['picture_place', 'photo', { type: 'enum', values: ['none', 'top', 'left'], description: 'where the person\'s photos go' }],   // i18n-ignore: read by an assistant
    ['red_sundays', 'redWeekend', yes], ['red_saturdays', 'redSaturday', yes], ['notes', 'notes', Object.assign({ description: 'lines for notes' }, yes)], ['holiday_list', 'legend', Object.assign({ description: 'list the holidays where days are small' }, yes)],   // i18n-ignore: read by an assistant
    ['small_months', 'mini', yes], ['neighbouring_days', 'adjacent', yes], ['tick_boxes', 'boxes', Object.assign({ description: 'list layout' }, yes)], ['two_halves', 'halves', Object.assign({ description: 'list layout: the month as two halves side by side' }, yes)],   // i18n-ignore: read by an assistant
    ['months_per_page', 'perPage', size(0, 12, 'planner and birthday layouts: 1, 2, 3, 4, 6 or 12; 0 automatic')], ['margin_mm', 'margin', size(0, 40, 'page margin')],
    ['bleed_mm', 'bleed', { type: 'enum', values: ['0', '3', '3.175', '5'], description: 'for a print shop' }, Number], ['crop_marks', 'marks', yes], ['wire_binding', 'binding', yes], ['hanging_hole', 'hole', yes],   // i18n-ignore: read by an assistant
    ['cover_page', 'cover', Object.assign({ description: 'month layout: a first page with the title, the year and a picture' }, yes)], ['without_dates', 'undated', Object.assign({ description: 'week layout: one page without dates, to copy' }, yes)],   // i18n-ignore: read by an assistant
    ['own_size_mm', 'custom', { type: 'string', maxLength: 12, description: 'width x height, such as 300x200, with paper "custom" (new_calendar)' }, (v) => { const m = /^(\d+)\s*[x×]\s*(\d+)$/i.exec(v.trim()); if (!m) throw new Error('own_size_mm is width x height, such as 300x200'); return { w: Number(m[1]), h: Number(m[2]) }; }],   // i18n-ignore: read by an assistant
  ];

  const DESIGN = [
    { name: 'year', type: 'number', integer: true, min: 1900, max: 2100, description: 'the first year of the calendar' },
    { name: 'layout', type: 'enum', values: D.LAYOUTS, description: 'month (a grid a page), list (a line a day with columns: a family calendar), year (on one page), planner (months in columns), linear (months in rows), week (a page a week), birthday (perpetual, no year)' },
    { name: 'style', type: 'enum', values: LOOKS, description: 'a ready-made look with its artwork, colours and fonts' },
    { name: 'paper', type: 'enum', values: D.PAPERS, description: 'paper size' },
    { name: 'countries', type: 'string', maxLength: 200, description: 'whose public holidays, ISO codes with optional region, e.g. "SE" or "US-CA, GB-SCT"' },
    { name: 'start_month', type: 'number', integer: true, min: 1, max: 12, description: 'the first month (8 for a school year)' },
    { name: 'months', type: 'number', integer: true, min: 1, max: 24, description: 'how many months' },
    { name: 'language', type: 'string', maxLength: 35, description: 'language of the calendar as a BCP 47 tag, e.g. sv-SE' },
    { name: 'title', type: 'string', maxLength: 80, description: 'a title printed on the pages' },
    { name: 'names', type: 'string', maxLength: 4000, description: 'own words for printed month, weekday or holiday names, one "as printed = own" a line, e.g. "January = Snow month"' },
    { name: 'column_sizes', type: 'string', maxLength: 60, description: 'list layout: the width of each column in percent of the usual (40 to 300), comma separated, e.g. "200,100,100"' },
    { name: 'date_size', type: 'number', integer: true, min: 60, max: 200, description: 'list layout: the width of the date column, percent of the usual' },
    { name: 'picture_size', type: 'number', integer: true, min: 50, max: 150, description: 'size of the picture, percent of the usual (month, list, year, birthday)' },
    { name: 'date_text_size', type: 'number', integer: true, min: 60, max: 220, description: 'size of the date numbers, percent of the usual' },
    { name: 'name_text_size', type: 'number', integer: true, min: 50, max: 100, description: 'list layout: the size of a day name under the weekday, percent of the weekday' },
    { name: 'pages_per_month', type: 'number', integer: true, min: 1, max: 3, description: 'list layout: pages a month; more pages give taller lines' },
    { name: 'day_names', type: 'enum', values: ['auto', 'long', 'short', 'letter'], description: 'how weekday names are printed: full if they fit (auto), full, short or one letter' },
    { name: 'empty_name_row', type: 'boolean', description: 'list layout: keep the top row for names when no column has one' },
    { name: 'columns', type: 'string', maxLength: 220, description: 'for the list layout: column names separated by commas, e.g. "Anna, Ben, Cleo" or "Breakfast, Lunch, Dinner" (up to 8)' },
    { name: 'date_column', type: 'enum', values: ['start', 'end'], description: 'for the list layout: the date before the columns (start) or after them, at the far side (end)' },
  ];

  C.register([
    add('new_calendar', 'Design a calendar', DESIGN, async (a) => {
      const v = pick(a), patch = {};
      for (const k of ['year', 'layout', 'paper', 'title']) if (v[k] !== undefined) patch[k] = v[k];
      if (v.style) Object.assign(patch, window.CalPresets.LIST.find((l) => l.id === v.style).patch);
      if (v.countries) patch.countries = await countries(v.countries);
      if (v.start_month) patch.start = v.start_month;
      if (v.months) patch.count = v.months;
      if (v.language !== undefined) patch.lang = language(v.language);
      if (v.columns !== undefined) patch.columns = String(v.columns).split(',').map((x) => x.trim());
      if (v.date_column) patch.dateSide = v.date_column;
      if (v.column_sizes) patch.colSizes = String(v.column_sizes).split(',').map(Number);
      if (v.date_size) patch.dateSize = v.date_size;
      if (v.picture_size) patch.picture = v.picture_size;
      if (v.date_text_size) patch.numberSize = v.date_text_size;
      if (v.name_text_size) patch.subSize = v.name_text_size;
      if (v.pages_per_month) patch.monthPages = v.pages_per_month;
      if (v.day_names) patch.dayNames = v.day_names;
      if (v.empty_name_row !== undefined) patch.headRow = v.empty_name_row;
      if (v.names !== undefined) patch.renames = v.names;
      app.set(patch);
      return 'Ready: ' + summary() + ' export_calendar makes the file.';
    }, { description: 'Set up a calendar to print: year, layout, style, paper and whose holidays. Settings not given stay as they are.' }),
    add('set_holidays', 'Choose the holidays', [
      { name: 'countries', type: 'string', maxLength: 200, description: 'ISO country codes with optional region, comma separated; "none" for no country' },
      { name: 'observances', type: 'boolean', description: 'also optional days, bank days and observances' },
      { name: 'faiths', type: 'string', maxLength: 200, description: 'faith calendars, comma separated: ' + D.SETS.join(', ') + '; "none" to clear' },
      { name: 'also', type: 'string', maxLength: 100, description: 'other days, comma separated: ' + D.EXTRAS.join(', ') + '; "none" to clear' }], async (a) => {
      const v = pick(a), patch = {};
      if (v.countries !== undefined) patch.countries = v.countries === 'none' ? [] : await countries(v.countries);
      if (v.observances !== undefined) patch.observances = v.observances;
      if (v.faiths !== undefined) patch.sets = v.faiths === 'none' ? [] : only(listOf(v.faiths), D.SETS, 'faith calendar');
      if (v.also !== undefined) patch.extras = v.also === 'none' ? [] : only(listOf(v.also), D.EXTRAS, 'kind of day');
      app.set(patch);
      return summary();
    }),
    add('set_look', 'Change how it looks', [
      { name: 'style', type: 'enum', values: LOOKS },
      { name: 'artwork', type: 'enum', values: D.ARTS.map((x) => x || 'none'), description: 'drawn pictures; a different one each month' },
      { name: 'colours', type: 'enum', values: D.THEMES },
      { name: 'accent', type: 'color', description: 'accent colour' },
      { name: 'paper', type: 'enum', values: D.PAPERS },
      { name: 'orientation', type: 'enum', values: ['auto', 'portrait', 'landscape'] },
      { name: 'font', type: 'enum', values: D.FONTS, description: 'font of the days and names' },   // i18n-ignore: read by an assistant
      { name: 'heading_font', type: 'enum', values: D.TITLE_FONTS.map((x) => x || 'same'), description: 'font of the month name; same: as the text' },   // i18n-ignore: read by an assistant
      { name: 'text_size', type: 'enum', values: ['s', 'm', 'l'] },
      { name: 'month_name', type: 'enum', values: ['centered', 'classic'] },
      { name: 'artwork_place', type: 'enum', values: ['banner', 'corners'] },
      { name: 'grey', type: 'boolean', description: 'print in grey' }], (a) => {
      const v = pick(a), patch = v.style ? Object.assign({}, window.CalPresets.LIST.find((l) => l.id === v.style).patch) : {};
      if (v.artwork) patch.art = v.artwork === 'none' ? '' : v.artwork;
      if (v.colours) patch.theme = v.colours;
      if (v.accent !== undefined) patch.accent = v.accent;
      for (const [from, to] of [['font', 'font'], ['heading_font', 'titleFont'], ['text_size', 'text'], ['month_name', 'header'], ['artwork_place', 'artPlace']]) if (v[from] !== undefined) patch[to] = v[from] === 'same' ? '' : v[from];
      if (v.paper) patch.paper = v.paper;
      if (v.orientation) patch.orient = v.orientation;
      if (v.grey !== undefined) patch.grey = v.grey;
      app.set(patch);
      return summary();
    }),
    add('add_dates', 'Add birthdays and other dates', [
      { name: 'dates', type: 'string', required: true, maxLength: 4000, description: 'one per line: YYYY-MM-DD name, with any of these at the end: yearly, monthly, weekly, every N weeks, every N days (shifts), until YYYY-MM-DD, day off (red). Several days: YYYY-MM-DD to YYYY-MM-DD name. E.g. "2017-03-02 Alva yearly", "2027-01-05 Bins every 2 weeks", "2027-07-05 to 2027-07-25 Holiday day off"' }], (a) => {
      const list = String(a.dates).split(/\n|;/).map((line) => line.trim()).filter(Boolean).map((line) => {
        const made = dateLine(line);
        if (!made) throw new Error(`Not a date line: "${line}" (use YYYY-MM-DD name)`);
        return made;
      });
      return `Added ${app.dates.add(list)} of ${list.length} dates. ` + summary();
    }),
    add('set_page', 'Set the pages up', PAGE.map(([name, key, arg]) => Object.assign({ name }, arg)), (a) => {
      const v = pick(a), patch = {};
      for (const [name, key, , turn] of PAGE) if (v[name] !== undefined) patch[key] = turn ? turn(v[name]) : v[name];
      app.set(patch);
      return summary();
    }, { description: 'Weeks, week numbers, what the pages show, margins, and what a print shop asks for (bleed, crop marks, room for a wire).' }),   // i18n-ignore: read by an assistant
    add('remove_dates', 'Remove dates of your own', [
      { name: 'names', type: 'string', required: true, maxLength: 2000, description: 'names of the dates to remove, one a line, or "all"' }], (a) => {   // i18n-ignore: read by an assistant
      const all = String(a.names).trim().toLowerCase() === 'all', want = new Set(String(a.names).split('\n').map((x) => x.trim().toLowerCase()).filter(Boolean));
      const left = all ? [] : app.design.events.filter((e) => !want.has(e.text.toLowerCase())), n = app.design.events.length - left.length;
      if (!n) throw new Error('No date has that name. There are: ' + (app.design.events.map((e) => e.text).slice(0, 40).join(', ') || 'none'));
      app.set({ events: left });
      return `Removed ${n}. ` + summary();
    }),
    add('set_watermark', 'Turn the watermark on or off', [
      { name: 'on', type: 'boolean', required: true },
      { name: 'text', type: 'string', maxLength: 200, description: 'the words of the first text layer' }], async (a) => {
      await app.watermarkUI.load();
      if (a.text) {
        const S = window.SlopWatermarkSpec, spec = app.watermarkUI.spec(), layer = spec.layers.find((l) => l.kind === 'text');
        app.setWatermark({ spec: layer ? S.updateLayer(spec, layer.id, { text: a.text }) : S.addLayer(spec, S.layerDefaults('text', { text: a.text })) });
      }
      await app.watermarkUI.set(a.on);
      return `Watermark ${app.watermark.on ? 'on' : 'off'}.`;
    }),
    add('list_holidays', 'List the holidays', [
      { name: 'countries', type: 'string', maxLength: 200, description: 'ISO codes (default: the design\'s)' },
      { name: 'year', type: 'number', integer: true, min: 1900, max: 2100 }], async (a) => {
      const year = a.year || app.design.year, want = a.countries ? await countries(a.countries) : app.design.countries;
      const items = await window.SlopHolidays.collect({ from: `${year}-01-01`, to: `${year}-12-31`, countries: want, sets: app.design.sets, extras: [], observances: app.design.observances });
      if (!items.length) return want.length || app.design.sets.length ? `No holidays are known there for ${year}.` : 'No holidays: name a country (countries: "SE").';
      return items.map((x) => `${x.date} ${x.en}${x.cc ? ' (' + x.cc + ')' : ''}${x.approx ? ' (approximate)' : ''}`).join('\n');
    }, { readOnly: true }),
    add('export_calendar', 'Make the files', [
      { name: 'format', type: 'enum', values: ['pdf', 'png', 'ics', 'print', 'design', 'link'], default: 'pdf', description: 'design: a file to open again here; link: the address of this design, without what the person typed' }], async (a) => {   // i18n-ignore: read by an assistant
      if (app.out.busy() !== null) throw new Error('A file is already being made');
      const out = await { link: app.share.link, design: () => { app.out.saveDesign(); return true; }, pdf: app.out.download, png: app.out.png, ics: app.out.ics, print: app.out.print }[a.format || 'pdf']();
      if (out === 0) throw new Error('There are no holidays or dates to put in an .ics file: set_holidays or add_dates first');
      if (a.format === 'link') return 'The link: ' + out;
      if (out === null) throw new Error('The export failed: see the message on the page');
      return a.format === 'print' ? 'The print dialog is open.' : `Downloaded ${a.format || 'pdf'}. ` + summary();
    }, { description: 'Download the calendar as a PDF, pictures or an .ics file, or open the print dialog.' }),
  ]);
  C.provide({ state: () => ({ app: 'Slop Calendar Maker', design: app.design, watermark: app.watermark.on, pictures: app.photos.filter(Boolean).length, summary: summary() }) });
})();
