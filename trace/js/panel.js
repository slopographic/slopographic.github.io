/* Slop Trace: the right panel (shared/frame/panel.js, the suite's rule; a bottom sheet on phones whose foot always
 * shows). Start from: four presets (logo, line art, icon, photo). Trace: black and white (threshold, automatic or set;
 * the light parts; the fill colour) or colour (how many colours, the background kept or taken away, the palette with
 * each colour shown or left out: js/palette.js). Shape: detail, smoothing, corner threshold, speckles, and Reset.
 * Output: the file name and the decimals. At its foot: Download SVG (the main button, Ctrl+Enter), Open in SlopVector,
 * Copy SVG and More (Download PNG, Open in…); on a phone Download SVG and More. Classic script;
 * window.SlopTraceApp.panel: mount(el), paint(), redraw(), footer(), act(fn), parts(). */
(function (g) {
  'use strict';
  const A = g.SlopTraceApp, S = () => A.state;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids); return n; };
  /** The speckle slider's steps, in the picture's pixels (fine at the small end, coarse at the big one). */
  const SPECKS = [0, 1, 2, 3, 4, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400, 500];
  const speckStep = (v) => SPECKS.reduce((best, s, i) => (Math.abs(s - v) < Math.abs(SPECKS[best] - v) ? i : best), 0);
  let side = null, X = null, busy = null;

  const field = (label, control, val) => el('label', { class: 'sf-field' }, el('span', { class: 'sf-lab' }, label, ...(val ? [' ', val] : [])), control);
  const check = (id) => { const i = el('input', { type: 'checkbox', id }); return el('label', { class: 'tr-check' }, i, el('span', {})); };
  const range = (id, min, max, step) => el('input', { type: 'range', id, min: String(min), max: String(max), step: String(step || 1) });
  const seg = (id, items) => el('div', { class: 'sf-seg tr-seg', role: 'group', id }, ...items.map((v) => el('button', { type: 'button', class: 'sui-btn', id: id + '-' + v, 'data-v': v, 'aria-pressed': 'false' })));
  const val = (id) => el('span', { class: 'tr-val', id });
  function build() {
    if (!X) {
      X = {
        presets: seg('tr-preset', S().PRESETS), custom: el('p', { class: 'sf-note', id: 'tr-custom' }),
        mode: seg('tr-mode', ['mono', 'color']),
        threshold: range('tr-threshold', 1, 255), tval: val('tr-threshold-val'), auto: check('tr-auto'), invert: check('tr-invert'),
        fill: el('input', { type: 'color', id: 'tr-fill' }),
        colors: range('tr-colors', 2, 16), cval: val('tr-colors-val'), bg: seg('tr-bg', ['keep', 'remove']), palette: el('div', { class: 'tr-palette', id: 'tr-palette' }),
        detail: range('tr-detail', 1, 10), dval: val('tr-detail-val'), smoothing: range('tr-smoothing', 0, 10), sval: val('tr-smoothing-val'),
        corners: range('tr-corners', 0, 134), kval: val('tr-corners-val'), speckle: range('tr-speckle', 0, SPECKS.length - 1), pval: val('tr-speckle-val'),
        reset: el('button', { type: 'button', class: 'sui-btn', id: 'tr-reset' }),
        name: el('input', { type: 'text', id: 'tr-name', maxlength: '120', autocomplete: 'off', spellcheck: 'false' }), decimals: el('select', { id: 'tr-decimals' }),
      };
      wire();
    }
    const st = S(), mono = st.opts.mode === 'mono';
    X.presets.setAttribute('aria-label', t('trace.panel.start'));
    for (const b of X.presets.children) b.textContent = t('trace.preset.' + b.dataset.v);
    X.mode.setAttribute('aria-label', t('trace.panel.mode'));
    for (const b of X.mode.children) b.textContent = t('trace.mode.' + b.dataset.v);
    X.bg.setAttribute('aria-label', t('trace.panel.background'));
    for (const b of X.bg.children) b.textContent = t('trace.panel.bg_' + b.dataset.v);
    X.auto.lastChild.textContent = t('trace.panel.auto'); X.invert.lastChild.textContent = t('trace.panel.invert');
    X.reset.textContent = t('trace.panel.reset');
    X.decimals.replaceChildren(...[0, 1, 2, 3].map((d) => el('option', { value: String(d) }, t('trace.panel.decimals_' + d))));
    const trace = mono
      ? [X.mode, field(t('trace.panel.threshold'), X.threshold, X.tval), X.auto, X.invert, field(t('trace.panel.fill'), X.fill)]
      : [X.mode, field(t('trace.panel.colors'), X.colors, X.cval), field(t('trace.panel.background'), X.bg), X.palette];
    return [
      { title: t('trace.panel.start'), key: 'start', settings: [X.presets, X.custom] },
      { title: t('trace.panel.trace'), key: 'trace', settings: trace },
      { title: t('trace.panel.shape'), key: 'shape', settings: [field(t('trace.panel.detail'), X.detail, X.dval), field(t('trace.panel.smoothing'), X.smoothing, X.sval),
        field(t('trace.panel.corners'), X.corners, X.kval), field(t('trace.panel.speckle'), X.speckle, X.pval), el('div', { class: 'tr-btns' }, X.reset)] },
      { title: t('trace.panel.output'), key: 'output', settings: [field(t('trace.panel.name'), X.name), field(t('trace.panel.decimals'), X.decimals)] },
    ];
  }
  function wire() {
    const set = (patch, step) => S().set(patch, { step });
    X.presets.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) S().usePreset(b.dataset.v); });
    X.mode.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) set({ mode: b.dataset.v }); });
    X.bg.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) set({ background: b.dataset.v }); });
    X.threshold.addEventListener('input', () => set({ threshold: Number(X.threshold.value) }, 'threshold'));
    X.auto.firstChild.addEventListener('change', () => set({ threshold: X.auto.firstChild.checked ? null : Number(X.threshold.value) }));
    X.invert.firstChild.addEventListener('change', () => set({ invert: X.invert.firstChild.checked }));
    X.fill.addEventListener('input', () => set({ fill: X.fill.value }, 'fill'));
    X.colors.addEventListener('input', () => set({ colors: Number(X.colors.value), hidden: [] }, 'colors'));
    X.detail.addEventListener('input', () => set({ detail: Number(X.detail.value) }, 'detail'));
    X.smoothing.addEventListener('input', () => set({ smoothing: Number(X.smoothing.value) }, 'smoothing'));
    X.corners.addEventListener('input', () => set({ corners: Number(X.corners.value) / 100 }, 'corners'));
    X.speckle.addEventListener('input', () => set({ speckle: SPECKS[Number(X.speckle.value)] }, 'speckle'));
    X.reset.addEventListener('click', () => S().reset());
    X.name.addEventListener('input', () => { S().fileName = X.name.value; });
    X.decimals.addEventListener('change', () => set({ decimals: Number(X.decimals.value) }));
  }
  /** The controls from the state (the field being typed in is left alone); then the foot. */
  function paint() {
    if (!X) return;
    const st = S(), o = st.opts, r = st.result;
    for (const b of X.presets.children) b.setAttribute('aria-pressed', String(st.preset === b.dataset.v));
    X.custom.textContent = st.preset === 'custom' ? t('trace.panel.custom') : t('trace.preset.' + st.preset + '_note');
    for (const b of X.mode.children) b.setAttribute('aria-pressed', String(o.mode === b.dataset.v));
    for (const b of X.bg.children) b.setAttribute('aria-pressed', String(o.background === b.dataset.v));
    const level = o.threshold == null ? (r && r.threshold) || 128 : o.threshold;
    X.threshold.value = String(level);
    X.tval.textContent = o.threshold == null ? (r && r.source === 'alpha' ? t('trace.panel.by_alpha') : t('trace.panel.auto_val', { n: level })) : String(level);
    X.auto.firstChild.checked = o.threshold == null; X.invert.firstChild.checked = o.invert;
    X.fill.value = o.fill;
    X.colors.value = String(o.colors); X.cval.textContent = r && r.mode === 'color' ? t('trace.panel.colors_found', { n: o.colors, found: r.palette.length }) : String(o.colors);
    X.detail.value = String(o.detail); X.dval.textContent = String(o.detail);
    X.smoothing.value = String(o.smoothing); X.sval.textContent = o.smoothing ? String(o.smoothing) : t('trace.panel.off');
    X.corners.value = String(Math.round(o.corners * 100)); X.kval.textContent = o.corners.toFixed(2);
    X.speckle.value = String(speckStep(o.speckle)); X.pval.textContent = t('trace.panel.px', { n: o.speckle });
    if (document.activeElement !== X.name) X.name.value = st.fileName || '';
    X.name.placeholder = st.pic ? st.pic.name : t('trace.io.default_name');
    X.decimals.value = String(o.decimals);
    if (A.palette) A.palette.paint(X.palette);
    footer();
  }
  /** Runs one of the outputs with the foot showing it; the trace of the settings as they are now comes first. */
  async function act(fn) {
    if (busy) return null;
    busy = t('trace.run.preparing'); footer();
    try { await A.run.now(); return await fn(); } catch (e) { if (!e.cancelled) g.SlopUI.toast(e.message || t('trace.run.failed')); return null; } finally { busy = null; footer(); }
  }
  function moreItems(phone) {
    const IO = A.io, items = [];
    if (phone) items.push({ label: t('trace.panel.to_vector', { app: g.slopAppName ? g.slopAppName('vector') : 'SlopVector' }), act: () => act(IO.toVector) }, { label: t('trace.panel.copy'), act: () => act(IO.copy) });
    items.push({ label: t('trace.panel.png'), act: () => act(IO.png) });
    const open = IO.openInItems();
    if (open.length) items.push({ heading: t('trace.panel.open_in') }, ...open);
    return items;
  }
  function note() {
    const st = S(), r = st.result;
    if (busy) return busy;
    if (st.busy) return st.progress && st.progress.step === 'layer' ? t('trace.run.layer', { n: st.progress.index + 1, total: st.progress.count }) : t('trace.run.tracing');
    if (st.error) return st.error;
    if (!st.pic) return t('trace.panel.empty');
    return r ? t('trace.panel.made', { size: g.SlopHub && g.SlopHub.fmtSize ? g.SlopHub.fmtSize(r.stats.bytes) : r.stats.bytes + ' B' }) : '';
  }
  function footer() {
    if (!side) return;
    const st = S(), IO = A.io, fr = A.app && A.app.frame(), phone = !!(fr && fr.isPhone());
    const none = !st.pic || !!busy || !!st.error || (st.result && !st.result.layers.length && !st.busy);
    const main = { id: 'tr-download', label: t('trace.panel.download'), primary: true, disabled: none, run: () => act(IO.download) };
    const more = { id: 'tr-more', label: t('trace.panel.more'), disabled: none, menu: () => moreItems(phone) };
    const acts = phone ? [main, more] : [main,
      { id: 'tr-to-vector', label: t('trace.panel.to_vector', { app: g.slopAppName ? g.slopAppName('vector') : 'SlopVector' }), disabled: none, run: () => act(IO.toVector) },
      { id: 'tr-copy', label: t('trace.panel.copy'), disabled: none, run: () => act(IO.copy) }, more];
    side.footer(acts, { stack: !phone, more: t('ui.settings'), note: note() });
  }
  function mount(panelEl) {
    side = g.SlopFrame.panel(panelEl, { title: t('ui.settings') });
    side.render(build());
    return side;
  }
  let lastMode = null;
  /** The sections again when their shape changed (black and white ↔ colour, a language), else only the values. */
  function redraw(force) {
    if (!side) return;
    if (force || lastMode !== S().opts.mode) { lastMode = S().opts.mode; side.setTitle(t('ui.settings')); side.render(build()); }
    paint();
  }
  A.panel = { mount, paint, redraw, footer, act, parts: () => X, SPECKS };
})(window);
