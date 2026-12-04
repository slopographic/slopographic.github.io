/* Slop PDF — the Crop tool's panel: margins typed in mm, in or pt, the box's size, Trim white margins, which pages (this
   page, all pages, the pages picked in the grid) and what the other pages get (the same box, the same margins, or their
   own white margins trimmed), Crop (Enter), Cancel (Esc) and Reset crop. A note says the hidden part stays in the file
   and points to Redact. Sets SP.crop.ui for crop/crop.js. Loaded on demand (<template id="pdf-crop">). Classic script. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, A = SP.app, Ed = SP.editor, K = SP.crop, G = K.stage, M = window.SlopPdfCrop, h = U.h, t = U.t;
  var P = SP.panels, Kit = P.helpers, section = Kit.section, btn = Kit.btn, seg = Kit.seg, select = Kit.select, note = Kit.note;
  var SIDES = ['top', 'right', 'bottom', 'left'];
  var unit = U.store.get('cropUnit', 'mm');
  if (!M.UNITS[unit]) unit = 'mm';

  function fmt(pt) { var v = M.toUnit(pt, unit); return String(U.round(v, unit === 'pt' ? 1 : unit === 'mm' ? 1 : 2)); }
  function leave() { var back = K.state.back && K.state.back !== 'crop' ? K.state.back : 'edit'; A.setTool(back); }

  /** Crops the pages of the chosen scope with the box on screen (Auto: each other page its own box). */
  K.apply = async function () {
    var p = G.page(), r = G.rect(); if (!p || !r) return 0;
    var ids = K.idsFor(K.state.scope), spec = { src: p.id, rect: r, other: K.state.other === 'margins' ? 'margins' : 'box' };
    if (ids.length > 1 && K.state.other === 'auto') {
      spec.bases = new Map();
      for (var i = 0; i < ids.length; i++) {
        if (ids[i] === p.id) continue;
        var q = E.pageById(ids[i]), b = q && await A.autoCropBox(q);
        if (b) spec.bases.set(q.id, b); else ids[i] = null;   // an empty page keeps its box
      }
      ids = ids.filter(Boolean);
    }
    var n = A.cropPages(ids, spec);
    leave();
    return n;
  };
  K.cancel = function () { leave(); };
  /** The box of the page on screen around what it shows (Trim white margins), for a look before Crop. */
  K.autoBox = async function () {
    var p = G.page(); if (!p) return null;
    var b = await A.autoCropBox(p);
    if (!b) { A.announce(t('pdf.crop.auto_none')); return null; }
    var bg = E.baseGeom(p), r = M.baseToView(E.rotation(p), bg.W, bg.H, b);
    G.setRect(r);
    return r;
  };

  function build(b) {
    b.appendChild(note(t('pdf.crop.help')));
    // margins (view: the top is the top as shown)
    var fields = {}, size = h('p', { class: 'pp-note crop-size' });
    var grid = h('div', { class: 'crop-margins' }, SIDES.map(function (sd) {
      var i = h('input', { class: 'inp num', type: 'number', min: 0, step: unit === 'in' ? 0.05 : 1, inputmode: 'decimal', 'data-side': sd }); // i18n-ignore
      i.addEventListener('change', function () { fromFields(); });
      i.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); fromFields(); K.apply(); } else if (e.key === 'Escape') { e.preventDefault(); K.cancel(); } e.stopPropagation(); });
      fields[sd] = i;
      return h('label', { class: 'crop-m' }, h('span', { class: 'pp-label' }, t('pdf.crop.' + sd)), i);
    }));
    function fromFields() {
      var vs = G.size(); if (!vs) return;
      var m = {}; SIDES.forEach(function (sd) { m[sd] = M.fromUnit(parseFloat(fields[sd].value) || 0, unit); });
      G.setRect(M.fromMargins(m, vs.w, vs.h));
    }
    var units = seg([['mm', 'mm'], ['in', 'in'], ['pt', 'pt']], unit, function (v) { unit = v; U.store.set('cropUnit', v); paint(); }, t('pdf.crop.unit'));
    b.appendChild(section(t('pdf.crop.sec_margins'), [h('div', { class: 'crop-unit' }, h('span', { class: 'pp-label' }, t('pdf.crop.unit')), units), grid, size,
      h('div', { class: 'btn-row' }, btn(t('pdf.crop.auto'), 'sparkle', function () { K.autoBox(); }, 'wide'))]));

    // pages
    var scopes = [['page', U.esc(t('pdf.crop.scope_page'))], ['all', U.esc(t('pdf.crop.scope_all'))]];
    if (K.state.sel.length > 1) scopes.push(['selected', U.esc(t('pdf.crop.scope_sel', { n: K.state.sel.length }))]);
    var other = h('div', { class: 'crop-other' }, Kit.row(t('pdf.crop.other'), select([['box', t('pdf.crop.other_box')], ['margins', t('pdf.crop.other_margins')], ['auto', t('pdf.crop.other_auto')]], K.state.other, function (v) { K.state.other = v; })));
    function showOther() { other.hidden = K.state.scope === 'page' || E.state.pages.length < 2; }
    b.appendChild(section(t('pdf.crop.sec_pages'), [seg(scopes, K.state.scope, function (v) { K.state.scope = v; showOther(); }, t('pdf.crop.scope_aria')), other]));
    showOther();

    var apply = btn(t('pdf.crop.apply'), 'crop', function () { K.apply(); }, 'primary', t('pdf.crop.apply_key'));
    apply.classList.add('crop-apply');
    var reset = btn(t('pdf.crop.reset'), 'undo', function () { A.resetCrop(K.idsFor(K.state.scope)); }, 'crop-reset');
    b.appendChild(section(null, [h('div', { class: 'btn-row' }, apply, btn(t('menu.cancel'), 'close', function () { K.cancel(); }, 'crop-cancel', t('pdf.crop.cancel_key')), reset),
      note(t('pdf.crop.note')), h('div', { class: 'btn-row' }, btn(t('pdf.crop.open_redact'), 'redact', function () { A.setTool('redact'); }))]));

    function paint() {
      var r = G.rect(), vs = G.size();
      SIDES.forEach(function (sd) { fields[sd].disabled = !r; fields[sd].step = unit === 'in' ? 0.05 : 1; });
      apply.disabled = !r;
      reset.disabled = !K.idsFor(K.state.scope).some(function (id) { var q = E.pageById(id); return q && q.crop; });
      if (!r) { size.textContent = ''; return; }
      var m = M.margins(r, vs.w, vs.h);
      SIDES.forEach(function (sd) { if (document.activeElement !== fields[sd]) fields[sd].value = fmt(Math.max(0, m[sd])); });
      size.textContent = t('pdf.crop.size', { w: fmt(r.w), h: fmt(r.h), unit: unit });
    }
    G.onChange(paint);
    Kit.onRefresh(function () { if (A.tool === 'crop') K.sync(); paint(); });
  }

  K.ui = { open: G.open, close: G.close, isOpen: G.isOpen, build: build };
})();
