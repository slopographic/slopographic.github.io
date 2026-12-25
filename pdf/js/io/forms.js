/* Slop PDF — AcroForm support: listing fields (pdf.js), live preview via annotationStorage, filling/flattening (pdf-lib). */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine;

  /* -------------------------------------------------------------- forms */
  E.loadFields = async function (f) {
    if (f.fields !== undefined) return f.fields;
    var list = [];
    try {
      var objs = await f.doc.getFieldObjects();
      if (objs) Object.keys(objs).forEach(function (name) {
        var ws = (objs[name] || []).filter(function (w) { return w && w.type && w.id; });
        if (!ws.length) return;
        var type = ws[0].type;
        if (type === 'button' || type === 'signature') return;
        var fld = { name: name, type: type, widgets: ws.map(function (w) { return { id: w.id, exportValue: w.exportValues, value: w.value, page: w.page, rect: w.rect || null }; }), readOnly: ws[0].editable === false, page: ws[0].page };
        fld.label = name.split('.').pop(); // the last part of its name, until tooltips() finds its /TU
        if (type === 'radiobutton') {
          fld.options = ws.map(function (w) { return w.exportValues; });
          var on = ws.filter(function (w) { return w.value && w.value !== 'Off' && w.value === w.exportValues; })[0]; // i18n-ignore: PDF names / font names / producer, not UI
          fld.value = on ? on.exportValues : (ws[0].value && ws[0].value !== 'Off' ? ws[0].value : ''); // i18n-ignore: PDF names / font names / producer, not UI
        } else if (type === 'checkbox') {
          fld.value = !!(ws[0].value && ws[0].value !== 'Off'); // i18n-ignore: PDF names / font names / producer, not UI
        } else if (type === 'combobox' || type === 'listbox') {
          fld.options = (ws[0].items || []).map(function (it) { return [it.exportValue, it.displayValue]; });
          fld.value = Array.isArray(ws[0].value) ? (ws[0].value[0] || '') : (ws[0].value || '');
        } else {
          fld.value = ws[0].value == null ? '' : String(ws[0].value);
          fld.multiline = !!ws[0].multiline;
          // the field's /MaxLen (a ZIP code, a comb field of boxes): the panel takes no more, and pdf-lib would refuse it
          if (ws[0].charLimit > 0) fld.maxLen = ws[0].charLimit;
          fld.password = !!ws[0].password;
        }
        list.push(fld);
      });
    } catch (e) { console.warn('Slop PDF: could not read form fields', e); }
    await tooltips(f, list);
    await fromWriter(f, list);
    f.fields = list;
    return list;
  };
  /* A field's tooltip (/TU) is its name for people. pdf.js leaves it out of getFieldObjects; a widget's annotation data
     has it as alternativeText when the widget's own dictionary holds it, so the pages that hold fields are asked once. */
  async function tooltips(f, list) {
    var pages = {}; list.forEach(function (fld) { if (fld.page >= 0) pages[fld.page] = 1; });
    var tips = {};
    for (var n in pages) {
      try {
        (await (await f.doc.getPage(+n + 1)).getAnnotations()).forEach(function (a) { if (a.alternativeText) tips[a.id] = String(a.alternativeText).trim(); });
      } catch (e) { console.warn('Slop PDF: could not read field tooltips', e); }
    }
    list.forEach(function (fld) { var w = fld.widgets.filter(function (x) { return tips[x.id]; })[0]; if (w) { fld.label = tips[w.id]; fld.tip = true; } });
  }
  /* What pdf.js does not give, from one pdf-lib read of the file: the tooltip of a field whose widgets are its kids (the
     /TU is on the field, which pdf.js does not look at), and the labels of radio groups with an /Opt array (pdf-lib,
     Acrobat), whose widgets' on-states are "0", "1", …: getOptions() gives them in widget order, which fillForm selects. */
  async function fromWriter(f, list) {
    var radios = list.filter(function (x) { return x.type === 'radiobutton'; }), untipped = list.filter(function (x) { return !x.tip; });
    radios.forEach(function (fld) { fld.widgets.forEach(function (w) { w.option = w.exportValue; }); });
    if (!radios.length && !untipped.length) return;
    try {
      var L = window.PDFLib || (E.pdflib ? await E.pdflib() : null); if (!L) return;
      var form = (await L.PDFDocument.load(f.bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false })).getForm();
      untipped.forEach(function (fld) {
        var tu; try { tu = form.getField(fld.name).acroField.dict.lookup(L.PDFName.of('TU')); } catch (e) { return; }
        var s = tu && tu.decodeText ? String(tu.decodeText()).trim() : '';
        if (s) fld.label = s;
      });
      radios.forEach(function (fld) {
        var opts; try { opts = form.getRadioGroup(fld.name).getOptions(); } catch (e) { return; }
        if (!opts || opts.length !== fld.widgets.length) return;
        var cur = fld.widgets.filter(function (w) { return w.exportValue === fld.value; })[0];
        fld.widgets.forEach(function (w, k) { w.option = opts[k]; });
        fld.options = opts.slice();
        fld.value = cur ? cur.option : '';
      });
    } catch (e) { console.warn('Slop PDF: could not read form field names', e); }
  }
  /** The opened file a file id was derived from (an edit of a page's text, a picture or a layer makes a derived copy,
   * editor/text-strip.js): the answers of a form are kept under it, so the copy's fields show the same answers. */
  E.formRoot = function (fid) { var f = E.files.get(fid); while (f && f.derived && E.files.get(f.derived.from)) f = E.files.get(f.derived.from); return f ? f.id : fid; };
  /** One answer of file f's form (fld: a field of E.loadFields), one undo step per field while typing (the Forms panel and
   * the fields on the page, editor/form-layer.js). */
  E.setFormValue = function (f, fld, val) {
    E.commit(U.t('pdf.tool.forms.undo_fill', { name: fld.label || fld.name }), function (st) { st.forms[f.id] = Object.assign({}, st.forms[f.id] || {}); st.forms[f.id][fld.name] = val; }, 'form:' + f.id + ':' + fld.name);
  };
  E.formKey = function (fid) { var v = E.state.forms[E.formRoot(fid)]; return v && Object.keys(v).length ? JSON.stringify(v) : ''; };
  E.syncStorage = function (f) {
    if (!f.fields || !f.fields.length) return;
    var vals = E.state.forms[E.formRoot(f.id)] || {}, st = f.doc.annotationStorage;
    f.fields.forEach(function (fld) {
      var has = Object.prototype.hasOwnProperty.call(vals, fld.name), v = has ? vals[fld.name] : fld.value;
      fld.widgets.forEach(function (w) {
        if (fld.type === 'checkbox') st.setValue(w.id, { value: !!v });
        else if (fld.type === 'radiobutton') st.setValue(w.id, { value: v === (w.option || w.exportValue) });
        else if (fld.type === 'listbox') st.setValue(w.id, { value: v ? [v] : [] });
        else st.setValue(w.id, { value: v == null ? '' : String(v) });
      });
    });
  };
  E.fillForm = function (src, vals, flatten) {
    var L = PDFLib, form;
    try { form = src.getForm(); } catch (e) { return; }
    var fields = form.getFields(); if (!fields.length) return;
    Object.keys(vals || {}).forEach(function (name) {
      var v = vals[name];
      try {
        var fld = form.getField(name);
        if (fld instanceof L.PDFTextField) {
          var s = E.sanitize(String(v == null ? '' : v), 'Helvetica'), max = fld.getMaxLength(); // i18n-ignore: PDF names / font names / producer, not UI
          if (max != null && s.length > max) s = s.slice(0, max); // longer than its /MaxLen: setText would throw and keep nothing
          if (s) fld.setText(s); else fld.setText(undefined);
        }
        else if (fld instanceof L.PDFCheckBox) { if (v) fld.check(); else fld.uncheck(); }
        else if (fld instanceof L.PDFRadioGroup) { if (v && v !== 'Off') fld.select(String(v)); else fld.clear(); } // i18n-ignore: PDF names / font names / producer, not UI
        else if (fld instanceof L.PDFDropdown || fld instanceof L.PDFOptionList) { if (v) fld.select(String(v)); else fld.clear(); }
      } catch (e) { console.warn('Slop PDF: could not set field', name, e); }
    });
    try { form.updateFieldAppearances(); } catch (e) { console.warn('Slop PDF: field appearance update failed', e); }
    if (flatten) { try { form.flatten({ updateFieldAppearances: false }); } catch (e) { console.warn('Slop PDF: flatten failed', e); } }
  };
})();
