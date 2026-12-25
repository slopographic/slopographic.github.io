/* Slop Unzip: what the buttons, menus, keys and commands do, in one place (the panel, the tree's menu, Ctrl+K and the
 * assistant call these): open archives, add files to the new ZIP, take files out of it (with Undo), make it, extract,
 * read the names again in another encoding, close a tab. Classic script; sets window.SlopUnzip.actions. */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {}), D = U.docs, { t, words, busy, note } = U.util;
  const toast = (m, a) => g.SlopUI.toast(m, 2400, a);
  const history = g.SlopUndo ? g.SlopUndo.create({ limit: 50 }) : null;

  const open = () => g.SlopIntake.pick({ to: 'unzip', multiple: true, data: { open: true } });
  const fromDrive = () => g.SlopIntake.fromDrive({ to: 'unzip', data: { open: true } });
  const addFiles = (folder) => g.SlopIntake.pick({ to: 'unzip', multiple: true, folder: !!folder, accept: '', data: { pack: true } });

  /** Opens one archive as a tab (a busy job: a big .tar.gz unpacks first). Throws the error in plain words. */
  async function openArchive(file) {
    try {
      const a = await busy.run(t('unzip.app.opening', { name: file.name }), (signal, report) => U.archive.open(file, { signal, progress: (f) => report(f == null ? 0 : f, f == null ? 0 : 1) }));
      const doc = D.add('archive', { archive: a, title: file.name });
      doc.hideMac = U.panel.hideMac(); D.rebuild(doc);
      note(t('unzip.note.opened', { name: file.name, n: doc.root.files }));
      return doc;
    } catch (e) {
      if (e && e.code === 'busy') throw new Error(t('unzip.err.busy'));
      throw new Error(words(e, file.name));
    }
  }
  /** Files into the new ZIP (made as a tab when there is none). */
  function addToPack(files) {
    let doc = D.pack();
    if (!doc) { const p = U.pack.create(); p.compress = U.panel.compress(); doc = D.add('pack', { pack: p, title: t('unzip.pack.tab') }); }
    const n = doc.pack.add(files);
    D.rebuild(doc);
    if (D.active() !== doc) D.activate(doc);
    return n;
  }
  /** Takes files (or folders, or the whole list) out of the new ZIP; one Undo step brings them back. */
  function remove(nodes) {
    const doc = D.pack();
    if (!doc || !nodes.length) return 0;
    const paths = nodes.filter(Boolean).flatMap((n) => (n === doc.root ? doc.pack.items.map((x) => x.name) : [n.path]));
    const gone = doc.pack.remove(paths);
    if (!gone.length) return 0;
    for (const n of nodes) if (n) D.tick(doc, [n], false);
    D.rebuild(doc);
    const undo = async () => { doc.pack.restore(gone); D.rebuild(doc); U.panel.render(); return { ok: true }; };
    if (history) history.push(t('unzip.pack.removed', { n: gone.length }), undo);
    toast(t('unzip.pack.removed', { n: gone.length }), { label: t('unzip.app.undo'), run: () => undoLast() });
    U.panel.render();
    return gone.length;
  }
  async function undoLast() {
    if (!history) return;
    const r = await history.undo();
    toast(r.ok ? t('unzip.app.undone') : r.message);
  }
  async function make({ drive = false } = {}) {
    const doc = D.pack();
    if (!doc || !doc.pack.items.length || busy.active()) return null;
    const p = doc.pack, name = /\.zip$/i.test(p.name) ? p.name : p.name + '.zip';
    try {
      const blob = p.result || await busy.run(t('unzip.pack.making'), (signal, report) => U.pack.make(p, { signal,
        progress: (done, total, file) => report(done, total, t('unzip.pack.making_n', { name: file, pct: Math.round((done / total) * 100) })) }));
      if (drive) { if (g.SlopHub) await g.SlopHub.saveToDrive(blob, name, { from: 'unzip' }); }
      else g.SlopUI.download(blob, name);
      note(t('unzip.pack.made', { name, size: U.util.size(blob.size), n: p.items.length }));
      return blob;
    } catch (e) { if (e.code === 'abort') note(t('unzip.note.stopped')); else toast(words(e)); return null; }
  }
  function extract(nodes) {
    const doc = D.active();
    if (!doc || busy.active()) return null;
    return U.extract.run(doc, nodes && nodes.length ? nodes : [doc.root], { conflict: U.panel.conflict() });
  }
  /** The archive listed again with its names read in another encoding (ticks and the open folders kept by path). */
  async function reopen(doc, encoding) {
    if (!doc || !doc.archive) return;
    try {
      const a = await U.archive.open(doc.archive.file, { encoding });
      a.pass = doc.archive.pass; a.encoding = encoding === 'auto' ? '' : encoding;
      doc.archive = a; D.rebuild(doc); U.panel.render();
    } catch (e) { toast(words(e, doc.title)); }
  }
  function closeTab(doc) {
    doc = doc || D.active();
    if (!doc) return;
    if (doc.kind === 'pack' && doc.pack.items.length && !doc.pack.result) {
      return g.SlopUI.confirm(t('unzip.pack.close_title'), t('unzip.pack.close_body', { n: doc.pack.items.length }), t('unzip.pack.close_ok'), { danger: true }).then((ok) => { if (ok) D.close(doc); });
    }
    D.close(doc);
  }
  U.actions = { open, fromDrive, addFiles, openArchive, addToPack, remove, undo: undoLast, history: () => history, make, extract, reopen, closeTab };
})(window);
