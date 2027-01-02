/* Slop Unzip: one file out, and many into Slop Drive. A file in hand is downloaded, opened in another app or saved to
 * Slop Drive through the site's one outbound builder (SlopOuttake.items: every app that takes its type, then Save to
 * Slop Drive…). Many files go into a Slop Drive folder chosen once, under a folder named after the archive, with the
 * archive's folders made inside it. Classic script; sets window.SlopUnzip.save.
 *   download(doc, node)   openIn(doc, node) → menu items   copyText(doc, node)   copyPath(node)
 *   toDrive(doc, nodes) → Promise<n>   runs as a busy job (util.busy), Stop between files */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {}), K = U.kinds, { t, words, busy, note } = U.util;
  const toast = (m) => g.SlopUI.toast(m);
  const P = () => U.preview;
  /** The folder name a whole archive extracts into: "Holiday photos.tar.gz" → "Holiday photos". */
  const stem = (name) => String(name || 'Archive').replace(/(\.tar)?\.[a-z0-9]{1,5}$/i, '') || 'Archive';

  async function download(doc, node) {
    try { g.SlopUI.download(await P().bytes(doc, node), node.name); note(t('unzip.note.downloaded', { name: node.name })); }
    catch (e) { if (e.code !== 'abort') toast(words(e, node.name)); }
  }
  function openIn(doc, node) {
    if (!g.SlopOuttake || !node || node.dir) return [];
    return g.SlopOuttake.items({ get: () => P().bytes(doc, node), name: node.name, type: K.of(node.name).mime, from: 'unzip' });
  }
  async function copyText(doc, node) {
    try {
      const b = await P().bytes(doc, node, { limit: 4 << 20 });
      await g.navigator.clipboard.writeText(await b.text());
      toast(t('unzip.note.copied'));
    } catch (e) { toast(e && e.code ? words(e, node.name) : t('unzip.note.copy_failed')); }
  }
  async function copyPath(node) {
    try { await g.navigator.clipboard.writeText(node.path); toast(t('unzip.note.path_copied')); } catch (e) { toast(t('unzip.note.copy_failed')); }
  }

  /** A whole archive goes into a folder named after it, unless it holds one folder at its top already (no Trip/Trip/). */
  const wraps = (doc, nodes) => nodes.length === 1 && nodes[0] === doc.root && !(doc.root.kids.length === 1 && doc.root.kids[0].dir);
  /** The files under the nodes, each with its path below the place it is saved to (a folder keeps its own name). */
  function plan(doc, nodes) {
    const out = [], seen = new Set();
    for (const n of nodes) {
      const files = U.tree.filesUnder(n), cut = n.parent && n.parent.path ? n.parent.path.length + 1 : 0;
      for (const f of files) if (!seen.has(f.path) && !f.entry.link) { seen.add(f.path); out.push({ node: f, rel: f.path.slice(cut) }); }
      if (n.dir && !files.length) out.push({ node: n, rel: n.path.slice(cut), dir: true });
    }
    return out;
  }
  async function toDrive(doc, nodes) {
    const H = g.SlopHub;
    if (!H) { toast(t('unzip.note.no_drive')); return 0; }
    const list = plan(doc, nodes);
    if (!list.length) return 0;
    const start = await H.appFolderId('unzip');
    const parent = await H.pickFolder({ title: t('unzip.drive.title', { n: list.filter((x) => !x.dir).length }), start });
    if (parent === undefined) return 0;
    try {
      return await busy.run(t('unzip.drive.saving'), async (signal, report) => {
        const folders = new Map();
        const top = wraps(doc, nodes) ? await H.createFolder(stem(doc.title), parent) : parent;
        const folderFor = async (rel) => {
          const parts = rel.split('/').slice(0, -1);
          let id = top, key = '';
          for (const p of parts) {
            key += '/' + p;
            if (!folders.has(key)) folders.set(key, await H.createFolder(p, id));
            id = folders.get(key);
          }
          return id;
        };
        for (const x of list.filter((y) => y.dir)) await folderFor(x.rel + '/x');
        let done = 0;
        const total = list.filter((x) => !x.dir).length;
        await U.extract.eachStream(doc, list, signal, async (x, s) => {
          report(done, total, t('unzip.drive.saving_n', { i: done + 1, n: total, name: x.node.name }));
          const blob = await P().collect(s, { signal, type: K.of(x.node.name).mime });
          await H.put(blob, { name: x.node.name, from: 'unzip', folderId: await folderFor(x.rel) });
          done++;
        });
        toast(t('unzip.drive.saved', { n: done }));
        note(t('unzip.drive.saved', { n: done }));
        return done;
      });
    } catch (e) { if (e.code !== 'abort') toast(words(e)); else note(t('unzip.note.stopped')); return 0; }
  }
  U.save = { download, openIn, copyText, copyPath, toDrive, plan, stem, wraps };
})(window);
