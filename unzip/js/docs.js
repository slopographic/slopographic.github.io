/* Slop Unzip: the open documents, one tab each: an archive being read, or the new ZIP being made (at most one). Each
 * keeps its own tree (core/tree.js), which folders are open, which files are ticked (a folder is ticked when all its
 * files are, partly when some are), the file shown, the sort and the search. Classic script; sets
 * window.SlopUnzip.docs.
 *   add(kind, { archive | pack, title }) → doc       activate(doc)   close(doc) → the doc shown next   all()   active()
 *   rebuild(doc)          the tree again from the entries (after a new encoding, Mac files shown, files added)
 *   tick(doc, nodes, on)  ticks or unticks files (a folder: all its files); state(doc, node) → 'all' | 'some' | 'none'
 *   ticked(doc) → file nodes (in tree order)          clearTicks(doc)
 *   on(fn)                fn(what) after a change: 'tabs' | 'tree' | 'ticks' | 'current' */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {}), T = U.tree;
  const docs = [], subs = [];
  let active = null, seq = 0;
  const emit = (what) => { for (const fn of subs) try { fn(what); } catch (e) { console.error(e); } };

  function entriesOf(doc) { return doc.kind === 'pack' ? doc.pack.entries() : doc.archive.entries; }
  function rebuild(doc) {
    const was = new Set(doc.ticks);
    doc.root = T.build(entriesOf(doc), { hideMac: doc.hideMac });
    doc.ticks = new Set(); doc.counts = new Map();
    for (const p of was) { const n = T.byPath(doc.root, p); if (n && !n.dir) mark(doc, n, true); }
    if (doc.current) doc.current = T.byPath(doc.root, doc.current.path) || null;
    for (const p of [...doc.open]) if (!T.byPath(doc.root, p)) doc.open.delete(p);
    // one folder at the top, as most archives have: open it, so the first look shows files; a new ZIP shows every folder
    if (!doc.opened) { doc.opened = true; const top = doc.root.kids; if (top.length === 1 && top[0].dir) doc.open.add(top[0].path); }
    if (doc.kind === 'pack') (function walk(n) { for (const k of n.kids) if (k.dir) { if (!doc.seen.has(k.path)) { doc.seen.add(k.path); doc.open.add(k.path); } walk(k); } })(doc.root);
    emit('tree');
  }
  function add(kind, o) {
    const doc = { id: 'd' + ++seq, kind, archive: o.archive || null, pack: o.pack || null, title: o.title || '', root: null, open: new Set(), ticks: new Set(), counts: new Map(),
      current: null, sort: 'name', desc: false, query: '', hideMac: true, opened: false, seen: new Set() };
    if (kind === 'pack') docs.push(doc); else docs.splice(docs.filter((d) => d.kind === 'archive').length, 0, doc);   // archives first, the new ZIP last
    rebuild(doc);
    activate(doc);
    return doc;
  }
  function activate(doc) { active = doc; emit('tabs'); emit('tree'); emit('current'); }
  function close(doc) {
    const i = docs.indexOf(doc);
    if (i < 0) return active;
    docs.splice(i, 1);
    if (active === doc) active = docs[Math.min(i, docs.length - 1)] || null;
    emit('tabs'); emit('tree'); emit('current');
    return active;
  }

  /** One file's tick, and the counts of the folders above it. */
  function mark(doc, f, on) {
    if (on === doc.ticks.has(f.path)) return;
    if (on) doc.ticks.add(f.path); else doc.ticks.delete(f.path);
    for (let p = f.parent; p; p = p.parent) doc.counts.set(p.path, (doc.counts.get(p.path) || 0) + (on ? 1 : -1));
  }
  function tick(doc, nodes, on) {
    for (const n of nodes) for (const f of T.filesUnder(n)) mark(doc, f, on);
    emit('ticks');
  }
  function state(doc, n) {
    if (!n.dir) return doc.ticks.has(n.path) ? 'all' : 'none';
    const c = doc.counts.get(n.path) || 0;
    return !c ? 'none' : c >= n.files ? 'all' : 'some';
  }
  function ticked(doc) { return doc.ticks.size ? T.filesUnder(doc.root).filter((f) => doc.ticks.has(f.path)) : []; }
  function clearTicks(doc) { doc.ticks.clear(); doc.counts.clear(); emit('ticks'); }
  function setCurrent(doc, node) { doc.current = node; emit('current'); }

  U.docs = { add, activate, close, rebuild, tick, state, ticked, clearTicks, setCurrent, all: () => docs.slice(), active: () => active,
    pack: () => docs.find((d) => d.kind === 'pack') || null, on: (fn) => subs.push(fn), emit };
})(window);
