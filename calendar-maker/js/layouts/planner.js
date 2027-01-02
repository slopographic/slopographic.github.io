// Year planners for a wall: 'planner' puts the months in columns with a line per date and the holiday names beside it;
// 'linear' puts a month on each row, lined up by weekday, so a week reads across every month. Pure; also module.exports.
// window.CalPlanner:  columns(ctx) -> pages        linear(ctx) -> pages
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalLayout', './common.js'), need('CalNames', './names.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalPlanner = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, L, Names) {
  'use strict';

  /** The picture along the top and the heading under it. -> the box left for the days */
  function head(page, ctx, months, index) {
    const { area, margin } = ctx, short = Math.min(ctx.paper.w, ctx.paper.h);
    L.dress(page, ctx, months[0].m);
    const strip = L.strip(page, ctx, 0.13, months, index), y = strip ? strip + margin * 0.3 : area.y;
    const h = Math.min((area.y + area.h - y) * 0.09, short * 0.09);
    L.headline(page, ctx, area.x + area.w / 2, y + h * 0.72, months, h * 0.7, area.w);
    return L.cleared(ctx, { x: area.x, y: y + h, w: area.w, h: area.y + area.h - y - h });
  }
  /** Evenly over as few pages as will do: 13 months are 7 and 6, not 12 and a single one stretched over a page. */
  function spread(months, most) {
    const pages = Math.ceil(months.length / most), each = Math.floor(months.length / pages), over = months.length % pages;
    return Array.from({ length: pages }, (_, i) => months.slice(i * each + Math.min(i, over), (i + 1) * each + Math.min(i + 1, over)));
  }
  /** Columns or rows to divide a page in: its months, or a little more where a fuller page comes before it. */
  const places = (months, most) => Math.max(months.length, Math.ceil(most * 0.8));

  function columnPage(ctx, months, index, most) {
    const { unit, colors, font, design } = ctx, n = places(months, most);
    const page = L.newPage(ctx);
    const box = head(page, ctx, months, index), nameH = Math.max(4, unit * 3.6);
    const grid = { x: box.x, y: box.y + nameH, w: box.w, h: box.h - nameH - (ctx.corners ? ctx.corners.rows : 0) };
    const cw = grid.w / n, rh = grid.h / 31, sw = Math.max(0.1, unit * 0.08);
    const size = Math.min(rh * 0.9, cw * 0.165, (Math.min(rh * 0.62, cw * 0.11) * ctx.text * design.numberSize) / 100);
    // the date and its weekday take what they need; the rest of the line is for the names
    const letter = { font, size: size * 0.85 }, numberW = page.width(ctx.number(30), { font, size, bold: true }) + size * 0.25;
    const letterW = Math.max(...[0, 1, 2, 3, 4, 5, 6].map((w) => page.width(ctx.weekdayName(w, 'narrow'), letter))) + size * 0.35;
    let left = 0;
    months.forEach(({ y, m }, c) => {
      const x = L.column(ctx, grid, c, n), name = { font, size: nameH * 0.55, bold: true, fill: colors.accent, align: 'center', max: cw };
      const word = ctx.monthName(y, m, page.width(ctx.monthName(y, m), name) * 0.8 <= cw * 0.92 ? 'long' : 'short');
      page.text(x + cw / 2, grid.y - nameH * 0.3, word, Object.assign(name, { size: L.fitted(page, word, name, cw * 0.92, 1.4) }));
      for (let d = 1; d <= D.daysIn(y, m); d++) {
        const k = D.key(y, m, d), top = grid.y + (d - 1) * rh, info = ctx.day(k), dow = D.weekday(k);
        if (ctx.weekend.includes(dow) || (info && info.off)) page.rect(x, top, cw, rh, { fill: colors.tint });
        const start = ctx.rtl ? x + cw - unit * 0.5 : x + unit * 0.5, align = ctx.rtl ? 'right' : 'left', dir = ctx.rtl ? -1 : 1;
        const base = top + rh * 0.5 + size * 0.36;
        page.text(start, base, ctx.number(d), { font, size, bold: true, fill: L.numberColor(ctx, k), align });
        page.text(start + dir * numberW, base, ctx.weekdayName(dow, 'narrow'), Object.assign({ fill: colors.muted, align }, letter));
        let used = numberW + letterW, end = unit * 0.4;   // what the line loses at either end
        // a trip over several days is a stripe down its days, named where it starts and at the top of a month
        const runs = info ? info.list.filter((e) => e.run) : [], words = info ? info.list.filter((e) => !e.run || e.run.first === k || d === 1) : [];
        runs.slice(0, 3).forEach((e, i) => page.rect(ctx.rtl ? x + sw + i * unit * 0.7 : x + cw - sw - (i + 1) * unit * 0.7, top, unit * 0.5, rh, { fill: L.color(ctx, e) }));
        end += Math.min(3, runs.length) * unit * 0.7;
        if (design.weekNums !== 'off' && dow === ctx.weekStart) {
          const week = ctx.number(ctx.weekNumber(k)), st = { font, size: Math.min(size * 0.62, unit * 1.3) };
          page.text(ctx.rtl ? x + end : x + cw - end, top + st.size * 0.95, week, Object.assign({ fill: colors.muted, align: ctx.rtl ? 'left' : 'right' }, st));
          end += page.width(week, st) + unit * 0.3;
        }
        if (info && info.moon != null) { L.moon(page, ctx, start + dir * (used + size * 0.3), top + rh / 2, size * 0.3, info.moon); used += size * 0.9; }
        if (words.length) left += Names.row(page, ctx, start + dir * used, top, rh, words, { font, size: size * 0.78 }, cw - used - end - unit * 0.5);
        page.line(x, top + rh, x + cw, top + rh, { stroke: colors.line, sw });
      }
    });
    for (let c = 0; c <= months.length; c++) { const x = ctx.rtl ? grid.x + grid.w - c * cw : grid.x + c * cw; page.line(x, grid.y, x, grid.y + grid.h, { stroke: colors.line, sw }); }
    const end = ctx.rtl ? grid.x + grid.w - months.length * cw : grid.x + months.length * cw;
    page.line(ctx.rtl ? grid.x + grid.w : grid.x, grid.y, end, grid.y, { stroke: colors.line, sw });
    return { page, label: L.title(ctx, months), month: index, left };
  }

  function linearPage(ctx, months, index, most) {
    const { area, unit, colors, font, design } = ctx, n = places(months, most);
    const page = L.newPage(ctx);
    const box = head(page, ctx, months, index), dayH = Math.max(3.5, unit * 2.8), nameW = Math.max(10, area.w * 0.07);
    const COLS = 37;   // 31 days can start on any of 7 weekdays
    const foot = L.footed(ctx, area), list = Names.plan(page, ctx, design.legend ? L.listed(ctx, months) : [], foot.w, area.h * 0.24 - unit * 2, Math.max(L.LEAST, unit * 1.3), L.when);
    const grid = { x: ctx.rtl ? area.x : area.x + nameW, y: box.y + dayH, w: box.w - nameW, h: box.h - dayH - (list ? list.h + unit * 2 : 0) };
    const cw = grid.w / COLS, rh = grid.h / n, sw = Math.max(0.1, unit * 0.08), high = rh * months.length;
    // a moon or a dot goes under its date: where there are any, the dates leave them room
    const shown = months.flatMap(({ y, m }) => Array.from({ length: D.daysIn(y, m) }, (_, i) => ctx.day(D.key(y, m, i + 1))).filter(Boolean));
    const other = (info) => info.list.find((e) => e.kind !== 'public'), marks = shown.some((info) => info.moon != null || other(info));
    const size = Math.min(rh * (marks ? 0.56 : 0.7), cw * 0.74, ((Math.min(cw * 0.52, rh * 0.34)) * Math.min(1.1, ctx.text) * design.numberSize) / 100), r = Math.min(size * 0.32, rh * 0.14, cw * 0.2);
    for (let c = 0; c < COLS; c++) {
      const dow = (ctx.weekStart + c) % 7, x = L.column(ctx, grid, c, COLS);
      if (ctx.weekend.includes(dow)) page.rect(x, grid.y, cw, high, { fill: colors.tint });
      page.text(x + cw / 2, grid.y - dayH * 0.3, ctx.weekdayName(dow, 'narrow'), { font, size: Math.min(cw * 0.55, dayH * 0.6), bold: true, fill: ctx.redDays.includes(dow) ? colors.off : colors.ink, align: 'center' });
    }
    months.forEach(({ y, m }, row) => {
      const top = grid.y + row * rh, lead = (D.weekday(D.key(y, m, 1)) - ctx.weekStart + 7) % 7;
      page.text(ctx.rtl ? area.x + area.w : area.x, top + rh / 2 + unit, ctx.monthName(y, m, 'short'), { font, size: Math.min(nameW * 0.26, rh * 0.45), bold: true, fill: colors.accent, align: ctx.rtl ? 'right' : 'left', max: nameW });
      for (let d = 1; d <= D.daysIn(y, m); d++) {
        const k = D.key(y, m, d), x = L.column(ctx, grid, lead + d - 1, COLS), info = ctx.day(k), off = !!info && info.off, mid = x + cw / 2;
        if (off) page.rect(x + sw, top + sw, cw - 2 * sw, rh - 2 * sw, { fill: colors.off, r: Math.min(cw, rh) * 0.15 });
        page.text(mid, top + Math.min(size * 1.25, marks ? rh * 0.86 - 2 * r : rh), ctx.number(d), { font, size, bold: L.isRed(ctx, k), fill: off ? colors.paper : L.numberColor(ctx, k), align: 'center' });
        const mine = info && other(info), both = info && info.moon != null && mine, y0 = top + Math.min(size * 1.25 + r * 2, rh * 0.94 - r);
        if (info && info.moon != null) L.moon(page, ctx, both ? mid - r * 1.1 : mid, y0, r, info.moon, off ? colors.paper : '');
        if (mine) page.circle(both ? mid + r * 1.1 : mid, y0, r * 0.62, { fill: off ? colors.paper : L.color(ctx, mine) });
      }
    });
    for (let i = 0; i <= months.length; i++) page.line(area.x, grid.y + i * rh, area.x + area.w, grid.y + i * rh, { stroke: colors.line, sw });
    if (list) Names.list(page, ctx, list, foot.x, grid.y + high + unit);
    return { page, label: L.title(ctx, months), month: index, left: list ? list.left : 0 };
  }

  /** Months side by side when no number is asked for: as many as leave each a column wide enough to read its names. */
  const fitting = (ctx) => [12, 6, 4, 3, 2].find((n) => ctx.area.w / n >= 21) || 1;
  const pages = (ctx, most, draw) => { const all = spread(ctx.months, most); return all.map((months, i) => draw(ctx, months, i, all[0].length)); };
  const columns = (ctx) => pages(ctx, ctx.design.perPage || fitting(ctx), columnPage);
  const linear = (ctx) => pages(ctx, 12, linearPage);
  return { columns, linear, spread };
});
