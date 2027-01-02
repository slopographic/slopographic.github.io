/* Slop Calendar Maker: the design turned into pages. Gathers the days (holidays, faith calendars, moon, own dates; kept
 * until something they depend on changes), cuts the month pictures to the shape a layout asks for, and builds. The same
 * call makes the preview, the PDF, the pictures and the print. Classic script.
 *   CalApp.pages({ dpi }) -> Promise<[{ page, label, month }]>     CalApp.status() -> { missing: [cc], outside: [{ cc, years: [from, to] | null }] }
 *   CalApp.lang() -> the calendar's language                         CalApp.countryName(cc) */
(function (g) {
  'use strict';
  const app = g.CalApp, H = g.SlopHolidays, B = g.CalBuild, M = g.CalMarks, D = g.CalDesign;
  const uiLang = () => (g.SlopI18n && g.SlopI18n.get()) || 'en';
  app.lang = () => D.language(app.design, uiLang());
  app.countryName = (cc) => {
    try { return new Intl.DisplayNames([uiLang()], { type: 'region' }).of(cc) || cc; } catch (e) { return cc; }
  };

  let kept = null;
  const state = { missing: [], outside: [] };
  app.status = () => Object.assign({}, state);

  async function days(design, range, lang) {
    const zone = (g.SlopTime && g.SlopTime.deviceZone()) || 'UTC';
    const signature = JSON.stringify([range, design.countries, design.observances, design.sets, design.extras, design.events, design.names, design.renames, lang, zone]);
    if (kept && kept.signature === signature) { Object.assign(state, kept.state); return kept.days; }
    const meta = design.countries.length || design.sets.length ? await H.index() : null;
    const missing = [];
    await Promise.all(design.countries.map(async (c) => { if (!(await H.load(c.cc))) missing.push(c.cc); }));
    const items = await H.collect({ from: range.from, to: range.to, countries: design.countries, observances: design.observances,
      sets: design.sets, extras: design.extras, zone });
    state.missing = missing;
    const shown = D.months(design), end = shown[shown.length - 1];
    const needed = new Set([...design.countries.map((c) => c.cc), ...design.sets.flatMap((id) => (g.SlopFaiths.SETS.find((x) => x.id === id) || {}).packs || [])]);
    // the tables of some countries end years before the others: the page must say so, not just print none
    state.outside = meta ? [...needed].filter((cc) => !missing.includes(cc) && !H.covers(cc, g.SlopDates.key(design.year, design.start, 1), g.SlopDates.key(end.y, end.m, g.SlopDates.daysIn(end.y, end.m)))).map((cc) => ({ cc, years: H.years(cc) })) : [];
    const countryLang = Object.fromEntries(design.countries.map((c) => [c.cc, meta && meta.countries[c.cc] ? meta.countries[c.cc].l : '']));
    const built = M.build(items, design, { lang, from: range.from, to: range.to, countryLang });
    if (!missing.length) kept = { signature, days: built, state: Object.assign({}, state) };
    return built;
  }

  /* Month pictures cut to fill a box (centred), at the resolution the output needs. */
  const crops = new Map();
  function photoRef(dpi) {
    return (index, w, h) => {
      const p = app.photos[index];
      if (!p) return null;
      const width = Math.max(16, Math.min(Math.round((w / 25.4) * dpi), 5000));
      const height = Math.max(16, Math.round((width * h) / w));
      const at = app.photoSpot(p, w, h), key = `${p.url}|${width}x${height}|${at.x},${at.y}`;
      if (!crops.has(key)) {
        const c = document.createElement('canvas');
        c.width = width; c.height = height;
        const im = p.image, scale = Math.max(width / im.naturalWidth, height / im.naturalHeight);
        const sw = width / scale, sh = height / scale;
        const x = c.getContext('2d');
        x.fillStyle = '#ffffff';
        x.fillRect(0, 0, width, height);
        x.imageSmoothingQuality = 'high';
        x.drawImage(im, (im.naturalWidth - sw) * at.x, (im.naturalHeight - sh) * at.y, sw, sh, 0, 0, width, height);
        crops.set(key, c.toDataURL('image/jpeg', 0.9));
        while (crops.size > 60) crops.delete(crops.keys().next().value);
      }
      return { url: crops.get(key) };
    };
  }

  /** Which part of a picture shows in a frame of w by h: where the person put it, else the middle, and for an upright
   *  picture in a wide frame a little above it, where faces are. */
  app.photoSpot = (p, w, h) => p.at || { x: 0.5, y: p.image.naturalHeight / p.image.naturalWidth > (h / w) * 1.3 ? 0.3 : 0.5 };
  /** The months whose picture has fewer than 120 dots to the inch at its printed size: [{ index, dpi }] */
  app.smallPhotos = () => {
    const f = app.photoFrame;
    if (!f || app.design.photo === 'none') return [];
    return app.photos.map((p, index) => ({ index, dpi: p ? Math.round(25.4 * Math.min(p.image.naturalWidth / f.w, p.image.naturalHeight / f.h)) : 999 })).filter((x) => x.dpi < 120 && x.index < app.design.count);
  };
  app.photoRef = photoRef;
  app.pages = async (opts = {}) => {
    const design = app.design, lang = app.lang();
    const range = B.range(design);
    const [marked] = await Promise.all([days(design, range, lang), g.SlopPageFonts.ready([design.font, design.titleFont])]);
    const second = design.second ? (k) => g.SlopCalendars.label(design.second, k, lang) : null;
    const ref = photoRef(opts.dpi || 110), photo = (i, w, h) => { app.photoFrame = { w, h }; return ref(i, w, h); };
    return B.pages(design, { lang, days: marked, second, measure: g.SlopPageFonts.measure, photo });
  };
})(window);
