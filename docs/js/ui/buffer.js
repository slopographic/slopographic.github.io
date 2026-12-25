/* Slop Docs — ui/buffer: the shared copy-and-drop buffer (window.SlopBuffer, see shared/buffer/). Copy to buffer puts the
 * selected text as text/html (headings, lists and marks kept, ui/clip-html.js) and text/plain. Paste (when the buffer is newer than the
 * last copy made in this document, and the system clipboard holds no other text) and drop insert it at the caret. Adds SlopDocs.A.copyToBuffer and A.pasteBuffer.
 * Classic script; reads SlopBuffer only. */
(function () {
  'use strict';
  const S = window.SlopDocs, A = S.A;
  const SB = window.SlopBuffer;
  const O = () => window.SlopDocEngine.O;
  let lastCopyT = 0;

  const toast = (m) => { if (window.SlopUI) SlopUI.toast(m); };
  /** Copy to buffer: the selection as HTML and as plain text (paragraphs joined by line breaks, as Docs copies them). */
  A.copyToBuffer = function () {
    const sel = S.sel;
    if (!sel || O().collapsed(sel) || !SB) { toast(S.t('docs.buf.select_first')); return; }
    const html = S.clipHtml.write(S.doc.blocks, sel, S.doc.lists), text = O().textBetween(S.doc.blocks, sel);
    SB.put({ kind: 'text', formats: { 'text/html': html, 'text/plain': text }, source: 'docs' })
      .then(() => toast(S.t('docs.buf.copied')), () => toast(S.t('docs.buf.failed')));
  };

  /** Buffer HTML in at the caret as one edit (ui/clip-html.js); HTML with no text pastes nothing. */
  const insertRich = (html) => S.clipHtml.insert(S.clipHtml.read(html));

  const norm = (s) => String(s || '').replace(/\r\n?/g, '\n').replace(/\s+$/, '');
  /** Paste: the buffer when it is newer than this document's last copy, and the system clipboard (clip, the paste event's
   * clipboardData) holds no other text. The buffer is kept across reloads, so text copied since in another app or page
   * must win: the clipboard still holds the buffer's own copy only when its text is the buffer's text/plain.
   * Returns true when it handled the paste. */
  A.pasteBuffer = function (clip) {
    const rec = SB && SB.get();
    if (!rec || rec.t <= lastCopyT) return false;
    const sys = clip ? norm(clip.getData('text/plain')) : '';
    if (sys && sys !== norm(SB.plainFor ? SB.plainFor(rec) : '')) return false;
    const c = SB.choose(rec, ['text/html', 'text/plain']);
    if (!c) return false;
    if (c.type === 'text/plain') A.paste(c.data);
    else insertRich(c.data);
    return true;
  };

  /** Our own copy events count as copies too, so the buffer never beats a newer Ctrl+C made in this document. */
  document.addEventListener('copy', () => { lastCopyT = Date.now(); }, true);
  document.addEventListener('cut', () => { lastCopyT = Date.now(); }, true);

  if (SB) {
    SB.bindDrop(document.body, (rec) => {
      const c = SB.choose(rec, ['text/html', 'text/plain']);
      if (!c) return;
      if (c.type === 'text/plain') A.paste(c.data); else insertRich(c.data);
    });
    SB.tray(document.body);
  }
})();
