/* Slop Compress: the settings, in the right panel (shared/frame/panel.js; a bottom sheet on phones whose foot always
 * shows). Format (Auto, JPEG, WebP, PNG, AVIF: what this browser cannot write is off, with the reason), Compression
 * (Quality or File size; for PNG: fewer colours or lossless, the colours and the dithering), Resize (off, long edge,
 * width, percent), Metadata (remove all, keep without the location, keep all), More (keep an original that is already
 * smaller, the JPEG background) and the Results (app/foot.js). Every change goes through SlopCompress.app.change, one
 * undo step (a run of moves of one slider is one step). Classic script; sets SlopCompress.panel:
 *   mount(el) sync() redraw() parts() */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const t = (k, v) => S.t(k, v), el = (...a) => S.el(...a);
  let side = null, X = null;
  const FORMATS = ['auto', 'jpeg', 'webp', 'png', 'avif'];
  const NAMES = { auto: () => t('compress.panel.auto'), jpeg: () => 'JPEG', webp: () => 'WebP', png: () => 'PNG', avif: () => 'AVIF' };
  const TARGETS = [100, 200, 500, 1024, 2048];
  const change = (patch, key) => S.app.change(patch, key);

  function seg(id, values) {
    const box = el('div', { class: 'sf-seg cp-seg', role: 'group', id });
    box.append(...values.map((v) => el('button', { type: 'button', class: 'sui-btn', 'data-v': v, id: id + '-' + v, 'aria-pressed': 'false' })));
    return box;
  }
  function range(id, min, max, step = 1) {
    const input = el('input', { type: 'range', id, min: String(min), max: String(max), step: String(step) }), out = el('output', { for: id, class: 'cp-val', id: id + '-val' });
    return { input, out, wrap: el('span', { class: 'cp-range' }, input, out) };
  }
  const field = (lab, ...kids) => el('label', { class: 'sf-field' }, el('span', { class: 'sf-lab' }, lab), ...kids);
  const note = (id) => el('p', { class: 'sf-note', id });
  /** Calls fn a moment after the last input, and at once on change (the release of a slider, Enter in a field). */
  function settle(input, fn, ms = 250) {
    let timer = 0;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(fn, ms); });
    input.addEventListener('change', () => { clearTimeout(timer); fn(); });
  }

  function create() {
    X = {
      format: seg('cp-format', FORMATS), fmtNote: note('cp-format-note'),
      mode: seg('cp-mode', ['quality', 'size']), quality: range('cp-quality', 1, 100), qNote: note('cp-quality-note'),
      target: el('input', { type: 'number', id: 'cp-target', min: '5', max: '500000', step: '1', inputmode: 'numeric' }),
      unit: el('select', { id: 'cp-target-unit' }, el('option', { value: 'kb' }, 'KB'), el('option', { value: 'mb' }, 'MB')),
      chips: el('div', { class: 'cp-chips', id: 'cp-chips' }, ...TARGETS.map((kb) => el('button', { type: 'button', class: 'sui-btn cp-chip', 'data-kb': String(kb) }, kb >= 1024 ? kb / 1024 + ' MB' : kb + ' KB'))),
      tNote: note('cp-target-note'),
      png: seg('cp-png', ['lossy', 'lossless']), colours: range('cp-colours', 2, 256), dither: range('cp-dither', 0, 100, 5), pNote: note('cp-png-note'),
      resize: seg('cp-resize', ['none', 'long', 'width', 'scale']),
      size: el('input', { type: 'number', id: 'cp-size', min: '5', max: '16384', step: '1', inputmode: 'numeric', list: 'cp-size-list' }),
      sizeUnit: el('span', { class: 'cp-unit', id: 'cp-size-unit' }), rNote: note('cp-resize-note'),
      meta: el('select', { id: 'cp-meta' }, ...['strip', 'nogps', 'keep'].map((v) => el('option', { value: v }))), mNote: note('cp-meta-note'),
      smaller: el('input', { type: 'checkbox', id: 'cp-smaller' }), bg: el('input', { type: 'color', id: 'cp-bg' }),
      results: el('div', { class: 'cp-results', id: 'cp-results' }),
    };
    X.sizeList = el('datalist', { id: 'cp-size-list' }, ...[3840, 2560, 1920, 1600, 1280, 1080, 800, 640].map((v) => el('option', { value: String(v) })));
    X.qField = field('', X.quality.wrap); X.tField = el('div', { class: 'sf-field' }, el('span', { class: 'sf-lab', id: 'cp-target-lab' }), el('span', { class: 'cp-inline' }, X.target, X.unit), X.chips);
    X.cField = field('', X.colours.wrap); X.dField = field('', X.dither.wrap);
    X.pngBox = el('div', { class: 'cp-group', id: 'cp-png-box' }, el('p', { class: 'sf-lab', id: 'cp-png-lab' }), X.png, X.cField, X.dField, X.pNote);
    X.sField = el('label', { class: 'sf-field' }, el('span', { class: 'sf-lab', id: 'cp-size-lab' }), el('span', { class: 'cp-inline' }, X.size, X.sizeUnit), X.sizeList);
    X.mField = field('', X.meta);
    X.sCheck = el('label', { class: 'cp-check' }, X.smaller, el('span', {}));
    X.bField = el('label', { class: 'cp-check cp-colour' }, X.bg, el('span', {}));
    wire();
  }
  const kb = () => Math.round(Number(X.target.value) * (X.unit.value === 'mb' ? 1024 : 1));
  function wire() {
    const onSeg = (box, fn) => box.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b && !b.disabled) fn(b.dataset.v); });
    onSeg(X.format, (v) => change({ format: v }, 'format'));
    onSeg(X.mode, (v) => change({ mode: v }, 'mode'));
    onSeg(X.png, (v) => change({ png: v }, 'png'));
    onSeg(X.resize, (v) => change({ resize: v }, 'resize'));
    const live = (r, key, fmt) => { r.input.addEventListener('input', () => { r.out.textContent = fmt(r.input.value); }); settle(r.input, () => change({ [key]: Number(r.input.value) }, key)); };
    live(X.quality, 'quality', (v) => v);
    live(X.colours, 'colours', (v) => v);
    live(X.dither, 'dither', (v) => v + '%');
    settle(X.target, () => { if (kb() >= 5) change({ target: kb() }, 'target'); }, 600);
    X.unit.addEventListener('change', () => { if (kb() >= 5) change({ target: kb() }, 'target'); });
    X.chips.addEventListener('click', (e) => { const b = e.target.closest('[data-kb]'); if (b) change({ target: Number(b.dataset.kb), mode: 'size' }, 'target'); });
    settle(X.size, () => { const s = S.queue.settings(), v = Number(X.size.value); if (v > 0 && s.resize !== 'none') change({ [s.resize]: v }, 'size'); }, 600);
    X.meta.addEventListener('change', () => change({ meta: X.meta.value }, 'meta'));
    X.smaller.addEventListener('change', () => change({ smaller: X.smaller.checked }, 'smaller'));
    X.bg.addEventListener('change', () => change({ bg: X.bg.value }, 'bg'));
  }

  /** The output types in play: those of the pictures in the list, or the chosen one when the list is empty. */
  function inPlay(s, can) {
    const items = S.items.all();
    if (!items.length) return new Set(s.format === 'auto' ? ['jpeg', 'png'] : [S.settings.outFormat(s, '', can, false)]);
    return new Set(items.map((x) => S.settings.outFormat(s, x.type, can, x.alpha)));
  }
  const press = (box, v) => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === v)); };
  /** The controls from the settings (a field being typed in keeps its text), the notes, and what shows. */
  function sync() {
    if (!X) return;
    const s = S.queue.settings(), can = S.queue.can(), fmts = inPlay(s, can), act = document.activeElement;
    press(X.format, s.format); press(X.mode, s.mode); press(X.png, s.png); press(X.resize, s.resize);
    for (const b of X.format.children) {
      const off = (b.dataset.v === 'webp' && !can.webp) || (b.dataset.v === 'avif' && !can.avif);
      b.disabled = off;
      b.title = off ? t('compress.panel.cannot', { format: NAMES[b.dataset.v]() }) : '';
    }
    X.fmtNote.textContent = t('compress.panel.fmt_' + s.format);
    if (act !== X.quality.input) X.quality.input.value = s.quality;
    X.quality.out.textContent = X.quality.input.value;
    X.qNote.textContent = t(s.quality >= 85 ? 'compress.panel.q_high' : s.quality >= 65 ? 'compress.panel.q_mid' : 'compress.panel.q_low');
    if (act !== X.target && act !== X.unit) { const mb = s.target >= 1024 && s.target % 1024 === 0; X.unit.value = mb ? 'mb' : 'kb'; X.target.value = mb ? s.target / 1024 : s.target; }
    for (const b of X.chips.children) b.setAttribute('aria-pressed', String(s.mode === 'size' && Number(b.dataset.kb) === s.target));
    if (act !== X.colours.input) X.colours.input.value = s.colours;
    X.colours.out.textContent = X.colours.input.value;
    if (act !== X.dither.input) X.dither.input.value = s.dither;
    X.dither.out.textContent = X.dither.input.value + '%';
    X.pNote.textContent = t(s.png === 'lossy' ? 'compress.panel.png_lossy_note' : 'compress.panel.png_lossless_note');
    if (act !== X.size) X.size.value = s.resize === 'none' ? '' : s[s.resize];
    X.sizeUnit.textContent = s.resize === 'scale' ? '%' : 'px';
    X.sField.hidden = s.resize === 'none';
    X.rNote.textContent = t('compress.panel.resize_' + s.resize);
    X.meta.value = s.meta;
    X.mNote.textContent = t('compress.panel.meta_' + s.meta + '_note');
    X.smaller.checked = s.smaller; X.bg.value = s.bg;
    const lossyKinds = ['jpeg', 'webp', 'avif'].some((f) => fmts.has(f));
    X.qField.hidden = X.qNote.hidden = s.mode !== 'quality' || !lossyKinds;
    X.tField.hidden = X.tNote.hidden = s.mode !== 'size';
    X.pngBox.hidden = !fmts.has('png');
    X.cField.hidden = s.png !== 'lossy' || s.mode === 'size';
    X.dField.hidden = s.png !== 'lossy';
    X.bField.hidden = !fmts.has('jpeg') && !(fmts.has('avif') && !can.avifCanvas);
    S.foot.paint();
  }
  /** The words of every control (on mount and after a language change). */
  function words() {
    for (const b of X.format.children) b.textContent = NAMES[b.dataset.v]();
    X.format.setAttribute('aria-label', t('compress.panel.format'));
    for (const b of X.mode.children) b.textContent = t('compress.panel.mode_' + b.dataset.v);
    X.mode.setAttribute('aria-label', t('compress.panel.mode'));
    X.qField.firstChild.textContent = t('compress.panel.quality');
    X.tField.querySelector('.sf-lab').textContent = t('compress.panel.target');
    X.target.setAttribute('aria-label', t('compress.panel.target'));
    X.unit.setAttribute('aria-label', t('compress.panel.unit'));
    X.tNote.textContent = t('compress.panel.target_note');
    X.pngBox.firstChild.textContent = t('compress.panel.png');
    for (const b of X.png.children) b.textContent = t('compress.panel.png_' + b.dataset.v);
    X.png.setAttribute('aria-label', t('compress.panel.png'));
    X.cField.firstChild.textContent = t('compress.panel.colours');
    X.dField.firstChild.textContent = t('compress.panel.dither');
    for (const b of X.resize.children) b.textContent = t('compress.panel.r_' + b.dataset.v);
    X.resize.setAttribute('aria-label', t('compress.panel.resize'));
    X.sField.firstChild.textContent = t('compress.panel.size');
    X.mField.firstChild.textContent = t('compress.panel.metadata');
    for (const o of X.meta.options) o.textContent = t('compress.panel.meta_' + o.value);
    X.sCheck.lastChild.textContent = t('compress.panel.smaller');
    X.bField.lastChild.textContent = t('compress.panel.bg');
  }
  function sections() {
    words();
    return [
      { title: t('compress.panel.format'), key: 'format', settings: [X.format, X.fmtNote] },
      { title: t('compress.panel.compression'), key: 'how', settings: [X.mode, X.qField, X.qNote, X.tField, X.tNote, X.pngBox] },
      { title: t('compress.panel.resize'), key: 'resize', settings: [X.resize, X.sField, X.rNote] },
      { title: t('compress.panel.metadata'), key: 'meta', settings: [X.mField, X.mNote] },
      { title: t('compress.panel.more'), key: 'more', settings: [X.sCheck, X.bField] },
      { title: t('compress.panel.results'), key: 'results', body: X.results },
    ];
  }
  function mount(panelEl) {
    create();
    side = g.SlopFrame.panel(panelEl, { title: t('compress.panel.title') });
    side.render(sections());
    sync();
    return side;
  }
  function redraw() { if (!side) return; side.setTitle(t('compress.panel.title')); side.render(sections()); sync(); }

  S.panel = { mount, sync, redraw, side: () => side, parts: () => X };
})(window);
