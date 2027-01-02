/* Slop Calendar Maker: the pages on screen. Every page is a card with its number; only the ones near the view are drawn,
 * so a diary of a hundred weeks stays quick. The watermark is painted over each page by the same engine that puts it on
 * the files. Classic script. CalApp.preview = { mount(), render() -> Promise, zoom(step), pages(), watermark(holder, page, i) }; a card opens the page large (viewer.js) */
(function (g) {
  'use strict';
  const app = g.CalApp;
  const t = (k, v) => g.SlopI18n.t(k, v);
  const $ = (id) => document.getElementById(id);
  const WIDTHS = [160, 240, 340, 460, 620, 840];
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  let step = 3, pages = [], seen = null, serial = 0;

  function overlay(holder, page, index) {
    const WM = g.SlopWatermark;
    if (!app.watermark.on || !app.watermark.spec || !WM) return;
    const c = el('canvas', 'cm-wm');
    const w = 900, h = Math.round((w * page.h) / page.w);
    c.width = w; c.height = h;
    const draw = () => { const x = c.getContext('2d'); x.clearRect(0, 0, w, h); WM.draw(x, w, h, app.watermark.spec, { page: index, pages: pages.length }); };
    WM.ready(app.watermark.spec).then(draw, draw);
    holder.append(c);
  }

  function fill(card) {
    if (card.dataset.drawn) return;
    card.dataset.drawn = '1';
    const index = Number(card.dataset.index), page = pages[index] && pages[index].page;
    if (!page) return;
    const holder = card.querySelector('.cm-paper');
    const drawing = g.SlopPageScreen.svg(page);
    drawing.setAttribute('aria-hidden', 'true');   // hundreds of loose numbers and letters; the card's name says what it is
    holder.replaceChildren(drawing);
    overlay(holder, page, index);
  }

  const monthOf = (i) => { const m = g.CalDesign.months(app.design)[i]; return new Intl.DateTimeFormat(g.SlopI18n.get(), { month: 'long', timeZone: 'UTC' }).format(Date.UTC(m.y, m.m - 1, 15)); };
  function notes() {
    const s = app.status(), out = [];
    if (s.missing.length) out.push(t('calendar-maker.view.no_data', { names: s.missing.map(app.countryName).join(', ') }));
    for (const x of s.outside) out.push(x.years ? t('calendar-maker.view.year_range', { name: app.countryName(x.cc), from: String(x.years[0]), to: String(x.years[1]) }) : t('calendar-maker.view.no_data', { names: app.countryName(x.cc) }));
    if (app.design.sets.includes('islamic')) out.push(t('calendar-maker.view.approx'));
    const left = pages.reduce((n, p) => n + (p.left || 0), 0);
    if (left) out.push(t('calendar-maker.view.names_left', { n: left }));
    const small = app.smallPhotos();
    if (small.length) { const s = t('calendar-maker.pic.small', { name: small.map((x) => monthOf(x.index)).join(', ') }); out.push(s[0].toLocaleUpperCase(g.SlopI18n.get()) + s.slice(1)); }
    $('cm-note').textContent = out.join(' ');
  }

  async function render() {
    const my = ++serial, host = $('cm-pages');
    host.setAttribute('aria-busy', 'true');
    const loading = setTimeout(() => { if (my === serial) $('cm-note').textContent = t('calendar-maker.view.loading'); }, 300);
    let built;
    try { built = await app.pages({ dpi: 110 }); } catch (e) {
      if (my === serial) $('cm-note').textContent = t('calendar-maker.done.failed', { why: e.message });
      return;
    } finally { clearTimeout(loading); }
    if (my !== serial) return;   // a newer change is on its way
    pages = built;
    if (seen) seen.disconnect();
    seen = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { fill(e.target); seen.unobserve(e.target); } }, { root: $('cm-scroll'), rootMargin: '600px 0px' });
    const top = $('cm-scroll').scrollTop;
    const cards = pages.map((p, i) => {
      const card = el('figure', 'cm-card');
      card.dataset.index = i;
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.title = t('calendar-maker.view.open');
      card.addEventListener('click', () => app.viewer.open(i));
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); app.viewer.open(i); } });
      card.setAttribute('aria-label', t('calendar-maker.view.page_n', { n: i + 1, name: p.label }));
      const paper = el('div', 'cm-paper');
      paper.style.aspectRatio = `${p.page.w} / ${p.page.h}`;
      card.append(paper, el('figcaption', 'cm-cap', p.label));
      return card;
    });
    host.replaceChildren(...cards);
    cards.slice(0, 4).forEach(fill);
    cards.forEach((c) => seen.observe(c));
    $('cm-scroll').scrollTop = top;
    $('cm-count').textContent = t('calendar-maker.view.pages', { n: pages.length });
    host.setAttribute('aria-busy', 'false');
    notes();
    size();
  }

  function size() {
    const tall = pages[0] && pages[0].page.h / pages[0].page.w > 1.8;   // a bookmark: narrower columns
    $('cm-pages').style.setProperty('--cm-page', Math.round(WIDTHS[step] * (tall ? 0.5 : 1)) + 'px');
    $('cm-zoom-out').disabled = step === 0;
    const wide = $('cm-pages').clientWidth;   // past the full width a larger step shows nothing larger
    $('cm-zoom-in').disabled = step === WIDTHS.length - 1 || (wide > 0 && WIDTHS[step] >= wide);
  }
  function zoom(by) {
    step = Math.min(WIDTHS.length - 1, Math.max(0, step + by));
    try { localStorage.setItem('slop-calendar-maker.zoom', String(step)); } catch (e) { /* not kept */ }
    size();
  }

  function mount() {
    try { const z = Number(localStorage.getItem('slop-calendar-maker.zoom')); if (localStorage.getItem('slop-calendar-maker.zoom') !== null && WIDTHS[z]) step = z; } catch (e) { /* storage blocked */ }
    if (g.innerWidth < 700) step = Math.min(step, 2);
    $('cm-zoom-in').addEventListener('click', () => zoom(1));
    $('cm-zoom-out').addEventListener('click', () => zoom(-1));
    size();
  }

  app.preview = { mount, render, zoom, pages: () => pages, watermark: overlay };
})(window);
