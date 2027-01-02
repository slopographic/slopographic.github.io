/* SlopVector — io: Image Trace, a placed picture to vector paths with the site's one tracer (shared/trace, SlopTrace,
   the core Slop Trace uses too). The tracer's files sit in <template id="svTraceParts"> on the page and load on first
   use (a script with src, or the same script inline in the offline copy). The picture's pixels are read at its own size
   (at most MAX on the long side), traced off the main thread (SlopTrace.worker()), and each layer of the result becomes
   one even-odd filled path, placed with the picture's own position, size and transform. SV.trace:
     load() → Promise                      the tracer, once
     options(preset, over) → opts          a preset (logo, lineart, icon, photo) with the dialog's changes on top
     pixels(img) → Promise<ImageData>      the picture's pixels
     run(img, opts) → Promise<result>      SlopTrace's result (a newer run cancels the one going: e.cancelled)
     group(img, result, size) → a group of paths, in document coordinates ({ width, height }: the pixels traced)
     apply(img, result, size, replace)     the group above the picture (or in its place), selected, one undo step */
(function () {
  'use strict';
  var G = window.SVGeom, SV = window.SV, S = SV.state;
  var T = SV.trace = {}, MAX = 3200, loading = null, worker = null;

  T.load = function () {
    if (window.SlopTrace && window.SlopTrace.run && window.SlopTrace.worker) return Promise.resolve(window.SlopTrace);
    if (loading) return loading;
    var tpl = document.getElementById('svTraceParts'), parts = tpl ? Array.prototype.slice.call(tpl.content.querySelectorAll('script')) : [];
    loading = parts.reduce(function (p, s) {
      return p.then(function () {
        return new Promise(function (res, rej) {
          var el = document.createElement('script');
          if (s.getAttribute('src')) { el.src = new URL(s.getAttribute('src'), document.baseURI).href; el.onload = function () { res(); }; el.onerror = function () { rej(new Error(SV.t('vector.trace.load_failed'))); }; }
          else { el.textContent = s.textContent; }
          document.head.appendChild(el);
          if (!el.src) res();
        });
      });
    }, Promise.resolve()).then(function () {
      if (!window.SlopTrace || !window.SlopTrace.run) throw new Error(SV.t('vector.trace.load_failed'));
      return window.SlopTrace;
    }, function (e) { loading = null; throw e; });
    return loading;
  };
  T.options = function (preset, over) {
    var P = window.SlopTrace.PRESETS;
    return window.SlopTrace.normalize(Object.assign({}, P[preset] || P.logo, over || {}));
  };
  T.pixels = function (img) {
    var href = (S.doc.assets && S.doc.assets[img.asset]) || img.href;
    return new Promise(function (res, rej) {
      if (!href) { rej(new Error(SV.t('vector.trace.no_picture'))); return; }
      var im = new Image();
      im.onload = function () {
        var w = im.naturalWidth || img.w, h = im.naturalHeight || img.h, f = Math.min(1, MAX / Math.max(w, h, 1));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * f)); c.height = Math.max(1, Math.round(h * f));
        var x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, c.width, c.height);
        try { res(x.getImageData(0, 0, c.width, c.height)); } catch (e) { rej(new Error(SV.t('vector.trace.no_picture'))); }
      };
      im.onerror = function () { rej(new Error(SV.t('vector.trace.no_picture'))); };
      im.src = href;
    });
  };
  T.run = function (img, opts) {
    return T.load().then(function (ST) {
      if (!worker || worker.img !== img) { if (worker) worker.tr.close(); worker = { tr: ST.worker(), img: img }; }
      return worker.tr.run(img, opts);
    });
  };
  T.group = function (img, r, size) {
    var M = G.mul(img.m || G.I(), [img.w / size.width, 0, 0, img.h / size.height, img.x, img.y]);
    var paths = r.layers.filter(function (L) { return L.d; }).map(function (L) {
      return SV.mk.path(G.transformSubs(G.parseD(L.d), M), { fill: L.fill, stroke: null, rule: 'evenodd' });
    });
    return SV.mk.group(paths, SV.t('vector.trace.group_name'));
  };
  T.apply = function (img, r, size, replace) {
    var grp = T.group(img, r, size), f = SV.find(img.id);
    if (!f || !grp.children.length) return null;
    f.arr.splice(f.idx + 1, 0, grp);
    if (replace) SV.removeObj(img.id);
    SV.select([grp.id]);
    SV.commit('image trace');
    return grp;
  };
  /** The one picture selected (a picture inside a selected group too), or null. */
  T.target = function () {
    if (S.sel.length !== 1) return null;
    var o = SV.getObj(S.sel[0]);
    if (o && o.type === 'image') return o;
    var leaves = o ? SV.leaves(o).filter(function (l) { return l.type === 'image'; }) : [];
    return leaves.length === 1 ? leaves[0] : null;
  };
})();
