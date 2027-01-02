// The perpetual birthday calendar: months with a line for every date, no year and no weekdays, so it is used year after
// year. The person's own dates are printed on their lines (with the year they started, for ages); the rest is written in
// by hand. One, two or three months to a page. Pure; also module.exports. window.CalBirthday:  pages(ctx) -> [{ page, label }]
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalLayout', './common.js'), need('SlopArt', '../../../shared/pagedraw/art/art.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalBirthday = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, L, Art) {
  'use strict';
  /** The longest a month gets: February has its 29th. */
  const LENGTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  /** Own dates of a month by day, whatever their year. */
  function entries(events, month) {
    const out = new Map();
    for (const e of events) {
      const { y, m, d } = D.parts(e.date);
      if (m !== month || e.repeat) continue;   // the bins every week are no date of the year
      if (!out.has(d)) out.set(d, []);
      out.get(d).push({ text: e.text, year: y, color: e.color });
    }
    return out;
  }

  function month(page, ctx, box, m) {
    const { colors, font, unit, design } = ctx;
    const mine = entries(design.events, m);
    const headH = Math.max(6, unit * 6), rh = (box.h - headH) / 31, sw = Math.max(0.12, unit * 0.09);
    const start = ctx.rtl ? 'right' : 'left', dir = ctx.rtl ? -1 : 1, x0 = ctx.rtl ? box.x + box.w : box.x;
    const shy = ctx.rtl && ctx.corners ? Math.min(box.w * 0.4, ctx.corners.list - ctx.corners.far) : 0;   // off the sprig in the upper right corner
    L.heading(page, ctx, x0 - shy, box.y + headH * 0.72, ctx.monthName(2024, m), headH * 0.62, { align: start, max: box.w - shy });
    const size = Math.min(rh * 0.95, ((Math.min(rh * 0.6, unit * 2.6, box.w * 0.045)) * design.numberSize) / 100);
    for (let d = 1; d <= LENGTH[m - 1]; d++) {
      const base = box.y + headH + d * rh;
      page.text(x0 + dir * size * 1.5, base - rh * 0.24, ctx.number(d), { font, size, bold: true, fill: colors.muted, align: ctx.rtl ? 'left' : 'right' });
      const list = mine.get(d);
      if (list) {
        const words = list.map((e) => (e.year > 1900 && e.year < design.year ? `${e.text} (${ctx.number(e.year)})` : e.text)).join(', ');
        page.text(x0 + dir * size * 2.1, base - rh * 0.24, words, { font, size, fill: list[0].color || colors.own, align: start, max: box.w - size * 2.6 });
      }
      page.line(box.x, base, box.x + box.w, base, { stroke: colors.line, sw });
    }
  }

  function one(ctx, months, index) {
    const { design, paper, area, unit, margin } = ctx, b = design.bleed;
    const page = L.newPage(ctx);
    L.dress(page, ctx, months[0]);
    let box = ctx.corners ? { x: area.x, y: area.y, w: area.w, h: area.h - ctx.corners.rows } : area;   // clear of the corner sprig
    if (ctx.rtl) box = L.cleared(ctx, box);
    const drawn = !!design.art && design.artPlace === 'banner';
    const share = (0.2 * design.picture) / 100;
    const at = { x: -b, y: paper.h * (1 - share), w: paper.w + 2 * b, h: paper.h * share + b };
    const ref = design.photo !== 'none' && ctx.env.photo ? ctx.env.photo(index, at.w, at.h) : null;
    if (ref || drawn) {
      if (ref) page.image(at.x, at.y, at.w, at.h, ref);
      else Art.draw(page, design.art, at, { month: months[0], seed: design.year + design.seed * 101 });
      box = { x: area.x, y: area.y, w: area.w, h: paper.h * (1 - share) - area.y - margin * 0.4 };
    }
    const gap = unit * 4, w = (box.w - gap * (months.length - 1)) / months.length;
    months.forEach((m, i) => month(page, ctx, { x: L.column(ctx, box, i, months.length) + (ctx.rtl ? -(months.length - 1 - i) : i) * gap / months.length, y: box.y, w, h: box.h }, m));
    return { page, label: months.map((m) => ctx.monthName(2024, m)).join(' · '), month: index };
  }

  /** The twelve months from the chosen first one, design.perPage (1 to 3) to a page. */
  function pages(ctx) {
    const per = Math.min(3, ctx.design.perPage || 1);
    const months = Array.from({ length: 12 }, (_, i) => ((ctx.design.start - 1 + i) % 12) + 1);
    const out = [];
    for (let i = 0; i < 12; i += per) out.push(one(ctx, months.slice(i, i + per), out.length));
    return out;
  }
  return { pages, entries };
});
