/* Slop PDF — links added in the editor (annotations of type 'link': cx, cy, w, h in page space as the other boxes, and
   either url or pid, the page it goes to by page id) written as PDF link annotations (/Subtype /Link, no border): /A /URI
   for a web or mail address, /Dest [page /Fit] for a page of this document, resolved once every page is in the output so
   it stays right when the pages are reordered (a link to a page left out is dropped). Only http, https and mailto
   addresses are kept (safeUrl): javascript: and the like are refused. Classic script (window.SlopPdfLinks, and
   SP.engine.linkAnnot); works in Node too (tests/node/pdf-links.test.mjs). */
(function (root) {
  'use strict';
  var K = {};
  /** A safe address for a link, or null: http(s) and mailto only; "www.…" and "name@host" get their scheme. */
  K.safeUrl = function (s) {
    s = String(s == null ? '' : s).trim();
    if (!s || /\s/.test(s)) return null;
    if (/^www\./i.test(s)) s = 'https://' + s;
    else if (/^[^:/?#@]+@[^:/?#@]+\.[^:/?#@]+$/.test(s)) s = 'mailto:' + s;
    var m = /^([a-z][a-z0-9+.-]*):/i.exec(s);
    if (!m) return null;
    var sch = m[1].toLowerCase();
    if (sch === 'mailto') return /^mailto:[^@\s]+@[^@\s]+$/i.test(s) ? s : null;
    if (sch !== 'http' && sch !== 'https') return null;
    return /^https?:\/\/[^/\s?#]+/i.test(s) ? s : null;
  };
  /** Writes link a on page (pdf-lib) of out. g: the page geometry (E.geom); refOf(pid): an output page's ref, or null.
   * True when it was written. */
  K.write = function (L, out, page, a, g, refOf) {
    var N = function (k) { return L.PDFName.of(k); }, ctx = out.context, url = a.url ? K.safeUrl(a.url) : null, to = !url && a.pid ? refOf(a.pid) : null;
    if (!url && !to) return false;
    var xc = g.x0 + a.cx, yc = g.y0 + g.H - a.cy;
    var d = ctx.obj({ Type: 'Annot', Subtype: 'Link' }); // i18n-ignore: PDF names / font names / producer, not UI
    d.set(N('Rect'), ctx.obj([xc - a.w / 2, yc - a.h / 2, xc + a.w / 2, yc + a.h / 2])); // i18n-ignore: PDF names / font names / producer, not UI
    d.set(N('Border'), ctx.obj([0, 0, 0])); // i18n-ignore: PDF names / font names / producer, not UI
    d.set(N('F'), L.PDFNumber.of(4)); // print
    if (url) d.set(N('A'), ctx.obj({ S: 'URI', URI: L.PDFString.of(url) }));
    else d.set(N('Dest'), ctx.obj([to, N('Fit')])); // i18n-ignore: PDF names / font names / producer, not UI
    page.node.addAnnot(ctx.register(d));
    return true;
  };
  root.SlopPdfLinks = K;
  if (root.SP && root.SP.engine) root.SP.engine.linkAnnot = function (out, page, a, g, refOf) { return K.write(root.PDFLib, out, page, a, g, refOf); };
  if (typeof module === 'object' && module.exports) module.exports = K;
})(typeof window !== 'undefined' ? window : globalThis);
