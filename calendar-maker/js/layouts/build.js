// A design and its days into pages: picks the layout, says which dates it needs, and greys the result when asked.
// Pure; also module.exports. window.CalBuild:
//   range(design) -> { from, to }           the dates a design can show (the weeks around its months included)
//   pages(design, env) -> [{ page, label, month }]       env: see common.js
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../../../shared/calendar/grid.js'), need('SlopPage', '../../../shared/pagedraw/page.js'), need('CalDesign', '../core/design.js'),
    need('CalLayout', './common.js'), need('CalMonth', './month.js'), need('CalYear', './year.js'), need('CalPlanner', './planner.js'), need('CalWeek', './week.js'),
    need('CalList', './list.js'), need('CalBirthday', './birthday.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalBuild = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, Page, Design, L, Month, Year, Planner, Week, List, Birthday) {
  'use strict';

  function range(design) {
    const months = Design.months(design), a = months[0], b = months[months.length - 1];
    return { from: D.add(D.key(a.y, a.m, 1), -45), to: D.add(D.key(b.y, b.m, D.daysIn(b.y, b.m)), 45) };
  }

  const LAYOUTS = { month: (c) => Month.pages(c), list: (c) => List.pages(c), birthday: (c) => Birthday.pages(c), year: (c) => Year.pages(c), planner: (c) => Planner.columns(c), linear: (c) => Planner.linear(c), week: (c) => Week.pages(c) };

  function pages(design, env) {
    const ctx = L.context(design, env);
    const out = (LAYOUTS[design.layout] || LAYOUTS.month)(ctx);
    return design.grey ? out.map((p) => Object.assign({}, p, { page: Page.toGrey(p.page) })) : out;
  }

  return { range, pages };
});
