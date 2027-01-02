// One month per page: a wall calendar, with a photo or drawn artwork above or beside the grid, week numbers, small months
// for the ones before and after, room for notes, and the holiday names in the days (or listed below when the days are too small to
// hold words), and a cover before the first when asked for. Pure; also module.exports. window.CalMonth:  pages(ctx) -> [{ page, label, month }]
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('CalLayout', './common.js'), need('SlopArt', '../../../shared/pagedraw/art/art.js'), need('CalNames', './names.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalMonth = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, L, Art, Names) {
  'use strict';

  /** Where the picture goes (a photo, or the artwork when there is none for the month) and what is left for the days. */
  function split(ctx, index) {
    const { design, paper, area, margin } = ctx, b = design.bleed;
    const drawn = !!design.art && design.artPlace === 'banner';
    const where = design.photo !== 'none' ? design.photo : drawn ? (paper.w > paper.h ? 'left' : 'top') : 'none';
    if (where === 'none') return { box: area, photo: null };
    const top = where === 'top', usual = top ? (design.photo === 'none' ? 0.42 : 0.52) : design.photo === 'none' ? 0.36 : 0.42;
    const share = Math.min(0.68, (usual * design.picture) / 100);
    const at = top ? { x: -b, y: -b, w: paper.w + 2 * b, h: paper.h * share + b } : { x: -b, y: -b, w: paper.w * share + b, h: paper.h + 2 * b };
    const ref = design.photo !== 'none' && ctx.env.photo ? ctx.env.photo(index, at.w, at.h) : null;
    if (!ref && !drawn) return { box: area, photo: null, empty: at };
    const box = top
      ? { x: area.x, y: paper.h * share + margin * 0.6, w: area.w, h: paper.h * (1 - share) - margin * 1.6 }
      : { x: paper.w * share + margin, y: area.y, w: paper.w * (1 - share) - margin * 2, h: area.h };
    return ref ? { box, photo: { at, ref } } : { box, photo: null, art: at };
  }

  /** The names in the days: they follow the text size, and the size of the dates half-way. */
  const nameSize = (ctx, w) => Math.max(L.LEAST, Math.min((w / 11) * ctx.text, ctx.unit * 2.4) * Math.min(1.3, Math.max(0.85, Math.sqrt(ctx.design.numberSize / 100))));
  function minis(page, ctx, box, y, m, h, mw, centred) {
    const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 }, next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
    [prev, next].forEach((v, i) => {
      // at the two sides of a centred name; together at the far end of a name set to one side
      const x = centred ? (i === (ctx.rtl ? 1 : 0) ? box.x : box.x + box.w - mw)
        : ctx.rtl ? box.x + i * (mw + ctx.unit * 2) : box.x + box.w - (2 - i) * mw - (1 - i) * ctx.unit * 2;
      L.mini(page, ctx, { x, y: box.y, w: mw, h: h * 0.96 }, v.y, v.m);
    });
  }

  function header(page, ctx, box, y, m) {
    const { unit, colors, font, design } = ctx;
    const h = Math.min(box.h * 0.17, unit * 13);
    const centred = design.header === 'centered';
    const small = design.mini && box.w > 120 && h > 14 && !ctx.corners;
    const mw = Math.min(box.w * 0.15, h * 1.25);
    if (small) minis(page, ctx, box, y, m, h, mw, centred);
    const big = Math.min(h * 0.52, unit * 7.5);
    if (centred) {
      const cx = box.x + box.w / 2, room = box.w - (small ? mw * 2 + unit * 6 : 0);
      L.heading(page, ctx, cx, box.y + h * 0.63, ctx.monthName(y, m), big * 1.18, { align: 'center', max: room });
      const line = Math.max(h * 0.93, h * 0.67 + big * (1.18 * L.drop(ctx) + 0.21));   // under the loop of a written J or y
      const own = design.title.toLocaleUpperCase(ctx.lang), year = (own && '  ·  ') + ctx.number(y), st = { font, size: Math.max(big * 0.3, 1.5) };
      const wide = page.width(own + year, st) + st.size * 0.32 * Array.from(own + year).length;
      st.size *= Math.max(0.6, Math.min(1, (room * 0.99) / wide));   // smaller, then cut; the year stays
      L.caps(page, ctx, cx, box.y + line, page.fit(own, st, room - page.width(year, st)) + year, { size: st.size, track: 0.32, max: room });
      return line + h * 0.11;
    }
    const shy = ctx.corners ? ctx.corners.list : 0, room = box.w - (small ? mw * 2 + unit * 6 : 0) - shy;   // a sprig stands in the upper right corner
    const x = ctx.rtl ? box.x + box.w - shy : box.x, align = ctx.rtl ? 'right' : 'left';
    if (design.title) page.text(x, box.y + h * 0.22, design.title, { font, size: big * 0.42, fill: colors.muted, align, max: room });
    const base = h * (design.title ? 0.84 : 0.66);
    L.heading(page, ctx, x, box.y + base, ctx.monthName(y, m) + ' ' + ctx.number(y), big, { align, max: room });
    return Math.max(h, base + big * L.drop(ctx));
  }

  function cell(page, ctx, r, d, show, foot) {
    const { colors, font, unit } = ctx;
    const info = ctx.day(d.key), pad = Math.min(r.w, r.h) * 0.06;
    if (!d.in && !ctx.design.adjacent) return;
    const usual = (Math.min(r.h * 0.2 * ctx.text, r.w * 0.22 * ctx.text, unit * 5) * ctx.design.numberSize) / 100;
    const numberSize = Math.min(r.h * 0.5, r.w * 0.45, Math.max(L.LEAST, usual));
    const left = ctx.rtl ? r.x + r.w - pad : r.x + pad, right = ctx.rtl ? r.x + pad : r.x + r.w - pad;
    const align = ctx.rtl ? 'right' : 'left', other = ctx.rtl ? 'left' : 'right';
    if (!d.in) { page.text(left, r.y + pad + numberSize * 0.82, ctx.number(d.d), { font, size: Math.max(numberSize * 0.75, Math.min(numberSize, 1.5)), fill: colors.faint, align }); return; }
    page.text(left, r.y + pad + numberSize * 0.82, ctx.number(d.d), { font, size: numberSize, bold: L.isRed(ctx, d.key), fill: L.numberColor(ctx, d.key), align });
    const small = Math.max(1.3, Math.min(numberSize * 0.45, unit * 2));
    const second = ctx.env.second ? ctx.env.second(d.key) : '';
    if (second) {   // beside the number, however large that is
      const st = { font, size: small, fill: colors.muted, align: other, max: r.w - pad * 2.6 - page.width(ctx.number(d.d), { font, size: numberSize, bold: true }) };
      page.text(right, r.y + pad + small * 0.95, second, Object.assign(st, { size: L.fitted(page, second, st, st.max, 1.2) }));
    }
    if (info && info.moon != null) {
      const radius = Math.min(numberSize * 0.24, r.w * 0.05);
      L.moon(page, ctx, ctx.rtl ? r.x + pad + radius : r.x + r.w - pad - radius, r.y + pad + (second ? small * 1.5 : 0) + radius, radius, info.moon);
    }
    const list = show && info ? info.list.filter((e) => !e.run) : [];   // one over several days is a band: drawBands
    if (!list.length) return 0;
    const size = nameSize(ctx, r.w), lineH = size * 1.14;
    const room = Math.floor((r.h - numberSize - pad * 2.4 - foot) / lineH);
    // directly under the number, so a name is never read as belonging to the day below
    const style = { font, size, bold: !!info.off, own: true };
    if (room > 0) return Names.block(page, ctx, left, r.y + pad + numberSize + pad * 0.6 + size, list, style, r.w - pad * 2, room, lineH).left;
    const beside = (ctx.rtl ? -1 : 1) * (page.width(ctx.number(d.d), { font, size: numberSize, bold: true }) + pad);
    page.text(left + beside, r.y + pad + numberSize * 0.82, '+' + ctx.number(list.length), { font, size: L.LEAST, fill: L.color(ctx, list[0]), align });
    return list.length;
  }

  /** Own dates over several days as bands along the foot of a week's cells: [{ mark, c0, c1, lane }], and the lanes each day needs. */
  function bands(ctx, week) {
    const list = [], lanes = week.map(() => 0);
    week.forEach((d, c) => {
      const info = d.in ? ctx.day(d.key) : null;
      for (const mark of info ? info.list : []) {
        if (!mark.run) continue;
        const open = list.find((b) => b.mark.run.id === mark.run.id && b.c1 === c - 1);
        if (open) { open.c1 = c; continue; }
        let lane = 0;
        while (list.some((b) => b.lane === lane && b.c1 >= c)) lane++;
        list.push({ mark, c0: c, c1: c, lane });
      }
    });
    for (const b of list) for (let c = b.c0; c <= b.c1; c++) lanes[c] = Math.max(lanes[c], b.lane + 1);
    return { list, lanes };
  }
  function drawBands(page, ctx, grid, top, cw, rh, week, list, h) {
    for (const b of list) {
      const y = top + rh - h * (b.lane + 1) * 1.12, color = L.color(ctx, b.mark), a = L.column(ctx, grid, b.c0, 7), z = L.column(ctx, grid, b.c1, 7);
      const gap = cw * 0.03, starts = b.mark.run.first === week[b.c0].key ? gap : 0, ends = b.mark.run.last === week[b.c1].key ? gap : 0;
      const x = Math.min(a, z) + (ctx.rtl ? ends : starts), w = Math.abs(z - a) + cw - starts - ends;
      page.rect(x, y, w, h, { fill: L.pale(ctx, color, 0.2), r: h * 0.22 });
      page.text(ctx.rtl ? x + w - gap : x + gap, y + h * 0.74, b.mark.text, { font: ctx.font, size: h * 0.74, bold: true, fill: color, align: ctx.rtl ? 'right' : 'left', max: w - gap * 2 });
    }
  }

  /** "5", "5–25", or "5, 12, 19, 26" for what comes back every week. */
  const dayOf = (ctx, k) => ctx.number(D.parts(k).d);
  const which = (ctx, row) => (row.days ? row.days.map((k) => dayOf(ctx, k)).join(', ') : row.end ? dayOf(ctx, row.k) + '–' + dayOf(ctx, row.end) : dayOf(ctx, row.k));


  function one(ctx, { y, m }, index) {
    const { design, colors, font, unit } = ctx;
    const page = L.newPage(ctx);
    const { box, photo, art } = split(ctx, index);
    L.dress(page, ctx, m);
    if (photo) page.image(photo.at.x, photo.at.y, photo.at.w, photo.at.h, photo.ref);
    if (art) Art.draw(page, design.art, art, { month: m, seed: design.year + design.seed * 101 });
    const headH = header(page, ctx, box, y, m);
    const nums = design.weekNums === 'off' ? 0 : Math.max(5, unit * 3.2);
    const weekdays = Math.max(3.5, unit * 3.4);
    const weeks = D.monthGrid(y, m, ctx.weekStart);
    const gridW = box.w - nums;
    const roomy = gridW / 7 >= 17 && (box.h - headH) / weeks.length >= 14;
    const rows = !roomy && design.legend ? L.listed(ctx, [{ y, m }], true) : [];
    const notesH = design.notes ? box.h * 0.16 : 0;
    // the names may take what the days can spare: six weeks of lines just high enough for their numbers
    const spare = box.h - headH - weekdays - notesH - 6 * Math.max(4, gridW / 7 * 0.55);
    const foot = L.footed(ctx, box), legend = Names.plan(page, ctx, rows, foot.w, Math.max(box.h * 0.2, Math.min(spare, box.h * 0.45)) - unit, Math.max(L.LEAST, unit * 1.9), which);
    const legendH = legend ? legend.h + unit : 0;
    const grid = { x: ctx.rtl ? box.x : box.x + nums, y: box.y + headH + weekdays, w: gridW, h: box.h - headH - weekdays - notesH - legendH };
    const cw = grid.w / 7, rh = grid.h / weeks.length, sw = Math.max(0.12, unit * 0.1);

    // weekday names: all in full, or all short, never a mix
    const centred = design.header === 'centered';
    const nameStyle = { font, size: Math.max(Math.min(L.LEAST, cw * 0.28), Math.min(unit * (centred ? 1.75 : 2.2), cw * 0.14)), bold: true };
    const widest = (kind) => Math.max(...[0, 1, 2, 3, 4, 5, 6].map((d) => { const n = ctx.weekdayName(d, kind); return centred ? page.width(n.toLocaleUpperCase(ctx.lang), nameStyle) + nameStyle.size * 0.18 * n.length : page.width(n, nameStyle); }));
    // in full where they fit, a little smaller if need be; much smaller when asked for in full
    const fit = (kind) => (cw * 0.92) / widest(kind), kind = fit('long') > (design.dayNames === 'long' ? 0.6 : 0.85) ? 'long' : 'short';
    nameStyle.size *= Math.min(1, fit(kind));
    for (let c = 0; c < 7; c++) {
      const dow = (ctx.weekStart + c) % 7, x = L.column(ctx, grid, c, 7);
      if (ctx.weekend.includes(dow)) page.rect(x, grid.y, cw, grid.h, { fill: colors.tint });
      const fill = ctx.redDays.includes(dow) ? colors.off : centred ? colors.muted : colors.ink;
      const name = ctx.weekdayName(dow, kind), base = grid.y - weekdays * 0.32;
      if (centred) L.caps(page, ctx, x + cw / 2, base, name, Object.assign({ fill, max: cw * 0.96 }, nameStyle));
      else page.text(x + cw / 2, base, name, Object.assign({ fill, align: 'center', max: cw * 0.98 }, nameStyle));
    }
    for (let r = 0; r <= weeks.length; r++) page.line(grid.x, grid.y + r * rh, grid.x + grid.w, grid.y + r * rh, { stroke: colors.line, sw });
    if (design.header !== 'centered') for (let c = 0; c <= 7; c++) page.line(grid.x + c * cw, grid.y, grid.x + c * cw, grid.y + grid.h, { stroke: colors.line, sw });
    let left = legend ? legend.left : 0;
    weeks.forEach((week, r) => {
      if (nums) page.text(ctx.rtl ? grid.x + grid.w + nums / 2 : box.x + nums / 2, grid.y + r * rh + unit * 2.8, ctx.number(ctx.weekNumber(week[0].key)), { font, size: unit * 1.9, fill: colors.muted, align: 'center' });
      const { list, lanes } = roomy ? bands(ctx, week) : { list: [], lanes: [] }, bandH = Math.min(nameSize(ctx, cw) * 1.4, (rh * 0.55) / Math.max(1, ...lanes) / 1.12);
      drawBands(page, ctx, grid, grid.y + r * rh, cw, rh, week, list, bandH);
      week.forEach((d, c) => { left += cell(page, ctx, { x: L.column(ctx, grid, c, 7), y: grid.y + r * rh, w: cw, h: rh }, d, roomy, (lanes[c] || 0) * bandH * 1.12) || 0; });
    });
    if (legend) Names.list(page, ctx, legend, foot.x, grid.y + grid.h + unit);
    if (notesH) {
      const top = box.y + box.h - notesH, gap = Math.max(5, unit * 3.4);
      for (let ly = top + gap; ly <= box.y + box.h + 0.01; ly += gap) page.line(box.x, ly, box.x + box.w, ly, { stroke: colors.line, sw });
    }
    return { page, label: ctx.monthName(y, m) + ' ' + ctx.number(y), month: index, left };
  }

  /** The cover: the first photo or the artwork over the whole page, and the title and year on a panel in the middle. */
  function cover(ctx) {
    const { design, paper, area, colors, font } = ctx, b = design.bleed, page = L.newPage(ctx), m = ctx.months[0].m;
    const at = { x: -b, y: -b, w: paper.w + 2 * b, h: paper.h + 2 * b }, ref = design.photo !== 'none' && ctx.env.photo ? ctx.env.photo(0, at.w, at.h) : null;
    L.dress(page, ctx, m);
    if (ref) page.image(at.x, at.y, at.w, at.h, ref);
    else if (design.art && design.artPlace === 'banner') Art.draw(page, design.art, at, { month: m === 1 ? 6 : m, seed: design.year + design.seed * 101 });
    const short = Math.min(paper.w, paper.h), w = Math.min(area.w, short * 0.74), cx = paper.w / 2, cy = paper.h / 2, own = { font, size: short * 0.062, bold: true };
    const years = L.years(ctx), lines = design.title ? page.wrap(design.title, own, w * 0.86, 3) : [], lineH = own.size * 1.3;
    const size = Math.min(short * 0.2, (short * 0.2 * w * 0.8) / L.headingWidth(page, ctx, years, short * 0.2)), h = size * 1.5 + lines.length * lineH + (lines.length ? short * 0.05 : 0);
    if (ref || (design.art && !ctx.corners)) page.rect(cx - w / 2, cy - h / 2, w, h, { fill: colors.paper, alpha: 0.92, r: short * 0.02 });
    lines.forEach((s, i) => page.text(cx, cy - h / 2 + short * 0.05 + own.size * 0.8 + i * lineH, s, Object.assign({ fill: colors.ink, align: 'center' }, own)));
    L.heading(page, ctx, cx, cy + h / 2 - size * 0.45, years, size, { align: 'center' });
    return { page, label: L.title(ctx), month: null, left: 0 };
  }

  const pages = (ctx) => [...(ctx.design.cover ? [cover(ctx)] : []), ...ctx.months.map((v, i) => one(ctx, v, i))];
  return { pages };
});
