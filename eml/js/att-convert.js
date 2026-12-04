/* Slop EML: converting attachments with File convert, the site's one converter. ES module, loaded on the first convert
 * action (eml/js/actions.js), so nothing of the converter loads when the viewer opens. No converter of its own: the
 * Convert dialog is shared/convert/dialog.js (SlopConvert.open), and "as PDF" runs the catalog's conversion that makes a
 * PDF of the file's kind (convert/js/core/catalog.js, through the dialog's pdfMaker or the route File convert finds).
 *   entries(docs, sel)        [{ doc, index, att, name, path }]: the attachments of these messages (sel: a doc's chosen
 *                             indexes, or all); name is unique across all of them, path is "<message>/<name>" for several
 *   open(docs, sel, o)        the Convert dialog with those files (o.target: a conversion id to start on)
 *   pdfOf(att)                Promise<{ name, blob }>: one attachment as a PDF ("photo.png" -> "photo.pdf"); throws when
 *                             the catalog cannot make a PDF of it
 *   allPdf(docs, sel)         Promise<{ blob, name, made: [names], skipped: [names] } | null>: every attachment that can
 *                             become a PDF, converted; one PDF as it is, more in one ZIP (a folder per message for several) */
import { open as openDialog, pdfMaker } from '../../shared/convert/dialog.js';
import { detectKind } from '../../convert/js/core/detect.js';
import { groupsFor, targetFor } from '../../convert/js/ui/targets.js';
import { runGroups } from '../../convert/js/ui/run.js';
import { valuesOf } from '../../convert/js/ui/file-opts.js';

const B = () => window.EmlBatch;
const stemOf = (name) => String(name).replace(/\.[^.]+$/, '') || 'attachment';

/** The attachments of these messages, in order, with names that stay apart across messages. */
export function entries(docs, sel) {
  const list = [];
  docs.forEach((doc) => {
    const want = sel && sel.get ? sel.get(doc) : null;
    doc.msg.attachments.forEach((att, index) => { if (!want || !want.length || want.includes(index)) list.push({ doc, index, att }); });
  });
  const flat = B().uniqueNames(list.map((e) => e.att.name), 'attachment');
  const docsUsed = [...new Set(list.map((e) => e.doc))], folders = B().stems(docsUsed), many = docsUsed.length > 1;
  const inDoc = new Map(docsUsed.map((d, i) => [d, B().uniqueNames(list.filter((e) => e.doc === d).map((e) => e.att.name), 'attachment')]));
  const seen = new Map();
  list.forEach((e, i) => {
    const k = seen.get(e.doc) || 0;
    seen.set(e.doc, k + 1);
    e.name = flat[i];
    e.path = (many ? folders[docsUsed.indexOf(e.doc)] + '/' : '') + inDoc.get(e.doc)[k];
  });
  return list;
}

const fileOf = (e) => new File([e.att.bytes], e.name, { type: B().typeOf(e.att.name, e.att.type) });

/** The Convert dialog with these attachments (the person picks the format of each, or of all). */
export function open(docs, sel, o = {}) {
  const files = entries(docs, sel).map(fileOf);
  return openDialog({ files, ask: false, ...(o.target ? { target: o.target } : {}) });
}

/** The conversion (or route) that makes a PDF of this kind, or '' (a PDF needs none). */
export function pdfTarget(kind) {
  if (!B().PDF_KINDS.includes(kind)) return '';
  return pdfMaker(kind) || targetFor(kind, 'pdf') || '';
}

/** One attachment as a PDF, named after it. */
export async function pdfOf(att, name = att.name) {
  // the same rule as the side panel's Save as PDF (EmlBatch.pdfKind, by name and type): a .bin that happens to be
  // plain bytes is not turned into a text PDF
  if (!B().pdfKind(name, att.type) && !B().pdfKind(att.name, att.type)) throw new Error('no-pdf');
  const file = new File([att.bytes], name, { type: B().typeOf(att.name, att.type) });
  const kind = detectKind(name, file.type, (att.bytes.subarray ? att.bytes : new Uint8Array(att.bytes)).subarray(0, 512));
  const target = pdfTarget(kind);
  if (!target) throw new Error('no-pdf');
  const item = { id: 1, name, file, kind, target, opts: {} };
  const res = await runGroups(groupsFor([item]), (conv, it) => valuesOf(it, conv));
  if (res.errors.length) throw new Error(res.errors[0].message);
  const out = res.outputs.find((o) => !o.mid && /\.pdf$/i.test(o.name)) || res.outputs[0];
  if (!out) throw new Error('no-pdf');
  return { name: B().safeName(stemOf(name) + '.pdf', 'attachment.pdf'), blob: new Blob([out.blob], { type: 'application/pdf' }) };
}

/** Every attachment that can become a PDF; the rest are named in skipped (a PDF attachment, a sound, an archive…). */
export async function allPdf(docs, sel) {
  const list = entries(docs, sel), made = [], skipped = [], files = [];
  for (const e of list) {
    try {
      const pdf = await pdfOf(e.att, e.name);
      const dir = e.path.slice(0, e.path.lastIndexOf('/') + 1);
      files.push({ dir, base: stemOf(e.path.slice(dir.length)) + '.pdf', blob: pdf.blob, time: e.doc.time || Date.now() });
      made.push(e.name);
    } catch (err) {
      if (err && err.message !== 'no-pdf') console.warn('Slop EML: could not make a PDF of', e.name, err);
      skipped.push(e.name);
    }
  }
  if (!files.length) return { blob: null, name: '', made, skipped };
  // the PDF names come from the attachments' stems, so "a.png" and "a.docx" would both be "a.pdf": kept apart here
  const byDir = new Map();
  for (const f of files) { if (!byDir.has(f.dir)) byDir.set(f.dir, []); byDir.get(f.dir).push(f); }
  for (const [dir, fs] of byDir) B().uniqueNames(fs.map((f) => f.base), 'attachment.pdf').forEach((n, k) => { fs[k].name = dir + n; });
  if (files.length === 1) return { blob: files[0].blob, name: files[0].name.split('/').pop(), made, skipped };
  const docsUsed = [...new Set(list.map((e) => e.doc))];
  const stem = docsUsed.length === 1 ? B().safeName(String(docsUsed[0].name || 'message').replace(/\.eml$/i, ''), 'message') : docsUsed.length + ' messages';
  const zipEntries = [];
  for (let i = 0; i < files.length; i++) zipEntries.push({ name: files[i].name, data: new Uint8Array(await files[i].blob.arrayBuffer()), time: files[i].time });
  return { blob: await window.SlopZip.zip(zipEntries), name: stem + ' attachments PDF.zip', made, skipped };
}
