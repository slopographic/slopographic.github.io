/* Slop PDF — All pages: the text in the areas, page by page (an invoice number, a total, a column at the same place on
   every page). Each page's text items (pdf.js getTextContent, the words of an OCR layer too) whose centre is in one of its
   areas, line by line (core/bulk-math.js lines). The panel shows them in a table with Copy (tab-separated, ready for a
   spreadsheet) and Download CSV. A page with no text there (a scan without OCR) shows a dash. Loaded on demand
   (<template id="pdf-bulk">). Classic script. */
(function () {
  'use strict';
  var SP = window.SP, U = SP.util, E = SP.engine, A = SP.app, K = SP.bulk, B = window.SlopPdfBulk, P = SP.panels, h = U.h, t = U.t;
  var reading = null;   // { done, total, stop } while the pages are read

  /** The text in the areas of pages ids: resolves [[page number, text]] (null when stopped). */
  K.readText = async function (ids, onStep) {
    var rows = [];
    for (var k = 0; k < ids.length; k++) {
      if (onStep && onStep(k, ids.length)) return null;
      var p = E.pageById(ids[k]), f = p && E.fileOfPage(p), rects = p ? K.rectsOf(p) : [], text = '';
      if (p && f && !p.blank && rects.length) {
        var tc = await (await f.doc.getPage(p.i + 1)).getTextContent(), g = E.geom(p), R = E.rotation(p);
        var items = tc.items.filter(function (it) { return typeof it.str === 'string'; }).map(function (it) {
          var m = it.transform; return { str: it.str, x: m[4], y: m[5], w: it.width || 0, h: Math.hypot(m[2], m[3]) || 10 };
        });
        text = rects.map(function (r) { return B.lines(items, B.toUser(r, g, R)); }).filter(Boolean).join('\n');
      }
      if (p) rows.push([E.indexOf(p.id) + 1, text]);
    }
    return rows;
  };
  /** Reads the text of the pages of the choice into the panel (state.text). */
  K.copyText = async function () {
    if (reading) return null;
    var ids = K.targets().concat(K.state.verb === 'copy' && K.state.src ? [K.state.src] : []);
    ids.sort(function (a, b) { return E.indexOf(a) - E.indexOf(b); });
    reading = { done: 0, total: ids.length, stop: false };
    K.changed();
    try {
      var rows = await K.readText(ids, function (d, n) { reading.done = d; reading.total = n; K.changed(); return reading.stop; });
      if (rows) K.state.text = rows;
      return rows;
    } finally { reading = null; K.changed(); if (P.rebuild && A.tool === 'bulk') P.rebuild(); }
  };
  K.reading = function () { return reading; };
  K.stopReading = function () { if (reading) reading.stop = true; };

  /** The table's rows as tab-separated text with a heading row (one line per page: its lines joined by spaces). */
  K.textTSV = function (rows) {
    return [[t('pdf.bulk.col_page'), t('pdf.bulk.col_text')]].concat(rows).map(function (r) { return r[0] + '\t' + String(r[1]).replace(/\s*\n\s*/g, ' '); }).join('\n');
  };
  /** The panel's section with the text read: the table, Copy, Download CSV and Close. */
  K.textSection = function (Kit) {
    var rows = K.state.text; if (!rows) return null;
    var table = h('table', { class: 'bulk-text' }, h('thead', null, h('tr', null, h('th', null, t('pdf.bulk.col_page')), h('th', null, t('pdf.bulk.col_text')))),
      h('tbody', null, rows.map(function (r) { return h('tr', null, h('td', null, String(r[0])), h('td', null, r[1] || '—')); })));
    var copy = Kit.btn(t('ui.copy'), 'copy', function () {
      var text = K.textTSV(rows), ok = function () { SlopUI.toast(t('ui.copied')); };
      var fail = function () { var sel = window.getSelection(), rg = document.createRange(); rg.selectNodeContents(table); sel.removeAllRanges(); sel.addRange(rg); SlopUI.toast(t('pdf.bulk.copy_select')); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fail); else fail();
    }, 'bulk-copy');
    var csv = Kit.btn(t('pdf.bulk.csv'), 'download', function () {
      U.download(B.csv([[t('pdf.bulk.col_page'), t('pdf.bulk.col_text')]].concat(rows)), A._.outName ? A._.outName('text', 'csv') : 'text.csv', 'text/csv'); // i18n-ignore: a file name
    }, 'bulk-csv');
    var close = Kit.btn(t('pdf.bulk.close'), 'close', function () { K.state.text = null; if (P.rebuild) P.rebuild(); });
    var found = rows.filter(function (r) { return r[1]; }).length;
    return Kit.section(t('pdf.bulk.sec_text'), [Kit.note(t('pdf.bulk.text_found', { n: found, total: rows.length })), h('div', { class: 'bulk-text-wrap' }, table),
      h('div', { class: 'btn-row' }, copy, csv, close)]);
  };
})();
