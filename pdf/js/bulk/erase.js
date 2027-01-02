/* Slop PDF — All pages: Erase, in the file. The derived copy (editor/text-strip.js X.edit, kind 'area', page: false: one
   copy of a file for every page of it at once) has, on each page named, the text whose glyphs centre in one of its boxes
   taken out of the content stream (core/content-strip.js with box targets; a scan's invisible words too) and every page
   object wholly inside a box deleted (pictures, placed artwork and vector groups: core/content-objs.js, content-move.js
   remove). Everything else stays byte for byte; the copy is checked with pdf.js (every page named still draws).
     edit: { kind: 'area', page: false, pages: [{ i, boxes: [[x0, y0, x1, y1]] (PDF user space) }] }
   In the later group (not on demand), so a saved session's edit log can make the copy again on replay (io/edit-log.js).
   What still shows in an area afterwards is covered by bulk/ops.js. Classic script. */
(function () {
  'use strict';
  var SP = window.SP, S = SP.editor._, X = S.strip, B = window.SlopPdfBulk;
  var Lx = window.SlopPdfLex, St = window.SlopPdfStrip, Ob = window.SlopPdfObjs, Mv = window.SlopPdfMove, Res = window.SlopPdfRes, Fonts = window.SlopPdfFonts, Forms = window.SlopPdfForms;
  var MAX_OBJECTS = 400;   // objects taken off one page at most (each is found again on the rewritten content)

  /** The content text without the page objects that lie wholly inside one of the boxes. */
  function dropObjects(doc, page, text, boxes) {
    var mb = page.getMediaBox(), frame = [mb.x, mb.y, mb.x + mb.width, mb.y + mb.height];
    for (var n = 0; n < MAX_OBJECTS; n++) {
      var ops = Lx.lex(text), list = Ob.objects(text, ops, S.objInfo(doc, page.node.Resources()), { page: frame });
      var o = list.filter(function (x) { return x.box && boxes.some(function (b) { return B.within(x.box, b, 0.5); }); })[0];
      var next = o ? Mv.remove(text, ops, o) : null;
      if (next == null || next === text) break;
      text = next;
    }
    return text;
  }
  /** Page i of doc without what is inside its boxes; whether it changed. A page that cannot be read stays as it is. */
  async function erasePage(doc, i, boxes) {
    try {
      var page = doc.getPage(i), c = Res.contentOf(doc, page), text = c.text;
      await Fonts.ready(doc, page.node.Resources());
      var res = Res.of(doc, page.node.Resources()), r = St.strip(text, res.fonts, boxes.map(function (b) { return { box: b }; }), res, { invisible: true });
      if (r) { Forms.put(doc, page, r); text = r.text; }
      text = dropObjects(doc, page, text, boxes);
      if (text === c.text) return false;
      X.putContent(doc, i, c.refs, text);
      return true;
    } catch (e) {
      console.warn('Slop PDF: page ' + (i + 1) + ' could not be erased; it is covered instead', e);
      return false;
    }
  }
  X.kinds.area = {
    derive: async function (f, i, edit) {
      var doc = await X.load(f.bytes), any = false;
      for (var k = 0; k < edit.pages.length; k++) if (await erasePage(doc, edit.pages[k].i, edit.pages[k].boxes)) any = true;
      return any ? doc.save({ useObjectStreams: true }) : null;
    },
    /** The copy has every page, and each page named still draws (its operators read to the end). */
    verify: async function (f, made, i, edit) {
      if (made.doc.numPages !== f.doc.numPages) return false;
      for (var k = 0; k < edit.pages.length; k++) {
        var ol = await (await made.doc.getPage(edit.pages[k].i + 1)).getOperatorList();
        if (!ol || !ol.fnArray) return false;
      }
      return true;
    }
  };
})();
