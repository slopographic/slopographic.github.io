/* Slop Text: files in and out. In, one way only (shared/intake, spec 'text'): Open…, a drop on the text box or the page,
 * Slop Drive, ?drive=, the sample. A text file is read as UTF-8, UTF-16 (with its mark, or found from its zero bytes) or,
 * when it is not valid UTF-8, Windows-1252, so an old file's å and é come out right; a file that holds binary data is
 * refused with the reason. With text in the box the intake asks: add the file at the end, or replace the text (one undo
 * step either way); several files are joined with an empty line between them. A file sent to the other side (Compare)
 * fills the second box. Out: Copy text (the main button, Ctrl+Enter), Download (.txt, or the file's own name), Save to
 * Slop Drive… and Open in… (SlopOuttake, the one builder). TX.io = { register, read, sample, copy, download, saveToDrive,
 * openInItems, blob, fileName }. Classic script. */
(function (g) {
  'use strict';
  const TX = (g.TX = g.TX || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const MAX = 20 * 1024 * 1024;
  const EXTS = ['.txt', '.text', '.md', '.markdown', '.csv', '.tsv', '.json', '.xml', '.html', '.htm', '.srt', '.vtt', '.log', '.yaml', '.yml', '.ini', '.cfg',
    '.conf', '.toml', '.tex', '.rst', '.adoc', '.org', '.js', '.mjs', '.ts', '.css', '.py', '.sql', '.sh', '.bat', '.ps1', '.properties', '.po', '.strings'];
  const TYPES = /^text\/|json|xml|javascript|ecmascript|x-sh|x-python|yaml|toml|csv|markdown|subrip|x-tex/;
  const extOf = (n) => (/\.[^./]+$/.exec(String(n || '').toLowerCase()) || [''])[0];
  const isText = (f) => TYPES.test(f.type || '') || EXTS.includes(extOf(f.name)) || (!f.type && !extOf(f.name));

  /** The text of a file's bytes: UTF-8 (a BOM taken off), UTF-16 LE or BE, or Windows-1252 for an old 8-bit file. */
  function decode(bytes, name) {
    let b = bytes, enc = 'utf-8';
    if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) b = b.subarray(3);
    else if (b[0] === 0xff && b[1] === 0xfe) { enc = 'utf-16le'; b = b.subarray(2); } else if (b[0] === 0xfe && b[1] === 0xff) { enc = 'utf-16be'; b = b.subarray(2); }
    if (enc === 'utf-8') {
      const n = Math.min(b.length, 8192);
      let even = 0, odd = 0;
      for (let i = 0; i < n; i++) if (b[i] === 0) { if (i % 2) odd++; else even++; }
      if (odd > n / 5 && even < n / 50) enc = 'utf-16le';
      else if (even > n / 5 && odd < n / 50) enc = 'utf-16be';
      else if (even + odd) throw new Error(t('text.io.binary', { name }));
    }
    if (enc !== 'utf-8') return new TextDecoder(enc).decode(b);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); }
  }
  async function read(file) { return decode(new Uint8Array(await file.arrayBuffer()), file.name || ''); }

  async function take(files, ctx) {
    const texts = [];
    for (const f of files) texts.push((await read(f)).replace(/\r\n?/g, '\n'));
    const text = texts.join('\n\n'), first = files[0] && files[0].name ? files[0].name : '';
    if (ctx.data && ctx.data.side === 'other') { await TX.compare.setOther(text); return files.map((f) => f.name); }
    const E = TX.editor, cur = E.get();
    if (ctx.mode === 'add' && cur) {
      const sep = /\n\n$/.test(cur) ? '' : /\n$/.test(cur) ? '\n' : '\n\n';
      E.write(cur.length, cur.length, sep + text, t('text.io.added', { name: first }), { select: true });
    } else {
      E.set(text, t('text.io.opened', { name: first }));
      TX.state.setName(files.length === 1 ? first : '');
    }
    return files.map((f) => f.name);
  }
  function register() {
    g.SlopIntake.register({
      id: 'text',
      accept: (f) => (!isText(f) ? t('text.io.not_text', { name: f.name || '' }) : f.size > MAX ? t('text.io.too_big', { name: f.name || '', size: '20 MB' }) : true),
      pickAccept: 'text/*,application/json,' + EXTS.join(','),
      driveAccept: ['text/*', 'application/json', 'application/xml', 'application/javascript'],
      hasOpen: (batch) => !(batch && batch.data && batch.data.side === 'other') && !!TX.editor.get().trim(),
      openName: () => TX.state.name() || t('text.io.your_text'),
      labels: { get add() { return t('text.io.add_end'); }, get new() { return t('text.io.replace'); } },
      processAll: take,
    });
  }
  /** The sample: a short text with a list to sort and lines in other scripts (assets/samples, works offline). */
  const sample = () => g.SlopIntake.sample(() => g.SlopSamples.asset('text-sample.txt', 'Sample text.txt', 'text/plain').then((f) => [f]), { to: 'text', mode: 'new' }); // i18n-ignore: a file name

  /** The name to save as: the file's own, else "Text.txt" in the page's language. */
  function fileName() {
    const n = TX.state.name();
    if (n) return /\.[^.]+$/.test(n) ? n : n + '.txt';
    return t('text.io.file_name') + '.txt';
  }
  const blob = () => new Blob([TX.editor.get()], { type: 'text/plain;charset=utf-8' });
  async function copy() {
    const text = TX.editor.get();
    if (!text) { g.SlopUI.toast(t('text.done.no_text')); return false; }
    try { await navigator.clipboard.writeText(text); g.SlopUI.toast(t('text.out.copied')); return true; } catch (e) {
      // no clipboard (a page that is not focused, an old browser): the text is selected for Ctrl+C instead
      TX.editor.select(0, text.length); g.SlopUI.toast(t('text.out.copy_failed')); return false;
    }
  }
  function download() { const n = fileName(); g.SlopUI.download(blob(), n); return n; }
  async function saveToDrive() {
    const name = fileName();
    try {
      const id = await g.SlopHub.put(blob(), { name, from: 'text' });
      g.SlopUI.toast(t('text.out.saved', { name }));
      return { id, name };
    } catch (e) { g.SlopUI.toast(t('text.out.save_failed', { why: e.message })); return null; }
  }
  function openInItems() {
    if (!TX.editor.get() || !g.SlopOuttake) return [];
    return g.SlopOuttake.items({ get: blob, name: fileName(), type: 'text/plain', from: 'text', folder: true });
  }
  TX.io = { register, read, decode, sample, copy, download, saveToDrive, openInItems, blob, fileName, isText };
})(window);
