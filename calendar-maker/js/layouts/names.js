// The names of holidays and own dates, fitted to their room: on one line, on the lines of a day, or as a list in columns
// below a calendar. They shrink as far as they can still be read; what does not fit even then is counted on the page ("+2",
// "+ 9 more"), so that no name goes missing unseen. Pure; also module.exports. window.CalNames:
//   line(page, ctx, x, y, marks, style, max, align?) -> left      names one after another; align: 'start' (usual) | 'center'
//   block(page, ctx, x, y, marks, style, max, room, lineH, middle?) -> { left, lines }      up to `room` lines, each name on
//       its own; y: the first baseline, or the middle of them all. style.own: the person's own dates are bold
//   row(page, ctx, x, top, h, marks, style, max) -> left      in a line of height h: on one line, or on two where they fit better
//   plan(page, ctx, rows, w, h, size, when) -> plan | null      a list of L.listed() rows in a box of at most h; plan.h: what it takes
//   list(page, ctx, plan, x, y)      draws it      more(ctx, n) -> "+ 9 more" in the calendar's language
// left: how many names were only counted
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('CalLayout', './common.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalNames = api;
})(typeof window !== 'undefined' ? window : globalThis, function (L) {
  'use strict';
  const MORE = { en: '+ # more', sv: '+ # till', nb: '+ # til', no: '+ # til', da: '+ # til', fi: '+ # muuta', is: '+ # til viðbótar', de: '+ # weitere', nl: '+ nog #', fr: '+ # autres',
    es: '+ # más', pt: '+ mais #', it: '+ altri #', pl: '+ jeszcze #', cs: '+ další: #', sk: '+ ďalšie: #', hu: '+ további #', ro: '+ încă #', bg: '+ още #', hr: '+ još #', sl: '+ še #', sr: '+ још #',
    el: '+ # ακόμη', tr: '+ # tane daha', ru: '+ ещё #', uk: '+ ще #', et: '+ veel #', lv: '+ vēl #', lt: '+ dar #', vi: '+ # nữa', id: '+ # lagi', ms: '+ # lagi',
    sw: '+ # zaidi', th: '+ อีก #', hi: '+ # और', bn: '+ আরও #', ja: '+ 他 # 件', ko: '+ #개 더', zh: '+ 还有 # 个', 'zh-TW': '+ 還有 # 個' };
  // a single one is just "+ 1": many of these words are plural
  const more = (ctx, n) => ((n > 1 && (MORE[ctx.lang] || MORE[ctx.lang.split('-')[0]])) || '+ #').replace('#', ctx.number(n));
  const plus = (ctx, n) => '+' + ctx.number(n);
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  // never bold and italic at once: the usual font (Carlito) loses letters in that face in the PDF
  const look = (ctx, style, mark) => Object.assign({}, style, { fill: L.color(ctx, mark), italic: !!mark.approx, bold: !mark.approx && (!!style.bold || (!!style.own && mark.kind === 'own')) });

  function line(page, ctx, x, y, marks, style, max, align) {
    const wide = marks.map((m) => page.width(m.text, look(ctx, style, m))), sep = page.width(', ', style), gap = style.size * 0.35, n = marks.length;
    const tail = (k) => (k < n ? gap + page.width(plus(ctx, n - k), style) : 0);
    const total = (k) => sum(wide.slice(0, k)) + sep * (k - 1);
    let scale = Math.max(Math.min(1, L.LEAST / style.size), Math.min(1, (max * 0.999) / total(n))), k = n;
    while (k > 1 && (total(k) + tail(k)) * scale > max) k--;
    if (k === 1) scale = Math.max(scale * 0.85, Math.min(scale, (max * 0.999) / (total(1) + tail(1))));   // a little smaller still rather than cut
    const size = style.size * scale, room = max - tail(k) * scale, used = Math.min(room, total(k) * scale) + tail(k) * scale;
    // not even a few letters of the first: all of them are counted
    if (k === 1 && Array.from(page.fit(marks[0].text, Object.assign(look(ctx, style, marks[0]), { size }), room)).length < Math.min(4, Array.from(marks[0].text).length)) {
      page.text(x, y, plus(ctx, n), Object.assign({}, style, { size, fill: L.color(ctx, marks[0]), align: align === 'center' ? 'center' : ctx.rtl ? 'right' : 'left' }));
      return n;
    }
    const dir = ctx.rtl ? -1 : 1, side = ctx.rtl ? 'right' : 'left';
    let at = align === 'center' ? x - (dir * used) / 2 : x;
    // neighbours that look the same are one text; a name of another colour, or in italics, is a text of its own
    for (let i = 0; i < k;) {
      let j = i + 1;
      while (j < k && L.color(ctx, marks[j]) === L.color(ctx, marks[i]) && !marks[j].approx === !marks[i].approx) j++;
      const st = Object.assign(look(ctx, style, marks[i]), { size, align: side }), whole = marks.slice(i, j).map((m) => m.text).join(', ');
      const text = k === 1 ? page.fit(whole, st, room) : whole, w = text === whole ? (sum(wide.slice(i, j)) + sep * (j - i - 1)) * scale : page.width(text, st);
      page.text(at, y, text + (j < k && !ctx.rtl ? ',' : ''), st);
      if (j < k && ctx.rtl) page.text(at - w, y, ',', st);
      at += dir * (w + sep * scale);
      i = j;
    }
    if (k < n) page.text(ctx.rtl ? at + sep * scale - gap * scale : at - sep * scale + gap * scale, y, plus(ctx, n - k), Object.assign({}, style, { size, align: side, fill: ctx.colors.muted }));
    return n - k;
  }

  function block(page, ctx, x, y, marks, style, max, room, lineH, middle) {
    if (room < 1 || !marks.length) return { left: marks.length, lines: 0 };
    const shown = Math.min(marks.length, room), left = marks.length - shown, side = ctx.rtl ? 'right' : 'left', out = [];
    marks.slice(0, shown).forEach((mark, i) => {
      const st = Object.assign(look(ctx, style, mark), { align: side }), free = Math.min(3, room - out.length - (shown - i - 1));
      // a long word shrinks before it is cut
      for (const word of mark.text.split(/\s+/)) st.size = Math.min(st.size, L.fitted(page, word, st, max, L.LEAST));
      let lines = page.wrap(mark.text, st, max, free);
      if (!lines.length) lines = ['…'];
      while (lines[lines.length - 1].endsWith('…') && !mark.text.endsWith('…') && st.size > L.LEAST) { st.size = Math.max(L.LEAST, st.size * 0.94); lines = page.wrap(mark.text, st, max, free); }
      const count = left && i === shown - 1 ? plus(ctx, left) : '';
      const small = Object.assign({}, style, { size: st.size, align: side, fill: ctx.colors.muted }), last = lines.length - 1;
      if (count) lines[last] = page.fit(lines[last], st, max - page.width(' ' + count, small));
      lines.forEach((text, r) => out.push({ text, st, count: r === last && count, small }));
    });
    const top = middle ? y - (out.length * lineH) / 2 + lineH * 0.78 : y;
    out.forEach((l, i) => {
      page.text(x, top + i * lineH, l.text, l.st);
      if (l.count) page.text(x + (ctx.rtl ? -1 : 1) * page.width(l.text + ' ', l.st), top + i * lineH, l.count, l.small);
    });
    return { left, lines: out.length };
  }

  function row(page, ctx, x, top, h, marks, style, max) {
    const whole = sum(marks.map((m) => page.width(m.text, look(ctx, style, m)))) + page.width(', ', style) * (marks.length - 1);
    const two = Math.min(style.size, h / 2.25);
    if (whole * 0.9 <= max || two < L.LEAST * 0.95 || two < (style.size * max) / whole) return line(page, ctx, x, top + h * 0.5 + style.size * 0.36, marks, style, max);
    return block(page, ctx, x, top + h / 2, marks, Object.assign({}, style, { size: two }), max, 2, two * 1.08, true).left;
  }

  const ORDER = { public: 0, own: 1, faith: 2 };   // what goes first when there is no room: public holidays are kept longest
  const rank = (mark) => (mark.kind in ORDER ? ORDER[mark.kind] : 3);

  function plan(page, ctx, rows, w, h, size, when) {
    if (!rows.length) return null;
    // widths are measured once, for a size of 1, and grow with the letters
    const width = (text, mark) => page.width(text, { font: ctx.font, size: 1, italic: !!(mark && mark.approx) });
    const entry = (row) => { const label = when(ctx, row) + '  '; return { row, label, marks: [row.mark], w: width(label + row.mark.text, row.mark) }; };
    let list = rows.map(entry);
    const LINE = 1.32, GAP = 1.6;
    /** In as many columns as the names allow. share: how many of them must fit their column without being made smaller. */
    const columns = (s, share) => {
      const sorted = list.map((e) => e.w).sort((a, b) => a - b), q = sorted[Math.ceil(sorted.length * share) - 1] * s;
      return Math.max(1, Math.min(list.length, Math.floor((w + GAP * s) / (q + GAP * s))));
    };
    const fits = (s, cols) => Math.ceil(list.length / cols) <= Math.floor((h + 0.001) / (s * LINE));
    const least = Math.min(size, L.LEAST);
    const made = (s, cols, left = 0) => { const per = Math.ceil((list.length + (left ? 1 : 0)) / cols); return { size: s, cols, per, list, left, w, h: per * s * LINE, lineH: s * LINE, gap: GAP * s }; };
    for (let s = size; ; s = Math.max(least, s * 0.95)) {
      for (const share of s > least ? [1, 0.95] : [1, 0.95, 0.85]) if (fits(s, columns(s, share))) return made(s, columns(s, share));
      if (s <= least) break;
    }
    // names of one day share a line where that fits
    const cols = columns(least, 0.85), room = (w + GAP * least) / cols - GAP * least, joined = [];
    for (const e of list) {
      const last = joined[joined.length - 1], wide = last && last.w + e.w - width(e.label) + width(', ');
      if (last && !e.row.end && !e.row.days && !last.row.end && !last.row.days && last.row.k === e.row.k && wide * least <= room) { last.marks.push(...e.marks); last.w = wide; } else joined.push(Object.assign({}, e, { marks: [...e.marks] }));
    }
    list = joined;
    if (fits(least, cols)) return made(least, cols);
    const keep = Math.max(0, Math.floor((h + 0.001) / (least * LINE)) * cols - 1);
    const kept = new Set(list.map((e, i) => ({ e, i })).sort((a, b) => rank(a.e.marks[0]) - rank(b.e.marks[0]) || a.i - b.i).slice(0, keep).map((x) => x.e));
    const left = sum(list.filter((e) => !kept.has(e)).map((e) => e.marks.length));
    list = list.filter((e) => kept.has(e));
    return made(least, cols, left);
  }

  function list(page, ctx, plan, x, y) {
    const { size, cols, per, lineH, gap, w } = plan, st = { font: ctx.font, size }, cw = (w + gap) / cols, dir = ctx.rtl ? -1 : 1;
    const at = (i) => { const c = Math.floor(i / per); return [ctx.rtl ? x + w - c * cw : x + c * cw, y + (i % per) * lineH + size]; };
    plan.list.forEach((e, i) => {
      const [tx, ty] = at(i), room = cw - gap;
      if (e.marks.length === 1) {
        const one = Object.assign(look(ctx, st, e.marks[0]), { align: ctx.rtl ? 'right' : 'left' });
        page.text(tx, ty, e.label + e.marks[0].text, Object.assign(one, { size: L.fitted(page, e.label + e.marks[0].text, one, room, L.LEAST), max: room }));
      } else {
        const label = page.width(e.label, st);
        page.text(tx, ty, e.label, Object.assign(look(ctx, st, e.marks[0]), { italic: false, align: ctx.rtl ? 'right' : 'left' }));
        line(page, ctx, tx + dir * label, ty, e.marks, st, room - label);
      }
    });
    if (plan.left) { const [tx, ty] = at(plan.list.length); page.text(tx, ty, more(ctx, plan.left), Object.assign({}, st, { bold: true, fill: ctx.colors.muted, align: ctx.rtl ? 'right' : 'left' })); }
  }

  return { line, block, row, plan, list, more };
});
