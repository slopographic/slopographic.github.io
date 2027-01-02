/* Slop Unzip: many files out of an archive (or a new ZIP's list): into a folder on this computer, keeping the archive's
 * folders (the File System Access API, Chrome and Edge: each file streamed straight to the disk, so a 10 GB archive
 * needs no 10 GB of memory), as downloads one after another, or as one ZIP (a ZIP's entries copied as they are, without
 * unpacking). Each runs as a busy job with its progress and Stop (util.busy). A file already in the folder is replaced,
 * kept beside the new one ("name (2).txt") or skipped, as the panel's setting says. Classic script; sets
 * window.SlopUnzip.extract.
 *   canFolder()   run(doc, nodes)   the panel's main button: a folder where the browser can, else downloads
 *   toFolder(doc, nodes, { conflict })   downloads(doc, nodes)   zip(doc, nodes) */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {}), K = U.kinds, { t, words, busy, note } = U.util;
  const toast = (m) => g.SlopUI.toast(m), S = () => U.save, P = () => U.preview;
  const canFolder = () => typeof g.showDirectoryPicker === 'function';   // compat-ok: feature-detected; without it the files download
  const fileCount = (list) => list.filter((x) => !x.dir).length;
  const stopped = (e) => { if (e && e.code === 'abort') { note(t('unzip.note.stopped')); return true; } return false; };

  /** Every planned file's bytes as a stream, in archive order (one pass for a RAR or 7z), with a password asked once. */
  async function eachStream(doc, list, signal, fn) {
    const files = list.filter((x) => !x.dir);
    if (doc.kind === 'pack') { for (const x of files) { if (signal.aborted) throw U.bytes.fail('abort'); await fn(x, x.node.entry.file.stream()); } return; }
    const left = new Map(files.map((x) => [x.node.entry, x]));
    await P().withPass(doc, () => doc.archive.each([...left.keys()].sort((a, b) => a.i - b.i), async (e, s) => {
      if (signal.aborted) throw U.bytes.fail('abort');
      const x = left.get(e);
      try { await fn(x, s); } catch (err) { if (err && !err.file) err.file = x.node.name; throw err; }   // the error names its file
      left.delete(e);
    }, { signal }));
  }

  async function exists(dir, name) { try { await dir.getFileHandle(name); return true; } catch (e) { return false; } }
  async function freeName(dir, name) {
    const dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
    for (let k = 2; ; k++) { const n = base + ' (' + k + ')' + ext; if (!(await exists(dir, n))) return n; }
  }
  async function toFolder(doc, nodes, { conflict = 'keep' } = {}) {
    const list = S().plan(doc, nodes);
    if (!list.length) return 0;
    let root;
    try { root = await g.showDirectoryPicker({ id: 'slop-unzip', mode: 'readwrite' }); }   // compat-ok: only called when canFolder()
    catch (e) { if (e && e.name !== 'AbortError') toast(words(e)); return 0; }
    try {
      return await busy.run(t('unzip.x.writing'), async (signal, report) => {
        const top = S().wraps(doc, nodes) ? await root.getDirectoryHandle(S().stem(doc.title), { create: true }) : root;
        const dirs = new Map([['', top]]);
        const dirFor = async (parts) => {
          let key = '', d = top;
          for (const p of parts) { key += '/' + p; if (!dirs.has(key)) dirs.set(key, await d.getDirectoryHandle(p, { create: true })); d = dirs.get(key); }
          return d;
        };
        for (const x of list.filter((y) => y.dir)) await dirFor(x.rel.split('/'));
        const total = fileCount(list);
        let done = 0, skipped = 0;
        await eachStream(doc, list, signal, async (x, s) => {
          report(done, total, t('unzip.x.writing_n', { i: done + 1, n: total, name: x.node.name }));
          const parts = x.rel.split('/'), dir = await dirFor(parts.slice(0, -1));
          let name = parts[parts.length - 1];
          if (conflict !== 'replace' && (await exists(dir, name))) {
            if (conflict === 'skip') { skipped++; await s.cancel(); done++; return; }
            name = await freeName(dir, name);
          }
          const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
          try { await s.pipeTo(w, { signal }); } catch (e) { try { await w.abort(); } catch (err) { /* already closed */ } throw e; }
          done++;
        });
        note(skipped ? t('unzip.x.done_skipped', { n: done - skipped, skipped, folder: top.name }) : t('unzip.x.done', { n: done, folder: top.name }));
        return done;
      });
    } catch (e) { if (!stopped(e)) toast(words(e)); return 0; }
  }

  function askMany(n) {
    return new Promise((res) => {
      let pick = null;
      g.SlopUI.dialog({ title: t('unzip.x.many_title', { n }), body: t('unzip.x.many_body', { n }),
        buttons: [{ label: t('menu.cancel') }, { label: t('unzip.x.as_zip'), act: () => { pick = 'zip'; } }, { label: t('unzip.x.each', { n }), primary: true, act: () => { pick = 'each'; } }],
        onClose: () => res(pick) });
    });
  }
  async function downloads(doc, nodes) {
    const list = S().plan(doc, nodes).filter((x) => !x.dir);
    if (!list.length) return 0;
    if (list.length === 1) { await S().download(doc, list[0].node); return 1; }
    const how = list.length > 3 ? await askMany(list.length) : 'each';
    if (how === 'zip') return zip(doc, nodes);
    if (how !== 'each') return 0;
    try {
      return await busy.run(t('unzip.x.downloading'), async (signal, report) => {
        let done = 0;
        await eachStream(doc, list, signal, async (x, s) => {
          report(done, list.length, t('unzip.x.downloading_n', { i: done + 1, n: list.length, name: x.node.name }));
          g.SlopUI.download(await P().collect(s, { signal, type: K.of(x.node.name).mime }), x.node.name);
          done++;
          await new Promise((r) => setTimeout(r, 250));   // browsers drop downloads that come too close together
        });
        note(t('unzip.x.downloaded', { n: done }));
        return done;
      });
    } catch (e) { if (!stopped(e)) toast(words(e)); return 0; }
  }

  /** The ZIP's name: the archive's for everything, the folder's for one folder, else "<archive> (N files)". */
  function zipName(doc, nodes, n) {
    const stem = S().stem(doc.title);
    if (nodes.length === 1 && nodes[0] === doc.root) return stem + '.zip';
    if (nodes.length === 1 && nodes[0].dir) return nodes[0].name + '.zip';
    if (nodes.length === 1) return nodes[0].name + '.zip';
    return t('unzip.x.zip_name', { name: stem, n }) + '.zip';
  }
  async function zip(doc, nodes) {
    const list = S().plan(doc, nodes);
    if (!fileCount(list)) return 0;
    try {
      return await busy.run(t('unzip.x.zipping'), async (signal, report) => {
        const w = U.zipWrite.create(), total = fileCount(list);
        let done = 0;
        for (const x of list.filter((y) => y.dir)) await w.add({ name: x.rel + '/', dir: true, time: x.node.time });
        const raw = doc.kind === 'archive' ? doc.archive.raw : null;
        await eachStream(doc, list, signal, async (x, s) => {
          report(done, total, t('unzip.x.zipping_n', { i: done + 1, n: total, name: x.node.name }));
          const copy = raw ? await raw(x.node.entry) : null;
          if (copy) { await s.cancel(); await w.add({ name: x.rel, raw: copy, time: x.node.time }); }
          else await w.add({ name: x.rel, data: await P().collect(s, { signal }), time: x.node.time || Date.now(), compress: 'auto', signal });
          done++;
        });
        const name = zipName(doc, nodes, total);
        g.SlopUI.download(w.finish(), name);
        note(t('unzip.x.zipped', { n: done, name }));
        return done;
      });
    } catch (e) { if (!stopped(e)) toast(words(e)); return 0; }
  }
  async function run(doc, nodes, o = {}) { return canFolder() ? toFolder(doc, nodes, o) : downloads(doc, nodes); }
  U.extract = { canFolder, run, toFolder, downloads, zip, eachStream, zipName };
})(window);
