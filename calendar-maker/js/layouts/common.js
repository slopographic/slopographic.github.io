// What every calendar layout draws with: the colour themes, the sizes that follow the paper, month and weekday names in
// the calendar's language, the title, letterspaced small capitals, a mini month and the moon. Pure; also module.exports.
// window.CalLayout:
//   THEMES        context(design, env) -> ctx (colours, fonts, names, the printable area, sizes)
//   newPage(ctx) -> page          title(ctx, months), years(ctx, months) -> string       headingWidth(page, ctx, text, size)      moon(page, ctx, x, y, r, phase)
//   fitted(page, text, style, max, least) -> the size at which a text fits        LEAST: 5 pt, the smallest that is read
//   heading(page, ctx, x, y, text, size, style)      the big name, in the title font
//   drop(ctx) -> how far its letters hang below the line, as a share of size
//   headline(page, ctx, x, y, months, size, max)     the title and the year of a page of several months, centred on x
//   caps(page, ctx, x, y, text, style)               small spaced capitals, centred on x
//   dress(page, ctx, month)                          the artwork in the page's corners, when that is chosen
//   strip(page, ctx, share, months, index) -> height      the photo or artwork along the top of a page of several months
//   mini(page, ctx, box, y, m, opts)      color(ctx, mark) -> hex
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('SlopPage', '../../../shared/pagedraw/page.js'),
    need('SlopPaper', '../../../shared/pagedraw/paper.js'), need('CalDesign', '../core/design.js'), need('SlopArt', '../../../shared/pagedraw/art/art.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalLayout = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, Page, Paper, Design, Art) {
  'use strict';
  // muted: small words, dark enough to print (4.5:1). faint: what may recede but is still read, the days of the months beside (2.6:1). line: rules only
  const theme = (paper, ink, muted, line, accent, off, tint, faith, own, extra, faint) => ({ paper, ink, muted, line, accent, off, tint, faith, own, extra, faint });
  const THEMES = {
    blush: theme('#fffdfc', '#3a2b31', '#886d76', '#f0dfe2', '#a8455f', '#c0364f', '#fcf0f1', '#7a4fa8', '#2b6a92', '#6b7a55', '#ae9aa1'),
    sage: theme('#fdfdfa', '#263228', '#697867', '#dde5d8', '#4f6b52', '#a8503c', '#f1f4ec', '#66548f', '#2c6478', '#6f7040', '#96a294'),
    lavender: theme('#fdfcff', '#2e2a41', '#766f90', '#e3def0', '#65539b', '#b03560', '#f3f0fb', '#2f6f8a', '#1f6a5a', '#7d6a3a', '#a09cb3'),
    clean: theme('#ffffff', '#17181a', '#70757f', '#d5d8de', '#17181a', '#c8102e', '#f4f5f7', '#6d3fbf', '#0b63c5', '#4d6b57', '#9da1a8'),
    nordic: theme('#ffffff', '#1d2a36', '#63778b', '#cfdae4', '#1f5f8b', '#b23a48', '#eef3f7', '#5b4b9a', '#0f7c8c', '#56725f', '#92a2b2'),
    warm: theme('#fbf6ee', '#33261c', '#7f6d5c', '#e3d5c2', '#b4532a', '#b3261e', '#f3eadc', '#7a4a86', '#2f6b73', '#6f7440', '#a99887'),
    forest: theme('#ffffff', '#16261c', '#68796e', '#cddbd1', '#1f6b45', '#b5422b', '#edf4ef', '#60479a', '#20628f', '#77652b', '#96a49a'),
    rose: theme('#fffafb', '#33202a', '#8a6a79', '#efd9e1', '#b03a67', '#c01f3f', '#fbeef3', '#6f48a8', '#2b6c96', '#6c7350', '#af97a2'),
    night: theme('#15171c', '#e9ebef', '#8b92a0', '#333844', '#8fc1ff', '#ff7b86', '#1e2129', '#c3a6ff', '#7fd4ff', '#a9d29b', '#6a7180'),
    mono: theme('#ffffff', '#000000', '#6f6f6f', '#c4c4c4', '#000000', '#000000', '#efefef', '#333333', '#000000', '#333333', '#a0a0a0'),
  };
  const RTL = /^(ar|he|fa|ur|yi|dv|ps)\b/;
  // How far a page's corner sprigs reach, as shares of its short side: what stays free at both sides, at the foot, and under
  // rows of text that start at the edge; how far along the foot a list of names begins; and for headings of columns that
  // run to the top right corner, how far from its side or from the top they stay
  const SPRIGS = { flowers: { side: 0.08, foot: 0.1, rows: 0.18, list: 0.28, far: 0.12 }, blossom: { foot: 0.1, rows: 0.15, list: 0.25, top: 0.24 },
    botanical: { foot: 0.1, rows: 0.13, list: 0.2, top: 0.18 }, meadow: { foot: 0.15, rows: 0.15 }, night: { foot: 0.05, rows: 0.05, top: 0.14 } };
  const TEXT = { s: 0.85, m: 1, l: 1.2 };
  const LEAST = 1.765;   // 5 pt in millimetres

  const fmts = new Map();
  function format(lang, opts) {
    const id = lang + JSON.stringify(opts);
    if (!fmts.has(id)) fmts.set(id, new Intl.DateTimeFormat(lang, Object.assign({ timeZone: 'UTC', calendar: 'gregory' }, opts)));
    return fmts.get(id);
  }
  // Chromium knows no Icelandic: its months and weekdays would come out in English
  const ICELANDIC = { month: { long: 'janúar febrúar mars apríl maí júní júlí ágúst september október nóvember desember', short: 'jan. feb. mar. apr. maí jún. júl. ágú. sep. okt. nóv. des.', narrow: 'J F M A M J J Á S O N D' },
    weekday: { long: 'sunnudagur mánudagur þriðjudagur miðvikudagur fimmtudagur föstudagur laugardagur', short: 'sun. mán. þri. mið. fim. fös. lau.', narrow: 'S M Þ M F F L' } };
  const icelandic = (lang) => /^is\b/.test(lang);
  /** A month or weekday as it stands alone. part: 'month' | 'weekday'; form: 'long' | 'short' | 'narrow' */
  function wordFor(lang, part, form, date) {
    if (icelandic(lang)) return ICELANDIC[part][form].split(' ')[part === 'month' ? date.getUTCMonth() : date.getUTCDay()];
    // alone, a Greek month is written as beside a day ("of March"); with its year it is the name itself
    if (part === 'month' && form === 'long' && /^el\b/.test(lang)) return format(lang, { month: 'long', year: 'numeric' }).formatToParts(date).find((p) => p.type === 'month').value;
    return format(lang, { [part]: form }).format(date);
  }
  const dayMonth = (lang, k) => (icelandic(lang) ? D.parts(k).d + '. ' + wordFor(lang, 'month', 'short', at(k)) : format(lang, { day: 'numeric', month: 'short' }).format(at(k)));
  /** The country a language without one is most used in: the week of plain Swedish starts on a Monday. */
  const likely = (lang) => { try { return new Intl.Locale(lang).maximize().region || ''; } catch (e) { return ''; } };
  const at = (k) => new Date(k + 'T12:00:00Z');
  const cap = (s, lang) => (s ? s.charAt(0).toLocaleUpperCase(lang) + s.slice(1) : s);

  /** env: { lang, measure, days (CalMarks), photo(i, w, h) -> ref | null, second(key) -> string } */
  function context(asked, env) {
    const sprig = asked.artPlace === 'corners' && SPRIGS[asked.art];
    const design = sprig || !asked.art ? asked : Object.assign({}, asked, { artPlace: 'banner' });   // mountains have no corners to stand in
    const paper = Paper.size(design.paper, Design.orientation(design), design.custom);
    const lang = env.lang || 'en';
    const colors = Object.assign({}, THEMES[design.theme] || THEMES.clean);
    if (design.accent) colors.accent = design.accent;
    const region = (design.countries[0] && design.countries[0].cc) || (lang.match(/-([A-Z]{2})\b/) || [])[1] || likely(lang);
    const rules = D.weekRules(region);
    const weekStart = design.weekStart === 'auto' ? rules.first : design.weekStart;
    const short = Math.min(paper.w, paper.h);
    const margin = Math.min(design.margin, short * 0.12);
    const binding = design.binding ? Math.max(9, short * 0.05) : 0;
    const past = (what, from) => (sprig ? Math.max(0, (sprig[what] || 0) * short - from) : 0), side = past('side', margin), foot = past('foot', margin);
    const area = { x: margin + side, y: margin + binding, w: paper.w - 2 * (margin + side), h: paper.h - 2 * margin - binding - foot };
    const unit = (short / 100) * TEXT[design.text];
    // the weekly day of rest is red (Sunday; Saturday in Israel, Friday where the weekend has no Sunday), Saturdays by choice
    const rest = rules.weekend.includes(0) ? 0 : region === 'IL' ? 6 : 5;
    const redDays = design.redWeekend ? [rest, ...(design.redSaturday && rules.weekend.includes(6) && rest !== 6 ? [6] : [])] : [];
    const own = Design.renameMap(design.renames);
    /** A month or weekday name, or the person's own word for its full name, cut down where a short one is asked for. */
    function named(date, part, style) {
      if (part === 'weekday' && style !== 'narrow') style = { short: 'short', letter: 'narrow' }[design.dayNames] || style;
      const word = (form) => own.get(wordFor(lang, part, form, date).toLocaleLowerCase());
      // an own word for the short form ("tors = To") counts where the short one is printed
      const brief = own.size && style === 'short' && word('short');
      if (brief) return brief;
      const mine = own.size && word('long');
      if (!mine) return cap(wordFor(lang, part, style, date), lang);
      return style === 'long' ? mine : Array.from(mine).slice(0, style === 'narrow' ? 1 : 3).join('');
    }
    return {
      design, env, paper, lang, colors, weekStart, weekend: rules.weekend, redDays, rtl: RTL.test(lang), area, margin, unit, text: TEXT[design.text], font: design.font,
      titleFont: design.titleFont || design.font, corners: sprig ? { rows: past('rows', margin + foot), list: past('list', margin + side), far: past('far', margin + side), top: past('top', 0) } : null,
      months: Design.months(design),
      days: env.days || new Map(),
      day: (k) => (env.days && env.days.get(k)) || null,
      monthName: (y, m, style = 'long') => named(at(D.key(y, m, 15)), 'month', style),
      weekdayName: (dow, style = 'short') => named(at(D.key(2023, 1, 1 + dow)), 'weekday', style),   // 1 January 2023 was a Sunday
      number: (n) => new Intl.NumberFormat(lang, { useGrouping: false }).format(n),
      dayMonth: (k) => dayMonth(lang, k),
      // of the week that starts on k, whatever day that is: US weeks go by their middle day, ISO weeks by their Thursday
      weekNumber: (k) => (design.weekNums === 'us' ? D.usWeek(D.add(k, 3)) : D.isoWeek(D.add(k, (4 - D.weekday(k) + 7) % 7)).week),
    };
  }

  function newPage(ctx) {
    const page = Page.create(ctx.paper.w, ctx.paper.h, { measure: ctx.env.measure });
    const b = ctx.design.bleed;
    page.rect(-b, -b, ctx.paper.w + 2 * b, ctx.paper.h + 2 * b, { fill: ctx.colors.paper });
    if (ctx.design.hole) page.circle(ctx.paper.w / 2, 7, 2.5, { stroke: ctx.colors.muted, sw: 0.2 });
    return page;
  }

  /** The size at which a text fits max: the style's own, or smaller, but never under least. */
  function fitted(page, text, style, max, least = 0) {
    const w = page.width(text, style);
    return w > max ? Math.max(Math.min(least, style.size), (style.size * max * 0.999) / w) : style.size;
  }
  /** The big name of a page. A title font has one weight only; the plain font is set bold. */
  function titleStyle(ctx, size, style) {
    const script = ctx.design.titleFont === 'script' || ctx.design.titleFont === 'hand';
    return Object.assign({ font: ctx.titleFont, size: size * (script ? 1.2 : 1), bold: !ctx.design.titleFont, fill: ctx.colors.accent }, style);
  }
  /** How far a heading's J or y hangs below its line, as a share of the size asked for: the written fonts loop deep. */
  const drop = (ctx) => ({ script: 0.46, hand: 0.34 }[ctx.design.titleFont] || 0.23);
  const heading = (page, ctx, x, y, text, size, style) => page.text(x, y, text, titleStyle(ctx, size, style));
  // scripts whose letters may be set apart; joined and combining scripts are left as they are
  const SPACEABLE = /^[\u0020-\u024f\u0370-\u052f\u1e00-\u1fff\u2000-\u206f\u20a0-\u20bf]*$/;
  function caps(page, ctx, x, y, text, style) {
    const value = String(text).toLocaleUpperCase(ctx.lang);
    const size = style.size || 3, track = size * (style.track == null ? 0.18 : style.track);
    const st = Object.assign({ font: ctx.font, fill: ctx.colors.muted }, style, { align: 'left', max: undefined, track: undefined });
    const chars = Array.from(value);
    const widths = chars.map((c) => page.width(c, st));
    const total = widths.reduce((a, b) => a + b, 0) + track * (chars.length - 1);
    if (!SPACEABLE.test(value) || (style.max && total > style.max)) return page.text(x, y, value, Object.assign({}, st, { align: 'center', max: style.max }));
    let at = x - total / 2;
    chars.forEach((c, i) => { if (c !== ' ') page.text(at, y, c, st); at += widths[i] + track; });
    return null;
  }
  /** The artwork around a page's corners, drawn before anything else so that words lie on top. */
  function dress(page, ctx, month) {
    if (ctx.corners) Art.draw(page, ctx.design.art, { x: -ctx.design.bleed, y: -ctx.design.bleed, w: ctx.paper.w + 2 * ctx.design.bleed, h: ctx.paper.h + 2 * ctx.design.bleed }, { month, place: 'corners', seed: ctx.design.year + ctx.design.seed * 101 });
  }

  /** "2027", or "2027–2028" for a year that does not start in January, after the person's own title. */
  function titled(ctx, months = ctx.months) {
    const years = [...new Set([months[0].y, months[months.length - 1].y])].map(ctx.number), own = ctx.design.title;
    return [own, years.every((y) => own.includes(y)) ? '' : (own ? '  ·  ' : '') + years.join('–')];
  }
  const title = (ctx, months) => titled(ctx, months).join('');
  const years = (ctx, months = ctx.months) => [...new Set([months[0].y, months[months.length - 1].y])].map(ctx.number).join('–');
  const headingWidth = (page, ctx, text, size) => page.width(text, titleStyle(ctx, size));
  /** A long title is set smaller, and then cut; the year after it never is. */
  function headline(page, ctx, x, y, months, size, width) {
    const max = ctx.corners ? Math.min(width, ctx.paper.w - Math.min(ctx.paper.w, ctx.paper.h) * 0.4) : width;   // between the sprigs
    const [own, year] = titled(ctx, months), st = titleStyle(ctx, size, { align: 'center' });
    st.size = fitted(page, own + year, st, max, st.size * 0.5);
    return page.text(x, y, (year && own ? page.fit(own, st, max - page.width(year, st)) : own) + year, st);
  }

  /** The marked days of some months as lines of a list: one line for a trip over several days, one for what comes back
   *  within weeks (the bins), which would fill it otherwise. all: observances and other days too. -> [{ k, end?, days?, mark }] */
  function listed(ctx, months, all) {
    const rows = [], seen = new Map();
    for (const { y, m } of months) for (let d = 1; d <= D.daysIn(y, m); d++) {
      const k = D.key(y, m, d), info = ctx.day(k);
      for (const mark of info ? info.list : []) {
        if (!all && !['public', 'own', 'faith'].includes(mark.kind)) continue;
        const id = mark.often ? 'often ' + mark.text : mark.run ? 'run ' + mark.run.id : '', row = id && seen.get(id);
        if (row) { if (mark.often) row.days.push(k); else row.end = k; continue; }
        const made = mark.often ? { k, days: [k], mark } : { k, mark };
        rows.push(made);
        if (id) seen.set(id, made);
      }
    }
    return rows;
  }
  /** "5 Jul – 25 Jul", or a dot for what comes back within weeks: its days carry the same dot. */
  const when = (ctx, row) => (row.days ? '●' : row.end ? ctx.dayMonth(row.k) + ' – ' + ctx.dayMonth(row.end) : ctx.dayMonth(row.k));
  /** The box for a list of names at the foot of a page: to the right of the sprig in the corner. */
  const footed = (ctx, box) => (ctx.corners ? { x: box.x + ctx.corners.list, w: box.w - ctx.corners.list } : box);
  /** A box kept clear of the sprig in the upper right corner, for what is written along its top and right side. */
  function cleared(ctx, box) {
    const { far, top } = ctx.corners || { far: 0, top: 0 }, y = Math.max(box.y, top);
    return { x: box.x, y, w: box.w - far, h: box.y + box.h - y };
  }
  /** A colour thinned with the paper's, for the band behind an own date. share: how much of the colour is left. */
  function pale(ctx, color, share) {
    const part = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return '#' + [0, 1, 2].map((i) => Math.round(part(color, i) * share + part(ctx.colors.paper, i) * (1 - share)).toString(16).padStart(2, '0')).join('');
  }

  /** The photo of a page of several months (its first month's, or the one in the page's turn), else the artwork, along the
   *  top: share of the height, as the picture size says. -> how far down it reaches, 0 when there is none */
  function strip(page, ctx, share, months, index) {
    const { design, paper } = ctx, b = design.bleed, h = (paper.h * share * design.picture) / 100;
    const at = { x: -b, y: -b, w: paper.w + 2 * b, h: h + b }, photo = design.photo !== 'none' && ctx.env.photo, first = ctx.months.indexOf(months[0]);
    const ref = photo ? photo(first, at.w, at.h) || photo(index, at.w, at.h) : null;
    if (ref) page.image(at.x, at.y, at.w, at.h, ref);
    // (the roses of June stand for a whole year)
    else if (design.art && design.artPlace === 'banner') Art.draw(page, design.art, at, { month: months[0].m === 1 ? 6 : months[0].m, seed: design.year + design.seed * 101 + index });
    else return 0;
    return h;
  }

  /** phase 0 new (filled), 1 first quarter, 2 full (ring), 3 last quarter. Seen from the northern hemisphere. on: its colour on a filled day. */
  function moon(page, ctx, x, y, r, phase, on) {
    const c = on || ctx.colors.muted;
    if (phase === 0) { page.circle(x, y, r, { fill: on || ctx.colors.ink }); return; }
    page.circle(x, y, r, { stroke: c, sw: r * 0.18 });
    if (phase === 1) page.path(`M ${x} ${y - r} A ${r} ${r} 0 0 1 ${x} ${y + r} Z`, { fill: c });
    if (phase === 3) page.path(`M ${x} ${y - r} A ${r} ${r} 0 0 0 ${x} ${y + r} Z`, { fill: c });
  }

  const color = (ctx, mark) => mark.color || { public: ctx.colors.off, own: ctx.colors.own, faith: ctx.colors.faith, observance: ctx.colors.extra, day: ctx.colors.extra, season: ctx.colors.extra }[mark.kind] || ctx.colors.ink;
  /** A holiday or the weekly day of rest: red, and bold so that it still stands out printed without colour. */
  const isRed = (ctx, k) => !!(ctx.day(k) && ctx.day(k).off) || ctx.redDays.includes(D.weekday(k));
  /** The colour of a day's number. */
  function numberColor(ctx, k) {
    const info = ctx.day(k);
    if (info && info.off) return ctx.colors.off;
    if (ctx.redDays.includes(D.weekday(k))) return ctx.colors.off;
    return ctx.colors.ink;
  }
  /** The x of column c of n in a box, mirrored for a right-to-left language. */
  const column = (ctx, box, c, n) => box.x + ((ctx.rtl ? n - 1 - c : c) * box.w) / n;

  /** A small month in box { x, y, w, h }. opts: { year: true to add the year to the name, numbers: week numbers } */
  function mini(page, ctx, box, y, m, opts = {}) {
    const weeks = D.monthGrid(y, m, ctx.weekStart, 6);
    const cw = box.w / 7, rh = box.h / 8.1;
    const size = Math.min(rh, cw * 0.72, (Math.min(rh * 0.78, cw * 0.56) * ctx.design.numberSize) / 100);
    const font = ctx.font;
    page.text(box.x + box.w / 2, box.y + rh * 0.85, ctx.monthName(y, m) + (opts.year ? ' ' + ctx.number(y) : ''), { font, size: size * 1.2, bold: true, fill: ctx.colors.accent, align: 'center', max: box.w });
    for (let c = 0; c < 7; c++) {
      const dow = (ctx.weekStart + c) % 7;
      page.text(column(ctx, box, c, 7) + cw / 2, box.y + rh * 1.85, ctx.weekdayName(dow, 'narrow'), { font, size: size * 0.82, fill: ctx.colors.muted, align: 'center' });
    }
    page.line(box.x, box.y + rh * 2.1, box.x + box.w, box.y + rh * 2.1, { stroke: ctx.colors.line, sw: Math.min(0.25, rh * 0.06) });
    weeks.forEach((week, r) => week.forEach((d, c) => {
      if (!d.in) return;
      const x = column(ctx, box, c, 7) + cw / 2, base = box.y + rh * (3 + r) - rh * 0.12;
      const info = ctx.day(d.key);
      const marked = info && info.list.some((e) => e.kind === 'own' || e.kind === 'faith');
      if (info && info.off) page.circle(x, base - size * 0.36, Math.min(cw, rh) * 0.47, { fill: ctx.colors.tint });
      page.text(x, base, ctx.number(d.d), { font, size, fill: numberColor(ctx, d.key), bold: isRed(ctx, d.key), align: 'center' });
      if (marked) page.circle(x, base + rh * 0.14, Math.max(0.2, size * 0.08), { fill: color(ctx, info.list.find((e) => e.kind === 'own' || e.kind === 'faith')) });
    }));
  }

  return { THEMES, LEAST, context, newPage, title, years, headingWidth, fitted, heading, drop, headline, caps, dress, strip, moon, color, numberColor, isRed, column, mini, listed, when, footed, cleared, pale };
});
