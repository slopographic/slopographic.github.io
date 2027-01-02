// What a calendar design is: every setting the panel, the commands and a saved file share, with its default and its limits.
// normalize() takes anything (an old autosave, a file, an assistant's arguments) and returns a whole, valid design.
// Pure; also module.exports. window.CalDesign:
//   LAYOUTS, THEMES_IDS, SECONDS      defaults(today?) -> design      normalize(input, today?) -> design
//   orientation(design) -> 'portrait' | 'landscape' ('auto' resolved)        language(design, uiLang) -> a BCP 47 tag
//   months(design) -> [{ y, m }] the months the layout draws
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('CalOwn', './own.js'), need('SlopDates', '../../../shared/calendar/grid.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalDesign = api;
})(typeof window !== 'undefined' ? window : globalThis, function (Own, Dates) {
  'use strict';
  const LAYOUTS = ['month', 'list', 'year', 'planner', 'linear', 'week', 'birthday'];
  const THEMES = ['blush', 'clean', 'nordic', 'sage', 'lavender', 'warm', 'forest', 'rose', 'night', 'mono'];
  const ARTS = ['', 'flowers', 'blossom', 'botanical', 'meadow', 'mountains', 'sea', 'bauhaus', 'night'];
  const TITLE_FONTS = ['', 'script', 'hand', 'elegant', 'editorial'];
  const FONTS = ['sans', 'modern', 'display', 'humanist', 'serif', 'mono'];
  const SECONDS = ['', 'hebrew', 'islamic', 'chinese', 'persian', 'indian', 'buddhist', 'japanese'];
  const PAPERS = ['A4', 'A3', 'A2', 'A1', 'A5', 'A6', 'letter', 'legal', 'tabloid', '4x6', '5x7', '8x10', 'sq210', 'sq12', 'slim', 'family', 'card', 'bookmark', 'custom'];
  const SETS = ['christian', 'catholic', 'orthodox', 'jewish', 'islamic', 'hindu', 'buddhist', 'sikh', 'chinese', 'persian'];
  const EXTRAS = ['family', 'world', 'flags', 'moon', 'seasons', 'clocks'];
  const MAX_EVENTS = 1000, MAX_COUNTRIES = 8;

  function defaults(today) {
    const now = today || new Date();
    const year = now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear();   // from August on people make next year's
    return { v: 1, layout: 'month', year, start: 1, count: 12, paper: 'A4', orient: 'auto', custom: { w: 210, h: 297 }, margin: 10,
      bleed: 0, marks: false, binding: false, hole: false, lang: '', names: 'auto', weekStart: 'auto', weekNums: 'off', countries: [],
      observances: false, sets: [], extras: [], second: '', theme: 'blush', font: 'humanist', accent: '', text: 'm', grey: false,
      art: 'flowers', artPlace: 'banner', titleFont: 'script', header: 'centered',
      title: '', mini: true, adjacent: true, notes: false, legend: true, redWeekend: true, redSaturday: false, photo: 'none', events: [],
      columns: ['', '', '', '', ''], boxes: false, halves: false, perPage: 0, dateSide: 'start', seed: 0, renames: '', dateSize: 100, colSizes: [], picture: 100, numberSize: 100, subSize: 75, monthPages: 1, dayNames: 'auto', headRow: false, cover: false, undated: false };
  }

  const one = (v, list, d) => (list.includes(v) ? v : d);
  const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return v !== '' && v != null && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const bool = (v, d) => (typeof v === 'boolean' ? v : d);
  const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const many = (v, list) => (Array.isArray(v) ? [...new Set(v)].filter((x) => list.includes(x)) : []);
  /** The list calendar's columns: 1 to 8 names, each may be empty (to write on). */
  const columns = (v, d) => (Array.isArray(v) && v.length ? v.slice(0, 8).map((x) => text(x, 24).trim()) : d);
  function country(c) {
    const cc = String((c && c.cc) || '').toUpperCase();
    if (!/^[A-Z]{2}$/.test(cc)) return null;
    return { cc, region: text(c.region, 40) };
  }

  function normalize(input, today) {
    const d = defaults(today), s = input && typeof input === 'object' ? input : {};
    let lang = text(s.lang, 35);
    try { lang = lang ? Intl.getCanonicalLocales(lang)[0] : ''; } catch (e) { lang = ''; }
    const countries = [];
    for (const c of Array.isArray(s.countries) ? s.countries : []) {
      const ok = country(c);
      if (ok && !countries.some((x) => x.cc === ok.cc && x.region === ok.region) && countries.length < MAX_COUNTRIES) countries.push(ok);
    }
    const layout = one(s.layout, LAYOUTS, d.layout);
    const weekStart = s.weekStart === 'auto' || s.weekStart == null || s.weekStart === '' ? 'auto' : int(s.weekStart, 0, 6, 'auto');
    return {
      v: 1, layout, year: int(s.year, 1900, 2100, d.year), start: int(s.start, 1, 12, d.start), count: int(s.count, 1, 24, d.count),
      paper: one(s.paper, PAPERS, d.paper), orient: one(s.orient, ['auto', 'portrait', 'landscape'], 'auto'),
      custom: { w: int(s.custom && s.custom.w, 30, 2000, 210), h: int(s.custom && s.custom.h, 30, 2000, 297) },
      margin: int(s.margin, 0, 40, d.margin), bleed: one(Number(s.bleed), [0, 3, 3.175, 5], 0), marks: bool(s.marks, false),
      binding: bool(s.binding, false), hole: bool(s.hole, false), lang, names: one(s.names, ['auto', 'local', 'english'], 'auto'),
      weekStart, weekNums: one(s.weekNums, ['off', 'iso', 'us'], 'off'), countries, observances: bool(s.observances, false),
      sets: many(s.sets, SETS), extras: many(s.extras, EXTRAS), second: one(s.second, SECONDS, ''), theme: one(s.theme, THEMES, d.theme),
      art: one(s.art, ARTS, d.art), artPlace: one(s.artPlace, ['banner', 'corners'], d.artPlace), titleFont: one(s.titleFont, TITLE_FONTS, d.titleFont),
      header: one(s.header, ['classic', 'centered'], d.header), font: one(s.font, FONTS, d.font), accent: /^#[0-9a-f]{6}$/i.test(s.accent || '') ? s.accent : '', text: one(s.text, ['s', 'm', 'l'], 'm'),
      grey: bool(s.grey, false), title: text(s.title, 80), mini: bool(s.mini, true), adjacent: bool(s.adjacent, true), notes: bool(s.notes, false),
      legend: bool(s.legend, true), redWeekend: bool(s.redWeekend, true), redSaturday: bool(s.redSaturday, false), photo: one(s.photo, ['none', 'top', 'left'], 'none'),
      events: (Array.isArray(s.events) ? s.events : []).map(Own.event).filter(Boolean).slice(0, MAX_EVENTS),
      columns: columns(s.columns, d.columns), boxes: bool(s.boxes, false), halves: bool(s.halves, false),
      dateSide: one(s.dateSide, ['start', 'end'], 'start'), seed: int(s.seed, 0, 9999, 0), renames: text(s.renames, 4000),
      dateSize: int(s.dateSize, 60, 200, 100), picture: int(s.picture, 50, 150, 100), numberSize: int(s.numberSize, 60, 220, 100),   // percent of the usual size
      subSize: int(s.subSize, 50, 100, 75), monthPages: int(s.monthPages, 1, 3, 1),   // list: the name under a weekday; pages a month
      dayNames: one(s.dayNames, ['auto', 'long', 'short', 'letter'], 'auto'),   // weekdays: as they fit, or one form everywhere
      headRow: bool(s.headRow, false),   // list: keep the top row for names even when no column has one
      cover: bool(s.cover, false), undated: bool(s.undated, false),   // month: a page before the first; week: one page without dates, to copy
      colSizes: (Array.isArray(s.colSizes) ? s.colSizes : []).slice(0, 8).map((v) => int(v, 40, 300, 100)),
      perPage: one(Number(s.perPage), [0, 1, 2, 3, 4, 6, 12], 0),   // 0: what suits the layout
    };
  }

  /** The person's own words: Map of a printed name (lower case) -> what to print instead, from "name = own" lines. */
  function renameMap(value) {
    const map = new Map();
    for (const line of String(value || '').split('\n')) {
      const at = line.indexOf('='), from = line.slice(0, at).trim().toLocaleLowerCase().replace(/\s*\([a-z]{2}(, [a-z]{2})*\)$/, ''), to = line.slice(at + 1).trim();
      if (at > 0 && from && to) map.set(from, to.slice(0, 60));
    }
    return map;
  }

  /** A week to a page is drawn for a year at most; the number asked for is kept for the other layouts. */
  const months = (design) => Dates.months(design.year, design.start, design.layout === 'week' ? Math.min(12, design.count) : design.count);

  function orientation(design) {
    if (design.orient !== 'auto') return design.orient;
    if (design.paper === 'custom') return design.custom.w > design.custom.h ? 'landscape' : 'portrait';   // as typed
    if (['sq210', 'sq12', 'card', 'bookmark', 'slim', 'family'].includes(design.paper) || design.layout === 'list' || design.layout === 'birthday') return 'portrait';
    if (design.layout === 'planner' && design.perPage && design.perPage <= 3) return 'portrait';
    if (design.layout === 'month') return design.photo === 'left' ? 'landscape' : design.photo === 'top' || design.art ? 'portrait' : 'landscape';
    return design.layout === 'planner' || design.layout === 'linear' ? 'landscape' : 'portrait';
  }

  /** The calendar's language: the chosen one, else the page's (with the first country's region, for its date habits). */
  function language(design, uiLang) {
    if (design.lang) return design.lang;
    const base = String(uiLang || 'en').split('-')[0];
    if (String(uiLang || '').includes('-')) return uiLang;
    const cc = design.countries[0] && design.countries[0].cc;
    return cc ? base + '-' + cc : base === 'en' ? 'en-GB' : base;
  }

  return { MAX_EVENTS, LAYOUTS, THEMES, ARTS, TITLE_FONTS, FONTS, SECONDS, PAPERS, SETS, EXTRAS, defaults, normalize, renameMap, months, orientation, language, realDate: Own.realDate };
});
