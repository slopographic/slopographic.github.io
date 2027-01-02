/* Slop Calendar Maker: the pages as files. The PDF (vector, with the watermark when it is on), pictures of the pages, and
 * paper (the PDF through the site's print dialog, so it prints as it looks). The .ics file and the saved design are
 * export-files.js. Classic script.
 *   CalApp.out = { pdf() -> Promise<{ blob, pages, missing, sheet, first }> (first: page one as it was laid out), download(),
 *                  print(), png(), name(ext), openInItems(), busy() -> 0..1 | null,
 *                  safely(work) -> what work resolves to, or null when it failed (said on screen),
 *                  guard(work) -> the same, and null at once while a file is being made,
 *                  script(global, src) -> Promise, save(blob, name) } */
(function (g) {
  'use strict';
  const app = g.CalApp;
  const t = (k, v) => g.SlopI18n.t(k, v);
  const toast = (m, ms) => g.SlopUI.toast(m, ms || 3500);
  let progress = null;
  const step = (f) => { progress = f; g.dispatchEvent(new CustomEvent('cm-busy')); };
  const save = (blob, name) => g.SlopUI.download(blob, name);

  function name(ext) {
    const d = app.design, base = (d.title || 'calendar').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'calendar';
    return `${base}-${d.year}-${d.layout}.${ext}`;
  }

  const script = (global, src) => (g[global] ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res();
    s.onerror = () => { s.remove(); rej(new Error('Could not load ' + src)); };
    document.head.append(s);
  }));

  // a language font this browser already has measures and draws the preview too, so that a name breaks where the PDF breaks it
  const layOut = app.pages;
  app.pages = async (opts) => {
    const pages = await layOut(opts);
    return (await g.SlopPageFonts.adopt(pages.map((p) => p.page), app.lang())) ? layOut(opts) : pages;
  };

  /** The watermark that is switched on, ready to draw, or null. Never a file without a mark that is switched on. */
  async function mark() {
    if (!app.watermark.on) return null;
    await app.watermarkUI.load();
    if (!app.watermark.spec) return null;
    const S = g.SlopWatermarkSpec, spec = S.normalize(app.watermark.spec), wrong = S.check(spec);
    if (wrong) throw new Error(wrong);
    await script('SlopPageMark', '../shared/pagedraw/mark.js');
    await Promise.all([g.SlopWatermark.ready(spec), ...spec.layers.map((L) => document.fonts.load(font(L, 20), L.text || ' ').catch(() => null))]);
    return spec;
  }
  const font = (L, px) => `${L.bold ? 600 : 400} ${px}px ${g.SlopWatermarkSpec.FONTS[L.font].css}`;
  /** How the screen sets a line of the watermark: its width, and how far below its top the letters stand. */
  function measure(text, L, px) {
    const x = measure.ctx || (measure.ctx = document.createElement('canvas').getContext('2d'));
    x.font = font(L, px);
    x.textBaseline = 'alphabetic';
    const line = x.measureText(text);
    x.textBaseline = 'top';
    return { width: line.width, rise: line.actualBoundingBoxAscent - x.measureText(text).actualBoundingBoxAscent };
  }
  function logo(L) {
    const e = g.SlopWatermark.logo(L.logo);
    return e.ok ? { url: /^data:image\/(png|jpeg);base64,/i.test(L.logo) ? L.logo : e.img.toDataURL('image/png'), w: e.w, h: e.h } : null;
  }

  async function pdf() {
    step(0);
    try {
      const d = app.design, spec = await mark(), lang = app.lang();
      const lay = async () => (await app.pages({ dpi: 300 })).map(({ page }, i, all) => (spec
        ? { w: page.w, h: page.h, ops: [...page.ops, ...g.SlopPageMark.ops(spec, page, { page: i, pages: all.length, measure, logo })] } : page));
      let pages = await lay();
      if (await g.SlopPagePdf.prepare(pages, { lang })) {   // the names were measured in the computer's own font until now
        pages = await lay();
        app.preview.render();
      }
      const made = await g.SlopPagePdf.build(pages, { bleed: d.bleed, marks: d.marks, lang, title: d.title || name('pdf').replace(/\.pdf$/, ''), onProgress: step });
      return { blob: new File([made.bytes], name('pdf'), { type: 'application/pdf' }), pages: pages.length, missing: made.missing, sheet: made.sheet, first: pages[0] };
    } catch (e) {
      if (e.name === 'FontsNeeded') e.message = [t('calendar-maker.done.need_font', { langs: g.SlopI18n.list(e.langs) }), e.why].filter(Boolean).join(' ');
      throw e;
    } finally { step(null); }
  }

  /** The PDF has no font for its language: nothing is saved; what to do about it. */
  function fontsNeeded(e, work) {
    const later = (fn) => () => { setTimeout(fn, 0); };
    g.SlopUI.dialog({ title: t('calendar-maker.done.need_font_title'), body: e.message, buttons: [{ label: t('menu.close') },
      { label: t('calendar-maker.act.png'), act: later(png) }, { label: t('calendar-maker.act.again'), primary: true, act: later(() => guard(work)) }] });
  }
  const safely = async (work) => {
    try { return await work(); } catch (e) {
      if (e.name === 'FontsNeeded') fontsNeeded(e, work);
      else { console.error(e); toast(t('calendar-maker.done.failed', { why: e.message }), 7000); }
      return null;
    }
  };
  const guard = (work) => (progress !== null ? Promise.resolve(null) : safely(work));   // one file at a time
  const report = (r) => {
    if (r.missing.length) toast(t('calendar-maker.done.missing', { chars: r.missing.slice(0, 12).join(' ') }), 7000);
    else toast(t('calendar-maker.done.pdf', { n: r.pages }));
  };

  const download = () => guard(async () => { const r = await pdf(); save(r.blob, name('pdf')); report(r); return r; });
  const print = () => guard(async () => {
    const r = await pdf();
    await g.SlopPageFonts.ready(r.first.ops.map((op) => op.font));   // the watermark may bring one more
    g.SlopPrint.open({ title: app.design.title || t('calendar-maker.sec.calendar'), blob: r.blob, name: name('pdf'), sheet: r.sheet, picture: g.SlopPageScreen.svg(r.first, { bleed: app.design.bleed }) });
    return r;
  });

  const png = () => guard(async () => {
    const pages = await app.pages({ dpi: 300 }), d = app.design, files = [], spec = await mark();
    step(0);
    try {
      // a very large sheet at 300 dpi is more than a canvas holds: at most 30 million pixels a page
      const dpiFor = (p) => Math.min(300, Math.floor(25.4 * Math.sqrt(30e6 / ((p.w + 2 * d.bleed) * (p.h + 2 * d.bleed)))));
      for (let i = 0; i < pages.length; i++) {
        const { page } = pages[i], dpi = dpiFor(page), k = dpi / 25.4;
        const c = await g.SlopPageScreen.canvas(page, { dpi, bleed: d.bleed });
        if (spec) {   // on the page as it will be cut, not on the bleed around it
          const x = c.getContext('2d');
          x.translate(d.bleed * k, d.bleed * k);
          g.SlopWatermark.draw(x, page.w * k, page.h * k, g.SlopPageMark.seen(spec, page), { page: i, pages: pages.length });
        }
        const blob = await g.SlopPageScreen.png(c, dpi);
        if (!blob) throw new Error(t('calendar-maker.done.too_large'));
        c.width = c.height = 0;   // given back at once: a phone holds only so many canvases
        files.push({ name: name('png').replace(/\.png$/, `-${String(i + 1).padStart(2, '0')}.png`), data: blob });
        step((i + 1) / pages.length);
      }
    } finally { step(null); }
    if (files.length === 1) { save(files[0].data, files[0].name.replace(/-01\.png$/, '.png')); return 1; }
    await script('SlopZip', '../shared/backup/zip.js');
    save(await g.SlopZip.zip(files), name('zip'));
    return files.length;
  });

  const openInItems = () => g.SlopOuttake.items({ get: async () => (await pdf()).blob, name: () => name('pdf'), type: 'application/pdf', from: 'calendar-maker' });

  app.out = { pdf, download, print, png, name, openInItems, busy: () => progress, guard, safely, script, save };
})(window);
