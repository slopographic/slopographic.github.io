// A week to a page, for a diary or a fridge: seven ruled day boxes with their holidays and own dates, and an eighth box
// with the month. Pure; also module.exports. window.CalWeek:  pages(ctx) -> [{ page, label }]
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalLayout', './common.js'), need('SlopArt', '../../../shared/pagedraw/art/art.js'), need('CalNames', './names.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalWeek = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, L, Art, Names) {
  'use strict';

  /** How every box of the diary is headed: one size, small enough for the longest date, and the short weekday where the long
   *  one would need much smaller letters. A date is never cut. */
  function headings(ctx, first, weeks, w) {
    const page = L.newPage(ctx), { unit, font, design } = ctx;
    const st = { font, bold: true, size: Math.min(unit * 4, (unit * 2.5 * design.numberSize) / 100) }, small = { font, size: unit * 1.7 };
    const days = Array.from({ length: weeks * 7 }, (_, i) => D.add(first, i)), widest = (list, style) => list.reduce((m, s) => Math.max(m, page.width(s, style)), 0);
    const beside = ctx.env.second && !design.undated ? widest(days.map(ctx.env.second), small) : 0, second = Math.min(1, (w * 0.3) / (beside || 1));
    const room = w - unit * 2.4 - (beside ? beside * second + unit : 0);
    const need = (form) => room / widest(days.map((k) => dated(ctx, k, form)), st);
    const form = need('long') < 0.75 ? 'short' : 'long';
    return { form, size: st.size * Math.min(1, need(form) * 0.999), second: small.size * second * 0.999 };
  }
  const dated = (ctx, k, form) => ctx.weekdayName(D.weekday(k), form) + (ctx.design.undated ? '' : ' ' + ctx.dayMonth(k));

  function box(page, ctx, r, k, look) {
    const { unit, colors, font, design } = ctx;
    const undated = design.undated, info = undated ? null : ctx.day(k), pad = unit * 1.2, sw = Math.max(0.12, unit * 0.09);
    const left = ctx.rtl ? r.x + r.w - pad : r.x + pad, right = ctx.rtl ? r.x + pad : r.x + r.w - pad;
    const align = ctx.rtl ? 'right' : 'left', other = ctx.rtl ? 'left' : 'right';
    const headH = unit * 5;
    page.rect(r.x, r.y, r.w, r.h, { stroke: colors.line, sw });
    const dow = k ? D.weekday(k) : -1;   // the eighth box of a page without dates is for notes
    if (ctx.weekend.includes(dow) || (info && info.off)) page.rect(r.x, r.y, r.w, headH, { fill: colors.tint });
    if (k) page.text(left, r.y + headH * 0.7, dated(ctx, k, look.form), { font, size: look.size, bold: true, fill: undated ? (ctx.redDays.includes(dow) ? colors.off : colors.ink) : L.numberColor(ctx, k), align });
    const second = ctx.env.second && !undated ? ctx.env.second(k) : '';
    if (second) page.text(right, r.y + headH * 0.7, second, { font, size: look.second, fill: colors.muted, align: other });
    if (info && info.moon != null) L.moon(page, ctx, ctx.rtl ? r.x + pad + unit : r.x + r.w - pad - unit, r.y + headH + unit * 1.6, unit, info.moon);
    const size = Math.max(L.LEAST, unit * 1.9), lineH = size * 1.25, top = r.y + headH + unit * 2.4;
    const names = Names.block(page, ctx, left, top, info ? info.list : [], { font, size }, r.w - pad * 2 - (info && info.moon != null ? unit * 3 : 0), Math.floor((r.y + r.h - unit * 0.6 - top) / lineH) + 1, lineH);
    const gap = Math.max(6, unit * 3.6), y = top + names.lines * lineH;
    for (let ly = Math.max(y + gap * 0.4, r.y + headH + gap); ly < r.y + r.h - unit; ly += gap) page.line(r.x + pad, ly, r.x + r.w - pad, ly, { stroke: colors.line, sw: sw * 0.6, dash: design.theme === 'mono' ? undefined : [0.6, 0.8] });
    return names.left;
  }

  function one(ctx, first, index, weeks) {
    const { area, unit, colors, font, design } = ctx, { undated } = design, numbered = design.weekNums !== 'off' && !undated;
    const page = L.newPage(ctx);
    const last = D.add(first, 6), mid = D.add(first, 3), { y } = D.parts(mid), m = undated ? 6 : D.parts(mid).m;   // without dates: the picture of summer
    const under = Math.max(7.8, 6.7 + 4.6 * L.drop(ctx)), headH = unit * (under + 1.2);   // the dates stand below the loop of a written J
    const x = ctx.rtl ? area.x + area.w - (ctx.corners ? ctx.corners.list : 0) : area.x, align = ctx.rtl ? 'right' : 'left';
    L.dress(page, ctx, m);
    const name = L.heading(page, ctx, x, area.y + unit * 5, undated ? design.title : ctx.monthName(y, m) + ' ' + ctx.number(y), unit * 4.6, { align, max: area.w * 0.75 });
    if (undated) {   // a line to write the week on, in the far half beside a title
      const from = (ctx.rtl ? -1 : 1) * area.w * (design.title ? 0.55 : 0), to = (ctx.rtl ? -1 : 1) * area.w * (design.title || !ctx.corners ? 1 : 0.6);
      if (!(design.title && ctx.corners)) page.line(x + from, area.y + unit * 6, x + to, area.y + unit * 6, { stroke: colors.muted, sw: 0.2 });
    } else page.text(x, area.y + unit * under, ctx.dayMonth(first) + ' – ' + ctx.dayMonth(last) + (design.title ? '  ·  ' + design.title : ''), { font, size: unit * 2, fill: colors.muted, align, max: area.w * 0.75 });
    const number = '#' + ctx.number(ctx.weekNumber(first));
    // in the far corner, or beside the month where a sprig stands in that corner
    const big = { font, size: unit * 5, fill: colors.faint, bold: true };
    if (numbered && ctx.corners) page.text(x + (ctx.rtl ? -1 : 1) * (page.width(name.s, name) + unit * 4), area.y + unit * 5, number, Object.assign(big, { size: unit * 4, align }));
    else if (numbered) page.text(ctx.rtl ? area.x : area.x + area.w, area.y + unit * 6, number, Object.assign(big, { align: ctx.rtl ? 'left' : 'right' }));
    const wide = ctx.paper.w > ctx.paper.h;
    const cols = wide ? 4 : 2, rows = wide ? 2 : 4, gap = unit * 1.2;
    const gridY = area.y + headH, w = (area.w - gap * (cols - 1)) / cols, h = (area.y + area.h - gridY - gap * (rows - 1)) / rows;
    const look = weeks.look || (weeks.look = headings(ctx, weeks.from, weeks.n, w));
    let left = 0;
    for (let i = 0; i < 8; i++) {
      const c = wide ? i % cols : Math.floor(i / rows), r = wide ? Math.floor(i / cols) : i % rows;
      const rect = { x: ctx.rtl ? area.x + area.w - (c + 1) * w - c * gap : area.x + c * (w + gap), y: gridY + r * (h + gap), w, h };
      if (i < 7) left += box(page, ctx, rect, D.add(first, i), look);
      else if (design.art && design.artPlace === 'banner') Art.draw(page, design.art, rect, { month: m, seed: design.year + design.seed * 101 + index });
      else if (undated) box(page, ctx, rect, '', look);
      else L.mini(page, ctx, { x: rect.x + rect.w * 0.08, y: rect.y + rect.h * 0.04, w: rect.w * 0.84, h: Math.min(rect.h * 0.92 - (ctx.rtl && ctx.corners ? ctx.corners.rows : 0), rect.w * 0.95) }, y, m);
    }
    return { page, label: undated ? ctx.weekdayName(D.weekday(first), 'long') + ' – ' + ctx.weekdayName(D.weekday(last), 'long') : numbered ? number + ' · ' + ctx.dayMonth(first) : ctx.dayMonth(first) + ' – ' + ctx.dayMonth(last), month: index, left };
  }

  /** Every week that has a day of the months asked for; without dates, one page to copy. */
  function pages(ctx) {
    const a = ctx.months[0], b = ctx.months[ctx.months.length - 1];
    const from = D.weekStartOf(D.key(a.y, a.m, 1), ctx.weekStart), n = Math.floor(D.diff(from, D.key(b.y, b.m, D.daysIn(b.y, b.m))) / 7) + 1;
    const weeks = { from, n };
    return Array.from({ length: ctx.design.undated ? 1 : n }, (_, i) => one(ctx, D.add(from, i * 7), i, weeks));
  }
  return { pages };
});
