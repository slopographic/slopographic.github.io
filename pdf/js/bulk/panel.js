/* Slop PDF — All pages: the panel, in the order of the decisions: the area (the strips, the list of areas with the size
   of each, the selected one's position and size in mm / in / pt, Clear, Copy text, Crop here instead), what to do (four
   tiles: Erase, Cover, Redact, Copy to pages, a line on what each does; Cover's colour), which pages (all, this page, odd,
   even, a range, the grid's picked pages; Skip the first page; Skip pages with nothing inside; how many; the filmstrip),
   and the button that does it ("Erase on 12 pages"), with the progress and Stop on a long run. Sets SP.bulk.ui for
   bulk/bulk.js. Loaded on demand (<template id="pdf-bulk">). Classic script. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, A = SP.app, Ed = SP.editor, K = SP.bulk, G = K.stage, M = window.SlopPdfCrop, h = U.h, t = U.t;
  var P = SP.panels, Kit = P.helpers, section = Kit.section, btn = Kit.btn, seg = Kit.seg, note = Kit.note;
  var FIELDS = ['x', 'y', 'w', 'h'], SWATCHES = [['auto', 'pdf.bulk.fill_auto'], ['#ffffff', 'pdf.bulk.fill_white'], ['#000000', 'pdf.bulk.fill_black']];
  var off = null;   // the panel's change listener (one panel at a time)

  function unit() { var u = U.store.get('cropUnit', 'mm'); return M.UNITS[u] ? u : 'mm'; }
  function fmt(pt) { var u = unit(); return String(U.round(M.toUnit(pt, u), u === 'in' ? 2 : 1)); }
  /** Crop instead: Crop opens on this page with the selected (or first) area as its box. */
  function cropHere() {
    var p = Ed.page(), rects = K.rectsOf(p), r = rects[K.state.sel == null ? 0 : K.state.sel]; if (!p || !r) return;
    var g = E.geom(p), bg = E.baseGeom(p), R = E.rotation(p), b = M.viewToBase(R, g.W, g.H, r), c = p.crop || { x: 0, y: 0 };
    var v = M.baseToView(R, bg.W, bg.H, { x: b.x + c.x, y: b.y + c.y, w: b.w, h: b.h });
    A.openCrop([p.id]);
    SP.crop.load().then(function () { setTimeout(function () { if (SP.crop.stage && SP.crop.stage.isOpen()) SP.crop.stage.setRect(v); }, 0); });
  }

  function build(b) {
    var s = K.state;
    // 1. the area
    var list = h('div', { class: 'bulk-list', role: 'list' }), fields = {}, pos = h('div', { class: 'bulk-pos' }, FIELDS.map(function (k) {
      var i = h('input', { class: 'inp num', type: 'number', step: 'any', inputmode: 'decimal', 'data-f': k, 'aria-label': t('pdf.bulk.f_' + k) });
      i.addEventListener('change', function () {
        var p = Ed.page(), r = K.rectsOf(p)[s.sel]; if (!r) return;
        var v = M.fromUnit(parseFloat(i.value) || 0, unit()), n = Object.assign({}, r); n[k] = k === 'w' || k === 'h' ? Math.max(1, v) : v;
        G.setRect(s.sel, n);
      });
      i.addEventListener('keydown', function (e) { e.stopPropagation(); });
      fields[k] = i;
      return h('label', { class: 'bulk-f' }, h('span', { class: 'pp-label' }, t('pdf.bulk.f_' + k)), i);
    }));
    var own = h('div', { class: 'bulk-ownrow' }, note(t('pdf.bulk.own_note')), btn(t('pdf.bulk.own_reset'), 'undo', function () { K.resetOwn(Ed.pid); }));
    var presets = h('div', { class: 'bulk-chips' }, ['top', 'bottom', 'margins'].map(function (k) {
      return h('button', { type: 'button', class: 'btn bulk-chip', 'data-preset': k, onclick: function () { if (G.isOpen()) G.preset(k); } }, t('pdf.bulk.preset_' + k));
    }));
    var clear = btn(t('pdf.bulk.clear'), 'close', function () { K.clear(); }, 'bulk-clear');
    var txt = btn(t('pdf.bulk.copy_text'), 'copy', function () { K.copyText(); }, 'bulk-read');
    var crop = btn(t('pdf.bulk.crop_here'), 'crop', cropHere, 'bulk-crop');
    b.appendChild(section(t('pdf.bulk.sec_area'), [note(t('pdf.bulk.help')), presets, list, pos, own, h('div', { class: 'btn-row bulk-more' }, clear, txt, crop)]));

    // 2. what to do
    var tiles = h('div', { class: 'bulk-tiles', role: 'radiogroup', 'aria-label': t('pdf.bulk.sec_what') }, K.VERBS.map(function (v) {
      return h('button', { type: 'button', role: 'radio', class: 'bulk-tile', 'data-verb': v, onclick: function () { s.verb = v; K.changed(); } },
        h('span', { class: 'bulk-tile-t', html: U.icon(v === 'copy' ? 'copy' : v === 'redact' ? 'redact' : v === 'cover' ? 'whiteout' : 'eraser') + '<span>' + U.esc(t('pdf.bulk.v_' + v)) + '</span>' }),
        h('span', { class: 'bulk-tile-s' }, t('pdf.bulk.v_' + v + '_s')));
    }));
    var says = note(''), fill = h('div', { class: 'bulk-fill' }, h('span', { class: 'pp-label' }, t('pdf.bulk.fill')),
      seg(SWATCHES.map(function (c) { return [c[0], U.esc(t(c[1]))]; }), SWATCHES.some(function (c) { return c[0] === s.fill; }) ? s.fill : '', function (v) { s.fill = v; }, t('pdf.bulk.fill')),
      h('input', { type: 'color', class: 'bulk-colour', value: /^#/.test(s.fill) ? s.fill : '#ffffff', 'aria-label': t('pdf.bulk.fill_pick'), title: t('pdf.bulk.fill_pick'), oninput: function (e) { s.fill = e.target.value; } }));
    b.appendChild(section(t('pdf.bulk.sec_what'), [tiles, says, fill]));

    // 3. which pages
    var scopes = [['all', t('pdf.bulk.s_all')], ['page', t('pdf.bulk.s_page')], ['odd', t('pdf.bulk.s_odd')], ['even', t('pdf.bulk.s_even')], ['range', t('pdf.bulk.s_range')]];
    if (s.picked.length > 1) scopes.push(['picked', t('pdf.bulk.s_picked', { n: s.picked.length })]);
    var range = h('input', { class: 'inp bulk-range', type: 'text', value: s.range, placeholder: '2-5, 9', autocomplete: 'off', spellcheck: 'false', 'aria-label': t('pdf.bulk.range_aria') }); // i18n-ignore: page list syntax
    range.addEventListener('input', function () { s.range = range.value; K.changed(); });
    range.addEventListener('keydown', function (e) { e.stopPropagation(); });
    var bad = h('p', { class: 'pp-note bulk-bad', role: 'alert' });
    var first = Kit.check(t('pdf.bulk.skip_first'), s.skipFirst, function (v) { s.skipFirst = v; K.changed(); });
    var empty = Kit.check(t('pdf.bulk.skip_empty'), s.skipEmpty, function (v) { s.skipEmpty = v; K.changed(); });
    var count = h('p', { class: 'bulk-count', 'aria-live': 'polite' }), strip = h('div', { class: 'bulk-stripwrap' }, K.filmstrip());
    b.appendChild(section(t('pdf.bulk.sec_pages'), [seg(scopes.map(function (o) { return [o[0], U.esc(o[1])]; }), s.scope, function (v) { s.scope = v; K.changed(); }, t('pdf.bulk.sec_pages')),
      range, bad, h('div', { class: 'bulk-checks' }, first, empty), count, strip]));

    // 4. do it
    var go = h('button', { type: 'button', class: 'btn primary bulk-apply', onclick: function () { K.apply(); }, title: t('pdf.bulk.apply_key') });
    var busyRow = h('div', { class: 'bulk-busy', hidden: true }, h('progress', { max: 1, value: 0 }), h('span', { class: 'bulk-busy-t' }),
      btn(t('pdf.bulk.stop'), 'close', function () { K.stop(); K.stopReading(); }, 'bulk-stop'));
    b.appendChild(section(null, [h('div', { class: 'btn-row' }, go, btn(t('menu.cancel'), 'close', function () { K.cancel(); }, 'bulk-cancel', t('pdf.bulk.cancel_key'))), busyRow]));
    var ts = K.textSection(Kit); if (ts) b.appendChild(ts);

    function paint() {
      if (!b.isConnected) { if (off) { off(); off = null; } return; }   // another tool's panel took its place
      var p = Ed.page(), rects = p ? K.rectsOf(p) : [], sel = s.sel, r = rects[sel], u = unit(), n = E.state.pages.length, ids = K.targets();
      list.replaceChildren.apply(list, rects.map(function (q, i) {
        return h('div', { class: 'bulk-item' + (i === sel ? ' on' : ''), role: 'listitem' },
          h('button', { type: 'button', class: 'bulk-pick', 'aria-pressed': String(i === sel), onclick: function () { K.select(i); } }, t('pdf.bulk.area_n', { n: i + 1, w: fmt(q.w), h: fmt(q.h), unit: u })),
          h('button', { type: 'button', class: 'bulk-del', 'aria-label': t('pdf.bulk.remove_area'), title: t('pdf.bulk.remove_area'), html: U.icon('close'), onclick: function () { if (G.isOpen()) G.remove(i); } }));
      }));
      if (!rects.length) list.appendChild(note(t(s.areas.length ? 'pdf.bulk.none_here' : 'pdf.bulk.draw_first')));
      pos.hidden = !r;
      FIELDS.forEach(function (k) { if (r && document.activeElement !== fields[k]) fields[k].value = fmt(r[k]); });
      own.hidden = !(p && s.own[p.id]);
      clear.disabled = !s.areas.length; txt.disabled = !s.areas.length || !!K.reading(); crop.disabled = !r && !rects.length;
      U.$$('.bulk-tile', tiles).forEach(function (el) { var on = el.dataset.verb === s.verb; el.classList.toggle('on', on); el.setAttribute('aria-checked', String(on)); });
      says.textContent = t('pdf.bulk.v_' + s.verb + '_note');
      fill.hidden = s.verb !== 'cover';
      range.hidden = s.scope !== 'range';
      var err = s.scope === 'range' ? K.rangeError() : '';
      bad.textContent = err; bad.hidden = !err;
      empty.hidden = s.verb === 'copy';
      var seenEmpty = s.skipEmpty && s.verb !== 'copy' ? K.emptySeen() : 0;
      count.textContent = t('pdf.bulk.count', { n: ids.length, total: n }) + (seenEmpty ? ' · ' + t('pdf.bulk.count_empty', { n: seenEmpty }) : '');
      if (!K.paintStrip()) strip.replaceChildren(K.filmstrip());
      var job = K.isBusy() || K.reading();
      go.textContent = K.applyLabel(); go.disabled = !K.canApply();
      busyRow.hidden = !job;
      if (job) { busyRow.querySelector('progress').value = job.total ? job.done / job.total : 0; busyRow.querySelector('.bulk-busy-t').textContent = t('pdf.bulk.busy', { n: Math.min(job.total, job.done + 1), total: job.total }); }
    }
    if (off) off();
    off = K.onChange(paint);
    Kit.onRefresh(function () { if (A.tool === 'bulk') K.sync(); paint(); });
  }

  K.ui = { open: G.open, close: G.close, isOpen: G.isOpen, build: build };
})();
