/* Slop Unzip: the new ZIP being made from dropped or chosen files. A file keeps the folder path it came with (a dropped
 * folder: shared/drop/folders.js gives slopPath; a picked folder: webkitRelativePath), so the ZIP has the same folders;
 * a second file with a path already taken gets " (2)". Removing files is one undo step (shared/ui/undo.js). The ZIP is
 * written by core/zip-write.js; its result is kept until the files or the settings change. Classic script; sets
 * window.SlopUnzip.pack.
 *   create() → pack: { items, name, compress ('auto' | 'yes' | 'no'), result, add(files) → n, remove(paths) → items,
 *                      restore(items), entries(), total() }
 *   make(pack, { signal, progress(done, total, name) }) → Blob */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {});
  let seq = 0;
  const pathOf = (f) => String(f.slopPath || f.webkitRelativePath || f.name || 'file').replace(/\\/g, '/').replace(/^\/+/, '');

  function create() {
    const p = { items: [], name: 'Archive.zip', compress: 'auto', result: null };
    const taken = () => new Set(p.items.map((x) => x.name.toLowerCase()));
    p.add = (files) => {
      const used = taken();
      let n = 0;
      for (const f of files) {
        const s = U.tree.safe(pathOf(f));
        if (!s) continue;
        let name = s.path;
        if (used.has(name.toLowerCase())) {
          const dot = name.lastIndexOf('.'), slash = name.lastIndexOf('/'), cut = dot > slash + 1 ? dot : name.length;
          for (let k = 2; used.has(name.toLowerCase()); k++) name = s.path.slice(0, cut) + ' (' + k + ')' + s.path.slice(cut);
        }
        used.add(name.toLowerCase());
        p.items.push({ id: ++seq, name, size: f.size, time: f.lastModified || Date.now(), dir: false, file: f });
        n++;
      }
      if (n) p.result = null;
      return n;
    };
    /** Takes out the files at these paths (a folder's path takes out everything under it); returns them for an undo. */
    p.remove = (paths) => {
      const set = new Set(paths), out = [];
      p.items = p.items.filter((x, i) => {
        const hit = set.has(x.name) || paths.some((d) => x.name.startsWith(d + '/'));
        if (hit) out.push({ item: x, at: i });
        return !hit;
      });
      if (out.length) p.result = null;
      return out;
    };
    p.restore = (removed) => { for (const r of removed.slice().sort((a, b) => a.at - b.at)) p.items.splice(Math.min(r.at, p.items.length), 0, r.item); p.result = null; };
    p.entries = () => p.items;
    p.total = () => p.items.reduce((s, x) => s + x.size, 0);
    return p;
  }
  /** The ZIP of every file, in the order they were added, each read once. */
  async function make(p, { signal, progress } = {}) {
    const w = U.zipWrite.create(), total = p.total() || 1;
    let done = 0;
    for (const x of p.items) {
      if (signal && signal.aborted) throw U.bytes.fail('abort', 'Stopped');
      if (progress) progress(done, total, x.name);
      await w.add({ name: x.name, data: x.file, time: x.time, compress: p.compress === 'auto' ? 'auto' : p.compress === 'yes', signal,
        progress: (n) => progress && progress(done + n, total, x.name) });
      done += x.size;
    }
    p.result = w.finish();
    return p.result;
  }
  U.pack = { create, make };
})(window);
