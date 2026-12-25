/* SlopVector — ui: Object ▸ Image Trace… (also the picture's right-click menu and Ctrl+K). The dialog: a preset (Logo,
   Line art, Icon, Photo: Slop Trace's), how many colours (a colour preset), detail, smoothing and the specks to drop,
   whether the paths replace the picture, and a preview of the trace that follows each change (traced off the main
   thread by io/trace.js; a newer change cancels the trace going). Trace puts the result in the document as one group of
   even-odd paths, one undo step. UI.traceDialog(img?) → the dialog, or null when no picture is selected. */
(function () {
  'use strict';
  var SV = window.SV, UI = SV.ui = SV.ui || {}, $ = UI._p = UI._p || {}, t = SV.t;
  var PRESETS = ['logo', 'lineart', 'icon', 'photo'];

  UI.traceDialog = function (img) {
    img = img || SV.trace.target();
    if (!img) { UI.toast(t('vector.trace.select_picture')); return null; }
    var pixels = null, last = null, stale = true, timer = 0;
    var preview = $.h('div', { class: 'sv-trace-preview', id: 'svTracePreview', role: 'img', 'aria-label': t('vector.trace.preview') });
    var note = $.h('p', { class: 'sui-p sv-trace-note', id: 'svTraceNote', 'aria-live': 'polite' });
    var f = $.form([
      { id: 'tpreset', label: t('vector.trace.preset'), type: 'select', value: 'logo', options: PRESETS.map(function (p) { return [p, t('vector.trace.preset_' + p)]; }), onChange: presetChanged },
      { id: 'tcolors', label: t('vector.trace.colors'), value: 6, min: 2, max: 16, step: 1, onChange: later },
      { id: 'tdetail', label: t('vector.trace.detail'), value: 6, min: 1, max: 10, step: 1, onChange: later },
      { id: 'tsmooth', label: t('vector.trace.smoothing'), value: 2, min: 0, max: 10, step: 1, onChange: later },
      { id: 'tspeckle', label: t('vector.trace.speckle'), value: 6, min: 0, max: 500, step: 1, unit: 'px', onChange: later },
      { id: 'treplace', type: 'checkbox', label: t('vector.trace.replace'), value: false },
    ]);
    f.el.append(preview, note);
    /** The settings: the preset's, with the fields on top (colours only for a colour preset). */
    function opts() {
      var p = f.val('tpreset'), base = window.SlopTrace.PRESETS[p] || {};
      var o = { detail: f.val('tdetail'), smoothing: f.val('tsmooth'), speckle: f.val('tspeckle') };
      if (base.mode === 'color') o.colors = f.val('tcolors');
      return SV.trace.options(p, o);
    }
    function presetChanged(v) {
      var P = window.SlopTrace && window.SlopTrace.PRESETS[v];
      if (P) {
        f.refs.tdetail.value = P.detail; f.refs.tsmooth.value = P.smoothing; f.refs.tspeckle.value = P.speckle;
        if (P.colors) f.refs.tcolors.value = P.colors;
        f.refs.tcolors.disabled = P.mode !== 'color';
      }
      later();
    }
    function later() { stale = true; clearTimeout(timer); timer = setTimeout(draw, 200); }
    function draw() {
      if (!pixels) return Promise.resolve(null);
      note.textContent = t('vector.trace.working');
      clearTimeout(timer); stale = false;
      return SV.trace.run(pixels, opts()).then(function (r) {
        last = r;
        preview.innerHTML = '';
        preview.appendChild($.h('img', { alt: '', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg) }));
        note.textContent = t('vector.trace.stats', { n: r.layers.length, paths: r.stats.paths });
        return r;
      }, function (e) { if (!e || !e.cancelled) note.textContent = (e && e.message) || t('vector.trace.failed'); return null; });
    }
    var d = $.dialog({
      title: t('vector.act.object_trace').replace(/…$/, ''), body: f.el, cls: 'sv-trace-dlg',
      buttons: [{ label: t('menu.cancel') }, { label: t('vector.trace.ok'), primary: true, onClick: function () {
        var go = last && !stale ? Promise.resolve(last) : draw();
        return go.then(function (r) {
          if (!r || !r.layers.length) { UI.toast(t('vector.trace.nothing')); return false; }
          SV.trace.apply(img, r, pixels, f.val('treplace'));
          UI.toast(t('vector.trace.done', { n: r.layers.length }));
          return true;
        });
      } }],
    });
    note.textContent = t('vector.trace.working');
    SV.trace.load().then(function () { return SV.trace.pixels(img); }).then(function (px) {
      pixels = px;
      presetChanged('logo');
      return draw();
    }).catch(function (e) { note.textContent = (e && e.message) || t('vector.trace.failed'); });
    UI.traceState = { dialog: d, form: f, ready: function () { return !!last; } };
    return d;
  };
})();
