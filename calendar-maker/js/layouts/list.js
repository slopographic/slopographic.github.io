// The list calendar (the family calendar on the kitchen wall): a month to a page, a line for every day with its date,
// weekday, holidays and moon down one side (either one), and columns beside them, one for each person, meal or habit. The month can
// run in one block, in two halves side by side (or more, by itself, on a low page), or over two or three pages for taller lines. An own date written "Alva: dentist" lands in the column named Alva.
// Pure; also module.exports. window.CalList:  pages(ctx) -> [{ page, label }]
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalLayout', './common.js'), need('SlopArt', '../../../shared/pagedraw/art/art.js'), need('CalNames', './names.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalList = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, L, Art, Names) {
  'use strict';
  const LOWEST = 3.2;   // mm: a line that holds a weekday and a name under it, both near 5 pt
  const WEEK = { sv: 'v', nb: 'u', da: 'u', de: 'KW', nl: 'wk', fi: 'vk', fr: 'S', es: 'S', pt: 'S', it: 'S', pl: 'T' };

  /** How far letters reach above and below their baseline: a capital and a g, or a Chinese, Thai or Arabic sign, which are taller. */
  const reach = (ctx) => (/^(ja|zh|ko|th|lo|km|my|hi|mr|ne|bn|ta|te|kn|ml|gu|si|ar|fa|ur)\b/.test(ctx.lang) ? [0.84, 0.18] : [0.73, 0.2]);

  /** The day's entries split into the ones for a named column and the ones beside the date. */
  function sort(info, columns) {
    const beside = [], inColumn = new Map();
    for (const mark of info ? info.list : []) {
      const m = mark.kind === 'own' ? /^([^:]{1,24}):\s*(.+)$/.exec(mark.text) : null;
      const at = m ? columns.findIndex((c) => c && c.toLocaleLowerCase() === m[1].trim().toLocaleLowerCase()) : -1;
      if (at < 0) beside.push(mark);
      else { if (!inColumn.has(at)) inColumn.set(at, []); inColumn.get(at).push(Object.assign({}, mark, { text: m[2] })); }
    }
    return { beside, inColumn };
  }

  /** The sizes in a line of height h: the weekday, the name under it and the date. The weekday is the same on every line,
   *  named or not. The two share the height in the ratio asked for, so that neither gets only what the other leaves. */
  function lineSizes(ctx, h, dateW) {
    const { design, unit } = ctx, dates = design.numberSize / 100, text = { s: 0.88, m: 1, l: 1.09 }[design.text], ratio = design.subSize / 100;
    const ink = reach(ctx)[0] + reach(ctx)[1], both = h * Math.min(0.99 / ink, (0.9 / ink) * text * dates);
    let small = Math.min(both / (1 + ratio), Math.max(L.LEAST * 1.1, dateW * 0.11 * Math.min(1.25, dates)), unit * (design.monthPages > 1 ? 3.2 : 2.4) * dates);
    let under = Math.max(small * ratio, Math.min(L.LEAST, h * 0.48));
    // what the letters cover, from a capital's top to a g's foot, stays inside the line; the weekday gives way first
    small = Math.max(under, Math.min(small, (h * 0.99) / ink - under));
    const fit = Math.min(1, (h * 0.99) / ink / (small + under));
    return { small: small * fit, under: under * fit, number: Math.min(h * 0.95, dateW * 0.4, Math.min(h * 0.72 * text, dateW * 0.2, unit * 4.6) * dates) };
  }
  /** The sizes, and whether weekdays are written in full, for every line of the calendar: worked out once, from all its
   *  days, so that no block, page or month differs from another. */
  function look(ctx, page, h, dateW) {
    const id = h.toFixed(2) + ' ' + dateW.toFixed(2), { design, unit, font } = ctx;
    if (ctx.lines && ctx.lines.id === id) return ctx.lines;
    const size = lineSizes(ctx, h, dateW), other = { font, size: Math.max(L.LEAST, size.small * 0.62) };
    const days = ctx.months.flatMap(({ y, m }) => Array.from({ length: D.daysIn(y, m) }, (_, i) => D.key(y, m, i + 1))), moons = days.some((k) => ctx.day(k) && ctx.day(k).moon != null);
    const room = (moon) => dateW - size.number * 1.45 - unit * (moon ? 4 : 1.6);   // for the weekday and the names, beside the number
    // the day in another calendar, mostly a number: the few long ones, where its month begins, shrink on their own line
    const widths = ctx.env.second ? days.map((k) => page.width(ctx.env.second(k), other)).sort((a, b) => a - b) : [], beside = widths.length ? widths[widths.length >> 1] + unit : 0;
    const long = Math.max(...[0, 1, 2, 3, 4, 5, 6].map((w) => page.width(ctx.weekdayName(w, 'long'), { font, size: size.small, bold: true })));
    const fit = (room(moons) - beside) / long, full = (design.dayNames === 'long' || dateW > unit * 26) && fit > 0.8;   // whole words, a little smaller where they must
    const small = size.small * (full ? Math.min(1, fit * 0.999) : 1);
    return (ctx.lines = { id, small, under: Math.min(size.under, small), number: size.number, other, room, full });
  }
  const headRow = (ctx) => (ctx.design.columns.some(Boolean) ? Math.max(4.5, ctx.unit * 3.8) : ctx.design.headRow ? Math.max(4, ctx.unit * 3) : 0);   // no names: no row

  /** One block of days: its heading line with the column names, and a line a day. rows: lines to make room for. -> names only counted */
  function table(page, ctx, box, y, m, first, last, rows) {
    const { colors, font, unit, design } = ctx, headH = headRow(ctx);
    let columns = design.columns.length ? design.columns : [''], left = 0;
    const blank = !columns.some(Boolean) && !design.boxes, narrow = blank && box.w < 45;   // on a card the names need the width more than the columns do
    const usual = Math.min(box.w * (narrow ? 0.86 : 0.62), Math.max(box.w * (columns.length > 5 ? 0.26 : blank && box.w < 80 ? 0.5 : 0.32), unit * 27, 30));
    const dateW = Math.min(box.w * (narrow ? 0.9 : 0.78), Math.max(box.w * 0.14, (usual * design.dateSize) / 100));
    if (blank && (box.w - dateW) / columns.length < 6) columns = [''];   // too narrow to write in: one space
    const sizes = columns.map((c, i) => design.colSizes[i] || 100), all = sizes.reduce((a, b) => a + b, 0);
    const widths = sizes.map((v) => ((box.w - dateW) * v) / all), rh = (box.h - headH) / rows, sw = Math.max(0.12, unit * 0.09);
    const onRight = (design.dateSide === 'end') !== !!ctx.rtl;   // the date column's side; 'start' is where reading starts
    const colsX = onRight ? box.x : box.x + dateW, dateX = onRight ? box.x + box.w - dateW : box.x;
    const colX = (i) => colsX + widths.slice(ctx.rtl ? i + 1 : 0, ctx.rtl ? columns.length : i).reduce((a, b) => a + b, 0);
    const start = ctx.rtl ? 'right' : 'left', end = ctx.rtl ? 'left' : 'right', dir = ctx.rtl ? -1 : 1;
    const { small, under, number, other, room, full } = look(ctx, page, rh, dateW), [up, down] = reach(ctx), second = ctx.env.second || (() => '');
    const bottom = box.y + headH + rh * (last - first + 1);


    if (headH) columns.forEach((name, i) => page.text(colX(i) + widths[i] / 2, box.y + headH * 0.68, name, { font, size: Math.min(headH * 0.56, widths[i] * 0.2), bold: true, fill: colors.accent, align: 'center', max: widths[i] * 0.94 }));
    for (let d = first; d <= last; d++) {
      const k = D.key(y, m, d), info = ctx.day(k), dow = D.weekday(k), top = box.y + headH + (d - first) * rh;
      const off = (info && info.off) || ctx.redDays.includes(dow);
      if (off || ctx.weekend.includes(dow)) page.rect(box.x, top, box.w, rh, { fill: colors.tint });
      const { beside: names, inColumn } = sort(info, columns), moon = !!info && info.moon != null;
      const nx = ctx.rtl ? dateX + dateW - unit * 0.8 : dateX + unit * 0.8;
      page.text(nx + dir * number * 1.15, top + rh * 0.5 + number * 0.36, ctx.number(d), { font, size: number, bold: !!off, fill: L.numberColor(ctx, k), align: end });
      const tx = nx + dir * number * 1.45;
      const day = ctx.weekdayName(dow, full ? 'long' : 'short');   // whole words, or short ones; never cut ones
      // a day with a name: the weekday above, the name under it
      const slack = rh - (small + under) * (up + down), gap = Math.max(0, Math.min(slack * 0.35, under * 0.25));
      const base = top + (names.length ? (slack - gap) / 2 + small * up : rh * 0.5 + small * up * 0.5);
      page.text(tx, base, day, { font, size: small, bold: !!off, fill: off ? colors.off : colors.ink, align: start, max: room(moon) });
      if (names.length) left += Names.line(page, ctx, tx, base + small * down + gap + under * up, names, { font, size: under, bold: !!off }, room(moon));
      const edge = (v) => (ctx.rtl ? dateX + v : dateX + dateW - v);
      if (moon) L.moon(page, ctx, edge(unit * 1.6), top + rh / 2, Math.min(rh * 0.2, unit * 0.9), info.moon);
      const label = second(k), spare = label ? room(moon) - page.width(day, { font, size: small, bold: !!off }) - unit * 0.3 : 0;
      if (label) page.text(edge(unit * (moon ? 3.2 : 0.8)), base, label, Object.assign({ fill: colors.muted, align: end }, other, { size: L.fitted(page, label, other, spare) }));
      if (design.weekNums !== 'off' && dow === ctx.weekStart) {
        const size = Math.max(Math.min(L.LEAST, rh * 0.4), small * 0.6), week = ctx.number(ctx.weekNumber(k)), tag = (WEEK[ctx.lang.split('-')[0]] || 'W') + ' ' + week;
        const thin = page.width(tag, { font, size }) > widths[0] - unit * 0.8;   // the number alone
        page.text(ctx.rtl ? colX(0) + widths[0] - unit * 0.4 : colX(0) + unit * 0.4, top + size * 1.05, thin ? week : tag, { font, size, fill: colors.muted, align: start });
      }
      columns.forEach((name, i) => {
        const x = colX(i), cw = widths[i], mine = inColumn.get(i);
        // a trip over several days fills its lines, and is named on the first one and after a page turn
        const trips = mine ? mine.filter((e) => e.run) : [], words = mine ? mine.filter((e) => !e.run || e.run.first === k || d === first) : [];
        if (trips.length) page.rect(x, top, cw, rh, { fill: L.pale(ctx, L.color(ctx, trips[0]), 0.18) });
        const size = Math.min(rh * 0.6, under * 1.1);
        if (words.length) left += Names.line(page, ctx, x + cw / 2, top + rh * 0.5 + size * 0.36, words, { font, size }, cw - unit * 0.8, 'center');
        else if (design.boxes && !mine) {
          const side = Math.min(rh * 0.55, cw * 0.4, unit * 2.6);
          page.rect(x + cw / 2 - side / 2, top + rh / 2 - side / 2, side, side, { stroke: colors.muted, sw: sw, r: side * 0.18 });
        }
      });
      if (dow === ctx.weekStart && d > first) page.line(box.x, top, box.x + box.w, top, { stroke: colors.muted, sw: sw * 1.6 });
      else page.line(box.x, top, box.x + box.w, top, { stroke: colors.line, sw });
    }
    page.line(box.x, box.y + headH, box.x + box.w, box.y + headH, { stroke: colors.muted, sw: sw * 1.6 });
    page.line(box.x, bottom, box.x + box.w, bottom, { stroke: colors.muted, sw });
    for (let i = 0; i < columns.length; i++) for (const x of [colX(i), colX(i) + widths[i]]) page.line(x, box.y, x, bottom, { stroke: colors.line, sw });
    page.rect(box.x, box.y, box.w, bottom - box.y, { stroke: colors.line, sw });
    return left;
  }

  /** How many blocks a page's days stand in side by side: two when asked for, and on a low page as many as give each line
   *  its height while a block is still wide enough to read (sooner where there is width to spare). */
  function blocks(ctx, box, days) {
    let n = ctx.design.halves && ctx.design.monthPages === 1 ? 2 : 1;
    const w = () => box.w / (n + 1);
    while ((box.h - headRow(ctx)) / Math.ceil(days / n) < (w() > 85 ? LOWEST * 1.25 : LOWEST) && n < 4 && w() >= 20) n++;
    return n;
  }

  /** One page of a month; part: which of the month's pages, when its lines are spread over several. */
  function one(ctx, { y, m }, index, part) {
    const { design, paper, area, unit, margin } = ctx, b = design.bleed;
    const page = L.newPage(ctx);
    L.dress(page, ctx, m);
    let box = { x: area.x, y: area.y, w: area.w, h: area.h - (ctx.corners ? ctx.corners.rows : 0) };   // clear of the corner sprig
    // the picture runs along the bottom (a photo may be put on top instead)
    const tall = paper.h > paper.w;
    const share = ((design.photo === 'top' ? 0.22 : tall ? 0.15 : 0.16) * design.picture * (paper.h < 75 ? 0.5 : 1)) / 100;   // a card has no height to spare
    const at = design.photo === 'top' ? { x: -b, y: -b, w: paper.w + 2 * b, h: paper.h * share + b }
      : { x: -b, y: paper.h * (1 - share), w: paper.w + 2 * b, h: paper.h * share + b };
    const photo = (i) => (design.photo !== 'none' && ctx.env.photo ? ctx.env.photo(i, at.w, at.h) : null), ref = photo(index);
    const drawn = !ref && !!design.art && design.artPlace === 'banner';
    if (ref || drawn || ctx.months.some((_, i) => photo(i))) {   // a month without a photo keeps its place free: every month has the same lines
      if (ref) page.image(at.x, at.y, at.w, at.h, ref);
      else if (drawn) Art.draw(page, design.art, at, { month: m, seed: design.year + design.seed * 101 });
      box = design.photo === 'top' ? { x: area.x, y: paper.h * share + margin * 0.5, w: area.w, h: paper.h * (1 - share) - margin * 1.5 }
        : { x: area.x, y: area.y, w: area.w, h: paper.h * (1 - share) - area.y - margin * 0.4 };
    }
    const hundredth = Math.min(paper.w, paper.h) / 100, headH = Math.min(box.h * 0.09, hundredth * 9);   // larger text is for the days: the heading does not take their room
    const name = ctx.monthName(y, m) + ' ' + ctx.number(y), shy = ctx.corners ? ctx.corners.list : 0;   // the sprig in the upper right corner
    if (design.header === 'centered') L.heading(page, ctx, box.x + box.w / 2, box.y + headH * 0.72, name, headH * 0.66, { align: 'center', max: box.w });
    else L.heading(page, ctx, ctx.rtl ? box.x + box.w - shy : box.x, box.y + headH * 0.72, name, headH * 0.66, { align: ctx.rtl ? 'right' : 'left', max: box.w - shy });
    const said = { font: ctx.font, size: headH * 0.26, fill: ctx.colors.muted, align: ctx.rtl ? 'left' : 'right', max: box.w * 0.28 };
    if (design.title) page.text(ctx.rtl ? box.x : box.x + box.w - shy, box.y + headH * 0.72, design.title, Object.assign(said, { size: L.fitted(page, design.title, said, said.max, L.LEAST) }));
    let grid = { x: box.x, y: box.y + headH + hundredth * 0.6, w: box.w, h: box.h - headH - hundredth * 0.6 };
    if ((design.dateSide === 'end') !== !!ctx.rtl) grid = L.cleared(ctx, grid);   // the dates stand at the right
    // as for 31 days in every month, so that each has the same line height; more pages a month give fewer, taller lines
    const days = D.daysIn(y, m), onPage = Math.ceil(31 / design.monthPages), n = blocks(ctx, grid, onPage), rows = Math.ceil(onPage / n);
    const gap = unit * 2, w = (grid.w - gap * (n - 1)) / n;
    let left = 0;
    for (let i = 0; i < n; i++) {
      const first = part * onPage + i * rows + 1, last = Math.min(days, (part + 1) * onPage, first + rows - 1);
      if (first <= last) left += table(page, ctx, { x: grid.x + (ctx.rtl ? n - 1 - i : i) * (w + gap), y: grid.y, w, h: grid.h }, y, m, first, last, rows);
    }
    return { page, label: design.monthPages > 1 ? name + ' (' + ctx.number(part + 1) + '/' + ctx.number(design.monthPages) + ')' : name, month: index, left };
  }

  const pages = (ctx) => ctx.months.flatMap((v, i) => Array.from({ length: ctx.design.monthPages }, (_, part) => one(ctx, v, i, part)));
  return { pages, sort };
});
