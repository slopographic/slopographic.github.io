/* Slop Compress: the middle of the page. With no pictures: the welcome, the drop zone and its sample. With pictures: the
 * picture on show in the before and after slider (app/slider.js), its name, the zoom (Fit, 100 %, 200 %), and under it
 * the facts of both sides (size in pixels, type, file size, the saving) with what the result has to say (a fallback
 * type, a file size it could not reach, an error in plain words). Classic script; sets SlopCompress.view:
 *   wire() paint() slider() */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const $ = (id) => S.$(id), t = (k, v) => S.t(k, v);
  const TYPE = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP', 'image/avif': 'AVIF', 'image/gif': 'GIF', 'image/bmp': 'BMP', 'image/heic': 'HEIC', 'image/tiff': 'TIFF', 'image/x-icon': 'ICO' };
  let sl = null;
  const typeOf = (mime) => TYPE[mime] || String(mime || '').replace(/^image\//, '').toUpperCase();

  function facts(item) {
    const o = item.out, s = S.queue.settings();
    const line = (label, parts) => S.el('p', { class: 'cp-fact' }, S.el('strong', {}, label), ' ', parts.filter(Boolean).join(' · '));
    const rows = [line(t('compress.view.before'), [item.w + ' × ' + item.h, typeOf(item.type), S.fmtBytes(item.size)])];
    if (o) {
      const how = o.kept ? t('compress.view.kept') : o.fmt === 'png' ? (o.colours && o.colours <= 256 && s.png === 'lossy' ? t('compress.view.colours', { n: o.colours }) : t('compress.view.lossless'))
        : o.q != null ? t('compress.view.quality', { q: o.q }) : '';
      const saved = S.size.saving(item.size, o.size);
      rows.push(S.el('p', { class: 'cp-fact' }, S.el('strong', {}, t('compress.view.after')), ' ',
        [o.w + ' × ' + o.h, o.kept ? typeOf(item.type) : S.run.LABEL[o.fmt], S.fmtBytes(o.size), how].filter(Boolean).join(' · '), ' ',
        S.el('span', { class: 'cp-badge ' + (saved > 0.005 ? 'is-good' : saved < -0.005 ? 'is-bad' : '') }, S.pct(item.size, o.size))));
    }
    return rows;
  }
  function note(item) {
    if (item.status === 'error') return item.err;
    if (item.status === 'working') return item.step || t('compress.step.compressing');
    if (item.status === 'waiting') return S.queue.paused() ? t('compress.view.paused') : t('compress.list.waiting');
    return item.out ? item.out.notes.join(' ') : '';
  }

  function paint() {
    const items = S.items.all(), item = S.items.selected();
    $('cp-empty').hidden = !!items.length;
    $('cp-work').hidden = !items.length;
    if (!item) return;
    $('cp-name').textContent = item.name;
    $('cp-name').title = item.name;
    const o = item.out, live = item.status === 'done' && o;
    // while a new result is made, the last one stays on show (dimmed) rather than the picture jumping to the original
    const shown = live ? o : item.status === 'error' ? null : [...item.cache.values()].pop() || null;
    sl.show({
      key: item.id, before: item.before, after: shown ? S.items.urlOf(shown) : '', w: item.w, h: item.h,
      beforeTag: t('compress.view.tag_before', { size: S.fmtBytes(item.size) }),
      afterTag: live ? t('compress.view.tag_after', { size: S.fmtBytes(o.size), pct: S.pct(item.size, o.size) }) : t('compress.step.compressing'),
    });
    $('cp-stage').classList.toggle('is-stale', !live && !!shown);
    $('cp-stage').setAttribute('aria-label', t('compress.view.stage', { name: item.name }));
    $('cp-facts').replaceChildren(...facts(item));
    const n = note(item);
    $('cp-note').textContent = n;
    $('cp-note').classList.toggle('is-error', item.status === 'error');
    $('cp-busy').hidden = item.status !== 'working';
    $('cp-busy-text').textContent = item.status === 'working' ? n : '';
    const i = S.items.index(item.id);
    $('cp-pos').textContent = items.length > 1 ? t('compress.view.pos', { i: i + 1, n: items.length }) : '';
    $('cp-prev').disabled = i <= 0; $('cp-next').disabled = i >= items.length - 1;
    $('cp-prev').hidden = $('cp-next').hidden = items.length < 2;
    zoomButtons();
  }
  function zoomButtons() {
    const z = sl.state().zoom;
    $('cp-zoom-fit').setAttribute('aria-pressed', String(z === 'fit'));
    $('cp-zoom-1').setAttribute('aria-pressed', String(z === 1));
    $('cp-zoom-2').setAttribute('aria-pressed', String(z === 2));
  }
  /** The picture before or after the one on show. */
  function step(d) {
    const items = S.items.all(), i = S.items.index((S.items.selected() || {}).id), next = items[i + d];
    if (!next) return;
    S.items.select(next.id);
    S.items.emit('select');
  }

  function wire() {
    sl = S.slider.mount($('cp-stage'));
    $('cp-zoom-fit').addEventListener('click', () => sl.zoom('fit'));
    $('cp-zoom-1').addEventListener('click', () => sl.zoom(1));
    $('cp-zoom-2').addEventListener('click', () => sl.zoom(2));
    $('cp-stage').addEventListener('cp-zoom', zoomButtons);
    $('cp-prev').addEventListener('click', () => step(-1));
    $('cp-next').addEventListener('click', () => step(1));
    $('cp-back').addEventListener('click', () => S.app.frame().showList());
    // + − 0 1 2 zoom and [ ] move between pictures, while the focus is in the view (not in a field)
    $('cp-work').addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      const act = { '+': () => sl.zoomBy(1.5), '=': () => sl.zoomBy(1.5), '-': () => sl.zoomBy(1 / 1.5), 0: () => sl.zoom('fit'), 1: () => sl.zoom(1), 2: () => sl.zoom(2), '[': () => step(-1), ']': () => step(1) }[e.key];
      if (act) { e.preventDefault(); act(); }
    });
  }

  S.view = { wire, paint, step, slider: () => sl, typeOf };
})(window);
