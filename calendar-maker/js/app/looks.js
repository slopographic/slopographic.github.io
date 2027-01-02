/* Slop Calendar Maker: the gallery of ready-made looks. Each thumbnail is the person's own design with that look, its
 * first June (or first) page drawn by the same engine as the calendar, made one at a time when the browser is idle.
 *   CalApp.looks = { build() -> element, refresh() } */
(function (g) {
  'use strict';
  const app = g.CalApp, P = g.CalPresets, B = g.CalBuild;
  let grid = null, serial = 0, signature = '', ownDrawn = null;
  const idle = () => new Promise((res) => (g.requestIdleCallback ? g.requestIdleCallback(() => res(), { timeout: 300 }) : setTimeout(res, 30))); // compat-ok: feature-detected, Safari takes the timeout

  function build() {
    const { el, t, bound } = app.fields;
    grid = el('div', { class: 'cm-looks', role: 'group', 'aria-label': t('calendar-maker.sec.style') }, P.LIST.map((look) => el('button', {
      type: 'button', class: 'cm-look', 'data-look': look.id, onclick: () => app.set(Object.assign({}, look.patch, { photo: 'none' })) },   // a drawn look puts the pictures away
      el('span', { class: 'cm-look-art' }), el('span', { class: 'cm-look-name' }, t('calendar-maker.style.' + look.id)))));
    grid.prepend(el('button', { type: 'button', class: 'cm-look cm-own', 'data-look': 'own', onclick: own },
      el('span', { class: 'cm-look-art' }), el('span', { class: 'cm-look-name' }, t('calendar-maker.style.own'))));
    ownDrawn = null;
    signature = '';
    const surprise = el('button', { type: 'button', class: 'sui-btn cm-random', onclick: random }, t('calendar-maker.style.random'));
    bound(() => {
      const mine = app.design.photo !== 'none', now = mine ? 'own' : P.match(app.design);
      for (const b of grid.children) b.setAttribute('aria-pressed', String(b.dataset.look === now));
      refresh();
      drawOwn();
    });
    return el('div', { class: 'cm-looks-wrap' }, surprise, grid);
  }

  /** Another look than the one on now, with its drawing shuffled: one step of Undo. */
  function random() {
    const now = P.match(app.design), others = P.LIST.filter((l) => l.id !== now);
    app.set(Object.assign({}, others[Math.floor(Math.random() * others.length)].patch, { seed: 1 + Math.floor(Math.random() * 9999), photo: 'none' }));
  }

  /** The first card: the person's own pictures. Switches them on; with none yet, or already on, it asks for pictures. */
  function own() {
    if (app.photos.some(Boolean) && app.design.photo === 'none') { app.set({ photo: 'top' }); return; }
    g.SlopIntake.pick({ to: 'calendar-maker', accept: 'image/*', multiple: true });
  }

  /** Its thumbnail: a June page with the first picture, or a plus to add one. */
  async function drawOwn() {
    const holder = grid.querySelector('.cm-own .cm-look-art');
    const at = app.photos.findIndex(Boolean), d = app.design;
    const next = JSON.stringify([at < 0 ? '' : app.photos[at].url, d.paper, d.orient, d.year, app.lang(), d.weekStart, d.theme, d.font, d.titleFont]);
    if (!holder || next === ownDrawn) return;
    ownDrawn = next;
    if (at < 0) { holder.textContent = '+'; return; }
    const design = g.CalDesign.normalize(Object.assign({}, d, { layout: 'month', start: 6, count: 1, sets: [], extras: [], events: [], photo: 'top', text: 'm' }));
    await g.SlopPageFonts.ready([design.font, design.titleFont || design.font]);
    const ref = app.photoRef(60);
    const [page] = B.pages(design, { lang: app.lang(), days: new Map(), measure: g.SlopPageFonts.measure, photo: (i, w, h) => ref(at, w, h) });
    if (next !== ownDrawn) return;
    holder.style.aspectRatio = `${page.page.w} / ${page.page.h}`;
    holder.replaceChildren(g.SlopPageScreen.svg(page.page));
  }

  /** The thumbnails follow the paper, language and week, not the artwork settings they each bring themselves. */
  async function refresh() {
    const d = app.design, lang = app.lang();
    const next = JSON.stringify([d.paper, d.orient, d.year, lang, d.weekStart, d.countries]);
    if (next === signature || !grid) return;
    signature = next;
    const my = ++serial;
    await g.SlopPageFonts.ready(['humanist', 'serif', 'modern', 'display', 'script', 'hand', 'elegant', 'editorial']);
    for (const look of P.LIST) {
      await idle();
      if (my !== serial) return;
      const design = g.CalDesign.normalize(Object.assign({}, d, look.patch, { layout: 'month', start: 6, count: 1, sets: [], extras: [], events: [], photo: 'none', text: 'm' }));
      const [page] = B.pages(design, { lang, days: new Map(), measure: g.SlopPageFonts.measure });
      const holder = grid.querySelector(`[data-look="${look.id}"] .cm-look-art`);
      if (holder) { holder.style.aspectRatio = `${page.page.w} / ${page.page.h}`; holder.replaceChildren(g.SlopPageScreen.svg(page.page)); }
    }
  }

  app.looks = { build, refresh };
})(window);
