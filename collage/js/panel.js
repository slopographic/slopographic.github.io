/* Slop Collage: the right panel (shared/frame/panel.js, the suite's rule): Layout (how many photos, then the layouts for
 * that many: grids, mosaics and freeform), Page size (social and print sizes, upright or sideways, a size of your own),
 * Spacing and borders, Captions, the selected photo (js/panel-photo.js), the file's format; at its foot the main button,
 * Download (PNG, JPEG or PDF), with Save to Slop Drive… and Open in…. The sections are drawn again only when their shape
 * changes (another count, a print size, a photo selected); every other change only shows the new values. Classic
 * script; window.CL.panel: mount(el), paint(), redraw(), busy(on). */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {}), C = g.SlopCollage;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const S = () => CL.state, A = () => CL.act, X = () => CL.parts;
  const num = (n) => (g.SlopI18n && g.SlopI18n.num ? g.SlopI18n.num(n) : String(n));
  let side = null, parts = null, shape = '', working = false, count = 4;

  const BG = () => [['#ffffff', t('collage.colour.white')], ['#000000', t('collage.colour.black')], ['#f5efe6', t('collage.colour.cream')], ['#d9d9d9', t('collage.colour.grey')],
    ['#1f2a44', t('collage.colour.navy')], ['#f2c6c2', t('collage.colour.blush')], ['#c9e4de', t('collage.colour.mint')], ['#ffd166', t('collage.colour.sun')]];
  const INK = () => [['#ffffff', t('collage.colour.white')], ['#000000', t('collage.colour.black')], ['#ffd166', t('collage.colour.sun')], ['#1f2a44', t('collage.colour.navy')]];
  const look = (key, label) => (v) => A().look(t(label), { [key]: v }, key);

  function build() {
    const P = X(), d = S().get();
    parts = {
      count: P.seg({ id: 'cl-count', label: t('collage.panel.count'), options: C.templates.COUNTS.map((n) => [String(n), num(n), t('collage.panel.count_n', { n })]), onPick: (v) => A().count(Number(v)) }),
      tpls: P.el('div', { class: 'cl-tpls', role: 'group', id: 'cl-tpls' }),
      size: P.el('select', { id: 'cl-size' }),
      orient: P.seg({ id: 'cl-orient', label: t('collage.panel.orient'), options: [['0', t('collage.panel.upright')], ['1', t('collage.panel.sideways')]],
        onPick: (v) => A().look(t('collage.undo.size_page'), { size: Object.assign({}, S().get().size, { land: v === '1' }) }) }),
      cw: P.el('input', { type: 'number', id: 'cl-cw', min: C.sizes.MIN, max: C.sizes.MAX, step: 1, inputmode: 'numeric' }),
      ch: P.el('input', { type: 'number', id: 'cl-ch', min: C.sizes.MIN, max: C.sizes.MAX, step: 1, inputmode: 'numeric' }),
      sizeNote: P.el('p', { class: 'sf-note', id: 'cl-size-note', 'aria-live': 'polite' }),
      gap: P.range({ id: 'cl-gap', label: t('collage.panel.gap'), min: 0, max: 120, onInput: look('gap', 'collage.panel.gap') }),
      margin: P.range({ id: 'cl-margin', label: t('collage.panel.margin'), min: 0, max: 200, onInput: look('margin', 'collage.panel.margin') }),
      radius: P.range({ id: 'cl-radius', label: t('collage.panel.radius'), min: 0, max: 250, onInput: look('radius', 'collage.panel.radius') }),
      border: P.range({ id: 'cl-border', label: t('collage.panel.border'), min: 0, max: 80, onInput: look('border', 'collage.panel.border') }),
      borderColor: P.colour({ id: 'cl-border-colour', label: t('collage.panel.border_colour'), swatches: BG(), onPick: look('borderColor', 'collage.panel.border_colour') }),
      bg: P.colour({ id: 'cl-bg', label: t('collage.panel.bg'), swatches: BG(), onPick: look('bg', 'collage.panel.bg') }),
      capSize: P.seg({ id: 'cl-cap-size', label: t('collage.panel.cap_size'), options: [['s', t('collage.panel.cap_s')], ['m', t('collage.panel.cap_m')], ['l', t('collage.panel.cap_l')]],
        onPick: (v) => A().look(t('collage.panel.cap_size'), { cap: { size: v } }) }),
      capFont: P.el('select', { id: 'cl-cap-font' }),
      capColor: P.colour({ id: 'cl-cap-colour', label: t('collage.panel.cap_colour'), swatches: INK(), onPick: (v) => A().look(t('collage.panel.cap_colour'), { cap: { color: v } }, 'capColor') }),
      capShade: P.check({ id: 'cl-cap-shade', label: t('collage.panel.cap_shade'), onPick: (v) => A().look(t('collage.panel.cap_shade'), { cap: { shade: v } }) }),
      format: P.seg({ id: 'cl-format', label: t('collage.panel.format'), options: [['png', 'PNG'], ['jpeg', 'JPEG'], ['pdf', 'PDF']], onPick: (v) => S().setPrefs({ format: v }) }),
      quality: P.range({ id: 'cl-quality', label: t('collage.panel.quality'), min: 50, max: 100, fmt: (v) => num(v) + ' %', onInput: (v) => S().setPrefs({ quality: v / 100 }) }),
      name: P.el('input', { type: 'text', id: 'cl-name', maxlength: 80, autocomplete: 'off', spellcheck: 'false' }),
    };
    const p = parts;
    p.size.addEventListener('change', () => {
      const id = p.size.value, now = S().get().size;
      A().look(t('collage.undo.size_page'), { size: id === 'custom' ? { id, w: now.w || C.sizes.pixels(now).w, h: now.h || C.sizes.pixels(now).h } : { id, land: now.land } });
    });
    const custom = () => A().look(t('collage.undo.size_page'), { size: { id: 'custom', w: Number(p.cw.value), h: Number(p.ch.value) } }, 'custom');
    p.cw.addEventListener('change', custom); p.ch.addEventListener('change', custom);
    p.capFont.addEventListener('change', () => A().look(t('collage.panel.cap_font'), { cap: { font: p.capFont.value } }));
    p.name.addEventListener('input', () => S().setPrefs({ name: p.name.value }));
  }
  /** The lists' options in the current language (the chosen one kept). */
  function options() {
    const p = parts, P = X(), groups = { social: t('collage.size.g_social'), print: t('collage.size.g_print') };
    const v = S().get().size.id;
    p.size.replaceChildren(...['social', 'print'].map((grp) => P.el('optgroup', { label: groups[grp] },
      ...C.sizes.PRESETS.filter((s) => s.group === grp).map((s) => P.el('option', { value: s.id }, t('collage.size.' + s.id))))),
      P.el('option', { value: 'custom' }, t('collage.size.custom')));
    p.size.value = v;
    const f = S().get().cap.font;
    p.capFont.replaceChildren(...C.doc.FONTS.map((id) => P.el('option', { value: id }, t('collage.font.' + id))));
    p.capFont.value = f;
  }
  /** The layouts for the count shown: a thumbnail button each, the current one pressed. */
  function layouts() {
    const P = X(), d = S().get(), a = S().aspect(), list = C.templates.forCount(count);
    parts.tpls.setAttribute('aria-label', t('collage.panel.tpls', { n: count }));
    parts.tpls.replaceChildren(...list.map((tp, k) => {
      const b = P.el('button', { type: 'button', class: 'cl-tpl', 'data-tpl': tp.id, 'aria-pressed': String(tp.id === d.tpl),
        'aria-label': t('collage.tpl.' + tp.kind, { k: k + 1, n: tp.n }), title: t('collage.tpl.' + tp.kind, { k: k + 1, n: tp.n }) }, P.thumb(tp, a));
      b.addEventListener('click', () => A().layout(tp.id));
      return b;
    }));
  }
  function sections() {
    const P = X(), p = parts, d = S().get(), grp = C.sizes.find(d.size.id).group, fmt = CL.out.format();
    return [
      { title: t('collage.panel.layout'), key: 'layout', settings: [p.count.el, p.tpls] },
      CL.photoPanel ? CL.photoPanel.section() : null,
      { title: t('collage.panel.size'), key: 'size', settings: [P.field(t('collage.panel.size_pick'), p.size), grp === 'print' ? p.orient.el : null,
        grp === 'custom' ? P.el('div', { class: 'cl-pair' }, P.field(t('collage.panel.width'), p.cw), P.field(t('collage.panel.height'), p.ch)) : null, p.sizeNote].filter(Boolean) },
      { title: t('collage.panel.look'), key: 'look', settings: [p.gap.el, p.margin.el, p.radius.el, p.border.el, p.borderColor.el, p.bg.el] },
      { title: t('collage.panel.captions'), key: 'captions', settings: [P.el('p', { class: 'sf-note' }, t('collage.panel.cap_note')), p.capSize.el, P.field(t('collage.panel.cap_font'), p.capFont), p.capColor.el, p.capShade.el] },
      { title: t('collage.panel.file'), key: 'file', settings: [p.format.el, fmt === 'jpeg' ? p.quality.el : null, P.field(t('collage.panel.name'), p.name)].filter(Boolean) },
    ];
  }
  function shapeOf() {
    const d = S().get(), i = S().sel(), c = d.cells[i];
    return [count, C.sizes.find(d.size.id).group, CL.out.format(), i, c ? !!c.photo : 0, C.draw.isFree(d), d.size.id, d.size.land, g.SlopI18n ? g.SlopI18n.get() : ''].join('|');
  }
  /** The values of the state in the controls; the sections drawn again when their shape changed. */
  function paint() {
    if (!side) return;
    const d = S().get(), tp = C.templates.byId(d.tpl);
    count = tp ? tp.n : 4;
    const now = shapeOf();
    if (now !== shape) { shape = now; options(); layouts(); side.render(sections()); }
    const p = parts, px = C.sizes.pixels(d.size), pr = S().prefs();
    p.count.set(String(count));
    [...p.tpls.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tpl === d.tpl)));
    if (document.activeElement !== p.size) p.size.value = d.size.id;
    p.orient.set(d.size.land ? '1' : '0');
    if (document.activeElement !== p.cw) p.cw.value = String(px.w);
    if (document.activeElement !== p.ch) p.ch.value = String(px.h);
    const dpi = C.sizes.isPrint(d.size) ? t('collage.panel.size_dpi', { dpi: C.sizes.DPI }) : '';
    p.sizeNote.textContent = t(px.scaled ? 'collage.panel.size_scaled' : 'collage.panel.size_note', { w: num(px.w), h: num(px.h) }) + dpi;
    p.gap.set(d.gap); p.margin.set(d.margin); p.radius.set(d.radius); p.border.set(d.border);
    p.borderColor.set(d.borderColor); p.bg.set(d.bg);
    p.capSize.set(d.cap.size); if (document.activeElement !== p.capFont) p.capFont.value = d.cap.font; p.capColor.set(d.cap.color); p.capShade.set(d.cap.shade);
    p.format.set(CL.out.format()); p.quality.set(Math.round((pr.quality || 0.92) * 100));
    if (document.activeElement !== p.name) p.name.value = pr.name || '';
    p.name.placeholder = CL.out.name().replace(/\.[a-z]+$/, '');
    if (CL.photoPanel) CL.photoPanel.paint();
    footer();
  }
  function footer() {
    const d = S().get(), n = C.doc.filled(d), fmt = CL.out.format(), px = C.sizes.pixels(d.size), up = CL.out.FORMATS[fmt].ext.toUpperCase();
    const key = g.SlopCmd && g.SlopCmd.keyFor ? g.SlopCmd.keyFor('collage.download') : '';
    side.footer([
      { id: 'cl-download', label: working ? t('collage.panel.making', { fmt: up }) : t('collage.panel.download', { fmt: up }), primary: true, disabled: !n || working, run: () => CL.out.download() },
      { id: 'cl-drive', label: t('collage.panel.drive'), disabled: !n || working, run: () => CL.out.saveToDrive() },
      { id: 'cl-openin', label: t('collage.panel.open_in'), disabled: !n || working, menu: () => CL.out.openInItems() },
    ], { stack: true, more: t('ui.settings'), note: n ? t('collage.panel.foot_note', { w: num(px.w), h: num(px.h), key: key || 'Ctrl+Enter' }) : t('collage.panel.foot_empty') });
  }
  function mount(panelEl) {
    side = g.SlopFrame.panel(panelEl, { title: t('collage.panel.title') });
    build();
    S().on((k) => { if (k !== 'live') paint(); else if (CL.photoPanel) CL.photoPanel.paint(); });
    paint();
    return side;
  }
  /** Again in the current language: the controls are made again with the new words. */
  function redraw() { if (!side) return; side.setTitle(t('collage.panel.title')); build(); if (CL.photoPanel) CL.photoPanel.build(); shape = ''; paint(); }
  function busy(on) { working = !!on; if (side) footer(); }
  CL.panel = { mount, paint, redraw, busy, parts: () => parts, side: () => side };
})(window);
