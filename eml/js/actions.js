/* Slop EML: the actions the buttons, the menus and the commands share: open, print, convert to PDF,
 * combine, open in Slop PDF, and converting attachments (Convert…, Save as PDF, all as PDF: eml/js/att-convert.js, loaded
 * on first use, so the converter costs nothing until then). Classic script;
 * exposes window.EmlActions. Each one works on the message on screen (EmlApp.current()). */
(function () {
  'use strict';
  const A = (window.EmlActions = {});
  const app = () => window.EmlApp;
  const t = (k, v) => (window.SlopI18n ? window.SlopI18n.t(k, v) : k);
  const toast = (msg, ms, action) => window.SlopUI.toast(msg, ms, action);

  /** Open messages… (Ctrl+O, the Open buttons): a source of the one intake (main.js). */
  A.pick = () => window.SlopIntake.pick({ to: 'eml', accept: '.eml,.mbox,.mbx,message/rfc822,application/mbox' });

  /** Print: the message's headers and body in a print window, with print styles only (no toolbar, no tabs). The window
   *  holds the same policy as the preview (no scripts, no network), so the mail cannot run or load anything. */
  A.print = function () {
    const doc = app().current();
    if (!doc) return;
    const w = window.open('', '_blank');
    if (!w) { toast(t('eml.toast.popups'), 6000); return; }
    const html = window.EmlFrame.printable(doc.msg, doc.summary, doc.view);
    w.document.open();
    w.document.write(html);
    w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) { toast(t('eml.toast.print_failed'), 5000); } }, 250);
  };

  /** Convert to PDF: the Export dialog with PDF chosen, for this message (or the ticked ones). */
  A.convertPdf = function () {
    if (!app().current() && !app().checkedDocs().length) return;
    window.EmlExport.dialog({ format: 'pdf' });
  };
  /** The PDF of one message, downloaded (the options of the dialog). */
  A.savePdf = (doc, withAttachments, append) => window.EmlExport.run('pdf', [doc], { attachments: withAttachments !== false, append: !!append });
  /** Combine: the ticked messages (or all shown), oldest first, into one PDF with a contents page. */
  A.combine = function () {
    const docs = window.EmlExport.scope('checked');
    if (docs.length < 2) { window.EmlExport.dialog({ format: 'pdf', scope: 'all' }); return null; }
    return window.EmlExport.run('pdf', docs, { attachments: true });
  };
  /** Open in Slop PDF: the PDF of the ticked messages (two or more) or of this one, put in Slop Drive and opened there. */
  A.openInPdf = function () {
    const picked = app().checkedDocs();
    const docs = picked.length > 1 ? picked : window.EmlExport.scope('current');
    if (!docs.length) { toast(t('eml.toast.open_first')); return null; }
    return window.EmlExport.toApp('pdf', 'pdf', docs, { attachments: true });
  };

  // ---- Attachments through File convert (the Convert dialog and the catalog; eml/js/att-convert.js) ----
  const conv = () => import('./att-convert.js');
  const B = () => window.EmlBatch;
  const hasAtts = (d) => d.msg.attachments.length > 0;
  /** The attachments chosen with the side panel's check boxes (indexes, in order); none chosen means all. */
  A.attSel = (doc) => (doc && doc.attSel ? [...doc.attSel].filter((i) => doc.msg.attachments[i]).sort((a, b) => a - b) : []);
  A.pickAtt = function (doc, i, on) {
    if (!doc.attSel) doc.attSel = new Set();
    if (on) doc.attSel.add(i); else doc.attSel.delete(i);
    if (window.EmlSide) window.EmlSide.render();
  };
  /** What an attachment action works on: two or more ticked messages (every attachment), else the open message (its
   *  chosen attachments, or all), else every message shown. sel: Map doc -> indexes. */
  A.attScope = function () {
    const picked = app().checkedDocs().filter(hasAtts), cur = app().current();
    if (picked.length > 1 || (picked.length && !cur)) return { docs: picked, sel: null };
    if (cur && hasAtts(cur)) return { docs: [cur], sel: new Map([[cur, A.attSel(cur)]]) };
    return { docs: app().visible().filter(hasAtts), sel: null };
  };
  const failed = (e) => toast(t('eml.conv.failed', { error: (e && e.message) || t('eml.err.unknown') }), 6000);
  /** The Convert dialog with these attachments (default: attScope()). Resolves the dialog's controller. */
  A.convertAtts = async function (docs, sel, o) {
    if (!docs) ({ docs, sel } = A.attScope());
    if (!docs.length) { toast(t('eml.conv.none')); return null; }
    try { const ctl = (await conv()).open(docs, sel, o); await ctl.ready; return ctl; } catch (e) { failed(e); return null; }
  };
  A.convertAtt = (doc, i) => A.convertAtts([doc], new Map([[doc, [i]]]));
  /** One attachment as a PDF, downloaded ("photo.png" -> "photo.pdf"). */
  A.attPdf = async function (doc, i) {
    const a = doc.msg.attachments[i];
    if (!a) return null;
    toast(t('eml.conv.making_one', { name: a.name }), 60000);
    try {
      const f = await (await conv()).pdfOf(a, B().safeName(a.name, 'attachment'));
      window.SlopUI.download(f.blob, f.name);
      toast(t('eml.toast.saved', { name: f.name }));
      return f;
    } catch (e) {
      if (e && e.message === 'no-pdf') toast(t('eml.conv.cannot', { files: '“' + a.name + '”' }), 6000); else failed(e);
      return null;
    }
  };
  /** Every chosen attachment that can become a PDF: one PDF, or a ZIP of them; the toast names the ones that could not. */
  A.attsPdf = async function (docs, sel) {
    if (!docs) ({ docs, sel } = A.attScope());
    if (!docs.length) { toast(t('eml.conv.none')); return null; }
    toast(t('eml.conv.making'), 60000);
    try {
      const r = await (await conv()).allPdf(docs, sel);
      const skipped = r.skipped.map((n) => '“' + n + '”').join(', ');
      if (!r.blob) { toast(t('eml.conv.cannot', { files: skipped }), 8000); return r; }
      window.SlopUI.download(r.blob, r.name);
      toast(t('eml.toast.saved', { name: r.name }) + (skipped ? ' ' + t('eml.conv.skipped', { files: skipped }) : ''), skipped ? 9000 : 3000);
      return r;
    } catch (e) { failed(e); return null; }
  };

  // Convert… in the header (shared/convert/provided.js): the attachments an action here would take, else the open message.
  addEventListener('slop:convert-files', (e) => e.detail.provide(async () => {
    const { docs, sel } = A.attScope();
    if (docs.length) return (await conv()).entries(docs, sel).map((x) => ({ name: x.name, blob: new Blob([x.att.bytes], { type: B().typeOf(x.att.name, x.att.type) }) }));
    const d = app().current();
    return d ? [{ name: /\.eml$/i.test(d.name) ? B().safeName(d.name, 'message.eml') : B().stems([d])[0] + '.eml', blob: new Blob([d.bytes], { type: 'message/rfc822' }) }] : null;
  }));
})();
