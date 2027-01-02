/* Slop PDF — form fields filled on the page: in page view, with the Forms tool or the select tool, every field of the
   page's form (io/forms.js) gets a control over its box: a text box, a check box, a radio button or a list. The page's
   raster still draws the answer (annotationStorage); a control shows its own text only while it has focus. Typing,
   ticking or choosing commits the same step as the Forms panel's row (E.setFormValue, one undo step per field while
   typing), and the panel's "Show on page" (A.showField) goes to the field and focuses it. Each control is named by the
   field's tooltip (/TU), else its name. Drawn in the page's sheet layer (unrotated page space, turned with the page).
   Classic script, loaded after view-pages.js. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, Ed = SP.editor, S = Ed._, h = U.h;
  var layerEl = null, drawn = '', want = null, reading = new WeakSet(); // drawn: the key the controls were made for; want: a field to focus once drawn

  /** Whether the page view takes clicks on fields: the Forms tool, or the select tool. */
  function on() { var A = SP.app; return !!A && A.mode === 'page' && (A.tool === 'forms' || Ed.tool === 'select'); }
  /** The opened file whose form a page shows, and its fields (null until they are read). */
  function formOf(p) { var f = p && p.f && E.files.get(E.formRoot(p.f)); return f ? { f: f, fields: f.fields } : null; }
  function valueOf(f, fld) { var v = E.state.forms[f.id] || {}; return Object.prototype.hasOwnProperty.call(v, fld.name) ? v[fld.name] : fld.value; }

  /** One control over widget w of field fld. */
  function control(f, fld, w, p, z) {
    var g = E.geom(p), r = w.rect, x0 = Math.min(r[0], r[2]) - g.x0, y0 = g.H - (Math.max(r[1], r[3]) - g.y0), ww = Math.abs(r[2] - r[0]), hh = Math.abs(r[3] - r[1]);
    var set = function (v) { E.setFormValue(f, fld, v); }, el, cur = valueOf(f, fld), name = fld.label || fld.name;
    if (fld.type === 'checkbox' || fld.type === 'radiobutton') {
      var radio = fld.type === 'radiobutton', opt = w.option || w.exportValue;
      el = h('button', { type: 'button', class: 'pf-field pf-mark', role: radio ? 'radio' : 'checkbox', 'aria-label': radio ? name + ': ' + opt : name });
      el.addEventListener('click', function () { set(radio ? opt : !valueOf(f, fld)); });
    } else if (fld.type === 'combobox' || fld.type === 'listbox') {
      el = h('select', { class: 'pf-field pf-text', 'aria-label': name });
      [['', '—']].concat(fld.options || []).forEach(function (o) { el.appendChild(h('option', { value: o[0] }, o[1] || o[0])); });
      el.addEventListener('change', function () { set(el.value); });
    } else {
      el = h(fld.multiline ? 'textarea' : 'input', { class: 'pf-field pf-text', 'aria-label': name, spellcheck: 'false' });
      if (!fld.multiline) el.type = fld.password ? 'password' : 'text';
      if (fld.maxLen) el.maxLength = fld.maxLen;
      el.addEventListener('input', function () { set(el.value); });
      el.style.fontSize = Math.max(8, Math.min(hh * 0.62, 14)) * z + 'px';
    }
    el.setAttribute('data-field', fld.name); el.setAttribute('data-wid', w.id); el.title = name;
    if (fld.readOnly) el.disabled = true;
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); }); // the field's, not the page's tools
    el.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') el.blur(); });
    el.style.left = x0 * z + 'px'; el.style.top = y0 * z + 'px'; el.style.width = ww * z + 'px'; el.style.height = hh * z + 'px';
    show(el, f, fld, w, cur);
    return el;
  }
  /** Puts the answer now into a control (not the one being typed in). */
  function show(el, f, fld, w, v) {
    if (el === document.activeElement && el.classList.contains('pf-text')) return;
    if (fld.type === 'checkbox') el.setAttribute('aria-checked', String(!!v));
    else if (fld.type === 'radiobutton') el.setAttribute('aria-checked', String(v === (w.option || w.exportValue)));
    else el.value = v == null ? '' : String(v);
  }
  function paintFields() {
    var p = Ed.page(), s = p && S.slots.get(p.id), m = on() && formOf(p);
    if (!m || !s) { if (layerEl) { layerEl.remove(); drawn = ''; } return; }
    if (m.fields === undefined) { // read once (a file with no form has none at once), then drawn
      if (!reading.has(m.f)) { reading.add(m.f); E.loadFields(m.f).then(function () { if (Ed.pid === p.id) paintFields(); }); }
      return;
    }
    var mine = (m.fields || []).filter(function (fld) { return fld.widgets.some(function (w) { return w.page === p.i && w.rect; }); });
    if (!mine.length) { if (layerEl) { layerEl.remove(); drawn = ''; } return; }
    if (!layerEl) layerEl = h('div', { class: 'pf-layer', role: 'group', 'aria-label': U.t('pdf.tool.forms.on_page') });
    if (layerEl.parentNode !== s.layer) { s.layer.appendChild(layerEl); drawn = ''; }
    var key = p.id + '@' + Ed.zoom + ':' + m.f.id;
    if (key !== drawn) {
      layerEl.replaceChildren();
      mine.forEach(function (fld) { fld.widgets.forEach(function (w) { if (w.page === p.i && w.rect) layerEl.appendChild(control(m.f, fld, w, p, Ed.zoom)); }); });
      drawn = key;
    } else {
      U.$$('.pf-field', layerEl).forEach(function (el) {
        var fld = mine.filter(function (x) { return x.name === el.getAttribute('data-field'); })[0], w = fld && fld.widgets.filter(function (x) { return x.id === el.getAttribute('data-wid'); })[0];
        if (fld && w) show(el, m.f, fld, w, valueOf(m.f, fld));
      });
    }
    if (want && want.pid === p.id) { var el = layerEl.querySelector('[data-field="' + CSS.escape(want.name) + '"]'); if (el) { want = null; el.focus(); } }
  }
  var paint = Ed.paint;
  Ed.paint = function () { var r = paint.apply(this, arguments); paintFields(); return r; };
  E.on('change', function () { if (layerEl && layerEl.isConnected) paintFields(); });

  /** "Show on page" (the Forms panel): the page of the field's first widget, in page view, the field focused. */
  SP.app.showField = function (f, fld) {
    var p = E.state.pages.filter(function (x) { return x.f && E.formRoot(x.f) === f.id && x.i === fld.page; })[0];
    if (!p) return false;
    want = { pid: p.id, name: fld.name };
    if (SP.app.mode !== 'page' || Ed.pid !== p.id) SP.app.openPage(p.id, true); else Ed.paint();
    paintFields();
    return true;
  };
  Ed.paintFields = paintFields;
})();
