// A whole year on one page: small months in as many columns as suit the paper (a poster, a wallet card, a bookmark), with
// the holidays listed underneath when there is room. Pure; also module.exports. window.CalYear:  pages(ctx) -> [{ page, label }]
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalLayout', './common.js'), need('CalNames', './names.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalYear = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, L, Names) {
  'use strict';

  /** The number of columns that makes the small months largest. */
  function columns(count, w, h) {
    let best = 1, score = 0;
    for (let c = 1; c <= count; c++) {
      const s = Math.min(w / c / 7.6, h / Math.ceil(count / c) / 8.4);
      if (s > score + 1e-9) { score = s; best = c; }
    }
    return best;
  }

  function one(ctx, months, index) {
    const { area, unit, design } = ctx;
    const page = L.newPage(ctx);
    L.dress(page, ctx, months[0].m);
    const strip = L.strip(page, ctx, ctx.paper.w > ctx.paper.h ? 0.24 : 0.27, months, index);
    const box = strip ? { x: area.x, y: strip + ctx.margin * 0.4, w: area.w, h: ctx.paper.h - strip - ctx.margin * 1.4 } : area;
    const headH = Math.min(box.h * 0.1, unit * 11);
    L.headline(page, ctx, box.x + box.w / 2, box.y + headH * 0.72, months, headH * 0.7, box.w);
    const rows = design.legend && Math.min(ctx.paper.w, ctx.paper.h) >= 140 && ctx.paper.w / ctx.paper.h > 0.45 ? L.listed(ctx, months) : [];
    const foot = L.footed(ctx, box), legend = Names.plan(page, ctx, rows, foot.w, box.h * 0.3 - unit * 2, Math.max(L.LEAST, unit * 1.35), L.when);
    const gridY = box.y + headH + unit, gridH = box.y + box.h - gridY - (legend ? legend.h + unit * 2 : ctx.corners ? ctx.corners.rows : 0);
    const cols = columns(months.length, box.w, gridH), lines = Math.ceil(months.length / cols);
    const gapX = box.w * 0.035, gapY = gridH * 0.02;
    const w = (box.w - gapX * (cols - 1)) / cols, h = (gridH - gapY * (lines - 1)) / lines;
    months.forEach(({ y, m }, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      const x = ctx.rtl ? box.x + box.w - (c + 1) * w - c * gapX : box.x + c * (w + gapX);
      L.mini(page, ctx, { x, y: gridY + r * (h + gapY), w, h }, y, m, { year: months[0].y !== months[months.length - 1].y });
    });
    if (legend) Names.list(page, ctx, legend, foot.x, gridY + gridH + unit);
    return { page, label: L.title(ctx, months), month: index, left: legend ? legend.left : 0 };
  }

  /** At most twelve months to a page. */
  function pages(ctx) {
    const out = [];
    for (let i = 0; i < ctx.months.length; i += 12) out.push(one(ctx, ctx.months.slice(i, i + 12), out.length));
    return out;
  }
  return { pages, columns };
});
