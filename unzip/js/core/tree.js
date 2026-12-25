/* Slop Unzip: the folder tree of an archive, from its flat list of entries. Pure; UMD factory.
 *   safe(name) → { path, parts, unsafe } | null   a name made safe to write: \ becomes /, no drive letter, no leading /,
 *                no . or .. parts (a "zip slip" name that climbs out of the folder is kept inside it and marked unsafe),
 *                no characters Windows refuses; null for a name with nothing left
 *   build(entries, { hideMac }) → root   every folder a node, made when only its files are listed; node: { name, path,
 *                dir, entry, kids, parent, size, files, time, depth, junk }; hideMac leaves out __MACOSX/ and .DS_Store
 *   rows(root, open, { sort, desc }) → [node]       the nodes to draw: each open folder's children under it (folders
 *                first, then by sort: 'name' | 'size' | 'time')
 *   find(root, query) → [node]                       files and folders whose name holds the query (any case), by path
 *   filesUnder(node) → [file nodes]                  a folder's files, all the way down (a file: itself)
 *   byPath(root, path) → node | null                 stats(root) → { files, dirs, size } */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopUnzip = root.SlopUnzip || {}).tree = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const BAD = /[<>:"|?*\u0000-\u001f]/g;
  function safe(name) {
    let unsafe = false;
    const s = String(name || '').replace(/\\/g, '/').replace(/^[a-zA-Z]:/, () => { unsafe = true; return ''; });
    if (s.startsWith('/')) unsafe = true;
    const parts = [];
    for (const raw of s.split('/')) {
      if (!raw || raw === '.') continue;
      if (raw === '..') { unsafe = true; continue; }
      const p = raw.replace(BAD, '_').replace(/[. ]+$/, (m) => (m.length === raw.length ? m : '')) || '_';
      parts.push(p);
    }
    if (!parts.length) return null;
    return { path: parts.join('/'), parts, unsafe };
  }
  const MAC = (parts) => parts[0] === '__MACOSX' || parts[parts.length - 1] === '.DS_Store';
  function node(name, path, dir, parent) { return { name, path, dir, entry: null, kids: dir ? [] : null, map: dir ? new Map() : null, parent, size: 0, files: 0, time: null, depth: parent ? parent.depth + 1 : -1, junk: false }; }

  function build(entries, { hideMac = false } = {}) {
    const root = node('', '', true, null);
    let unsafe = 0, junk = 0;
    const folder = (parts) => {
      let cur = root;
      for (const p of parts) {
        let k = cur.map.get(p);
        if (!k || !k.dir) { k = node(p, cur.path ? cur.path + '/' + p : p, true, cur); cur.map.set(p, k); cur.kids.push(k); }
        cur = k;
      }
      return cur;
    };
    for (const e of entries) {
      const s = safe(e.name);
      if (!s) continue;
      if (MAC(s.parts)) { junk++; if (hideMac) continue; }
      if (s.unsafe) unsafe++;
      if (e.dir) { const d = folder(s.parts); d.entry = d.entry || e; if (e.time) d.time = e.time; continue; }
      const dir = folder(s.parts.slice(0, -1)), name = s.parts[s.parts.length - 1];
      let f = dir.map.get(name);
      if (f && f.dir) { let n = 2; while (dir.map.has(name + ' (' + n + ')')) n++; f = null; s.parts[s.parts.length - 1] = name + ' (' + n + ')'; }
      const own = s.parts[s.parts.length - 1];
      if (!f) { f = node(own, dir.path ? dir.path + '/' + own : own, false, dir); dir.map.set(own, f); dir.kids.push(f); }
      f.entry = e; f.size = e.size > 0 ? e.size : 0; f.time = e.time || null; f.junk = MAC(s.parts); f.unsafe = s.unsafe;
    }
    (function sum(n) {
      for (const k of n.kids) {
        if (k.dir) sum(k);
        n.size += k.size; n.files += k.dir ? k.files : 1;
        if (!k.dir && k.time && (!n.time || k.time > n.time) && !n.entry) n.time = k.time;
      }
    })(root);
    root.unsafe = unsafe; root.junk = junk;
    return root;
  }

  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  function order(kids, sort = 'name', desc = false) {
    const by = sort === 'size' ? (a, b) => a.size - b.size || collator.compare(a.name, b.name)
      : sort === 'time' ? (a, b) => (a.time || 0) - (b.time || 0) || collator.compare(a.name, b.name)
        : (a, b) => collator.compare(a.name, b.name);
    return kids.slice().sort((a, b) => (a.dir !== b.dir ? (a.dir ? -1 : 1) : desc ? by(b, a) : by(a, b)));
  }
  function rows(root, open, opts = {}) {
    const out = [];
    (function walk(n) {
      for (const k of order(n.kids, opts.sort, opts.desc)) { out.push(k); if (k.dir && open.has(k.path)) walk(k); }
    })(root);
    return out;
  }
  function find(root, query) {
    const q = String(query || '').trim().toLowerCase(), out = [];
    if (!q) return out;
    (function walk(n) { for (const k of n.kids) { if (k.name.toLowerCase().includes(q)) out.push(k); if (k.dir) walk(k); } })(root);
    return out.sort((a, b) => collator.compare(a.path, b.path));
  }
  function filesUnder(n) {
    if (!n.dir) return [n];
    const out = [];
    (function walk(d) { for (const k of d.kids) { if (k.dir) walk(k); else out.push(k); } })(n);
    return out;
  }
  function byPath(root, path) {
    let cur = root;
    for (const p of String(path || '').split('/').filter(Boolean)) { cur = cur.map && cur.map.get(p); if (!cur) return null; }
    return cur;
  }
  function stats(root) {
    let dirs = 0;
    (function walk(n) { for (const k of n.kids) if (k.dir) { dirs++; walk(k); } })(root);
    return { files: root.files, dirs, size: root.size };
  }
  return { safe, build, rows, find, filesUnder, byPath, stats, order };
});
