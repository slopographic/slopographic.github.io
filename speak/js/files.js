/* Slop Speak: the text of a file that comes in (through shared/intake, the one way in: Open a file…, a drop on the text,
 * Slop Drive, another app's Open in…). Text and Markdown, SRT and WebVTT subtitles and web pages are read here (their
 * marks, timings and tags left out: core/textfile.js); a Word document through the suite's zip reader
 * (shared/office/zip.js); a PDF through File convert's pdf.js loader and Slop Compare's line joiner. Nothing leaves the
 * device. Classic script: SlopSpeak.files.
 *   ACCEPT                     the intake's rules (types, exts, noun)
 *   read(file) → Promise<{ text, kind, name }>   a plain reason (Error) when the file has nothing to read */
(function (g) {
  'use strict';
  const R = (g.SlopSpeak = g.SlopSpeak || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const ROOT = new URL('../../', (document.currentScript && document.currentScript.src) || g.location.href).href;
  const MAX = 50 * 1024 * 1024;
  const ACCEPT = {
    types: ['text/plain', 'text/markdown', 'text/x-markdown', 'application/x-subrip', 'text/vtt', 'text/html', 'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    exts: ['.txt', '.text', '.md', '.markdown', '.srt', '.vtt', '.html', '.htm', '.docx', '.pdf'],
    noun: 'speak.app.noun',
  };

  /** Text in UTF-8, or UTF-16 when the file starts with its byte-order mark. */
  async function textOf(file) {
    const b = new Uint8Array(await file.arrayBuffer());
    const enc = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8';
    return new TextDecoder(enc).decode(b);
  }
  async function docx(file) {
    const Z = await import(new URL('shared/office/zip.js', ROOT).href);
    let files;
    try { files = await Z.readZip(file); } catch (e) { throw new Error(t('speak.err.docx', { name: file.name })); }
    const xml = Z.readText(files, 'word/document.xml');
    if (!xml) throw new Error(t('speak.err.docx', { name: file.name }));
    return R.textfile.fromDocx(xml);
  }
  async function pdf(file) {
    const [P, L] = await Promise.all([import(new URL('convert/js/core/pdf-raster.js', ROOT).href), import(new URL('diff/js/core/pdftext.js', ROOT).href)]);
    const doc = await P.openPdf(new Uint8Array(await file.arrayBuffer()));
    const pages = [];
    try {
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        pages.push(L.linesOf((await page.getTextContent()).items));
        page.cleanup();
      }
    } finally { if (doc.destroy) doc.destroy(); }
    return R.textfile.fromPdf(pages);
  }

  async function read(file) {
    const T = R.textfile, kind = T.kindOf(file.name, file.type);
    if (!kind) throw new Error(t('speak.err.kind', { name: file.name }));
    if (file.size > MAX) throw new Error(t('speak.err.big', { name: file.name }));
    let text;
    if (kind === 'docx') text = await docx(file);
    else if (kind === 'pdf') text = await pdf(file);
    else {
      const raw = await textOf(file);
      text = kind === 'markdown' ? T.fromMarkdown(raw) : kind === 'subtitles' ? T.fromSubtitles(raw) : kind === 'html' ? T.fromHtml(raw) : T.clean(raw);
    }
    if (!/[\p{L}\p{N}]/u.test(text || '')) throw new Error(t(kind === 'pdf' ? 'speak.err.pdf_empty' : 'speak.err.empty', { name: file.name }));
    return { text, kind, name: file.name };
  }

  R.files = { ACCEPT, read };
})(window);
