/* Slop PDF for the assistant: the same area on many pages (the All pages tool, pdf/js/bulk/). One command: an area in
   points from the top-left of a page as it is shown lands on every page asked (kept to its edges on a page of another
   size, core/bulk-math.js place), and one action runs there as one undo step: erase (the text and pictures inside leave the
   file, what is left is covered), cover, redact (marks for Apply redactions), copy (the annotations in the area of the
   first page to the others) or text (read the text in the area of each page). Loaded on demand with the other assistant
   commands (ui/commands.js SlopCmd.prepare), after ai-pages.js. Classic script. */
(function () {
  'use strict';
  var SP = window.SP, E = SP.engine, X = SP.aiPdf, K = SP.bulk;
  var ACTIONS = ['erase', 'cover', 'redact', 'copy', 'text'];
  var DOC = 'Do one thing to the same area of many pages (a running header, a footer, a logo, a page number, a stamp). The area is given on one page in points from its top-left as shown; other pages get it at the same place, kept to the nearer edges when they differ in size. erase: the text and pictures inside are removed from the file and what is left is covered; cover: a box in the colour around it; redact: redaction marks (apply them with the Redact tool); copy: the annotations whose centre is in the area on that page are copied to the other pages; text: reads the text in the area of each page. One undo step.'; // i18n-ignore: the assistant's commands, their docs and replies are API
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  var from = X.list.length;   // ai-commands.js has registered the list before this file runs: this command registers itself
  X.add('area_on_pages', 'Same area on many pages', [ // i18n-ignore: the assistant's commands, their docs and replies are API
    { name: 'action', type: 'enum', values: ACTIONS, required: true, description: 'what to do in the area of each page' }, // i18n-ignore: the assistant's commands, their docs and replies are API
    Object.assign({}, X.PAGE, { description: 'the page the area is given on (1 = first); the page on screen, else page 1, when empty' }), // i18n-ignore: the assistant's commands, their docs and replies are API
    X.Num('x', 'left edge of the area, points from the page\'s left as shown', 0, 14400, { required: true }), X.Num('y', 'top edge, points from the page\'s top as shown', 0, 14400, { required: true }), // i18n-ignore: the assistant's commands, their docs and replies are API
    X.Num('width', 'width in points', 1, 14400, { required: true }), X.Num('height', 'height in points', 1, 14400, { required: true }), // i18n-ignore: the assistant's commands, their docs and replies are API
    X.PAGES, { name: 'skip_first', type: 'boolean', default: false, description: 'leave the first page out (a title page)' }, // i18n-ignore: the assistant's commands, their docs and replies are API
    { name: 'skip_empty', type: 'boolean', default: false, description: 'leave out pages that show nothing in the area' }, // i18n-ignore: the assistant's commands, their docs and replies are API
    { name: 'fill', type: 'color', description: 'cover: the box colour; empty: the colour around the area' } // i18n-ignore: the assistant's commands, their docs and replies are API
  ], async function (a) {
    var t = X.page(a.page), vs = E.viewSize(t.p), C = window.SlopPdfCrop;
    if (a.x >= vs.w || a.y >= vs.h) throw new Error('The area starts off page ' + (t.i + 1) + ' (' + Math.round(vs.w) + ' × ' + Math.round(vs.h) + ' pt)'); // i18n-ignore: the assistant's commands, their docs and replies are API
    await K.load();
    var s = K.state;
    K.clear();
    s.src = t.p.id; s.areas = [{ id: 'ai', r: C.clamp({ x: a.x, y: a.y, w: a.width, h: a.height }, vs.w, vs.h, 1) }]; s.sel = null;
    s.scope = a.pages && a.pages.length ? 'range' : 'all'; s.range = (a.pages || []).join(', '); s.skipFirst = !!a.skip_first; s.skipEmpty = !!a.skip_empty;
    if (a.action === 'text') {
      s.verb = 'erase';
      var rows = await K.readText(K.targets());
      K.clear();
      return rows.map(function (r) { return 'Page ' + r[0] + ': ' + (r[1] ? r[1].replace(/\n/g, ' / ') : '(no text)'); }).join('\n') || 'No pages.'; // i18n-ignore: the assistant's commands, their docs and replies are API
    }
    s.verb = a.action; s.fill = a.fill || 'auto';
    var n = await K.apply();
    if (n > 0) return { erase: 'Erased', cover: 'Covered', redact: 'Marked for redaction', copy: 'Copied to' }[a.action] + ' the area on ' + plural(n, 'page') + '.' + (a.action === 'redact' ? ' Apply them with the Redact tool to remove the content for good.' : ''); // i18n-ignore: the assistant's commands, their docs and replies are API
    K.clear();
    return a.action === 'copy' ? 'Nothing to copy: no annotation has its centre in that area of page ' + (t.i + 1) + '.' : 'Nothing was changed (no page in the choice had anything there).'; // i18n-ignore: the assistant's commands, their docs and replies are API
  }, { description: DOC });
  window.SlopCmd.register(X.list.slice(from));
})();
