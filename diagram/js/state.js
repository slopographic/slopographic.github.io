/* Slop Diagram: the page's one state. The diagram, what is selected, the view (zoom and pan) and the choices of the
 * page; every part reads it and changes it through here, and redraws on its events. Kept in this browser
 * (localStorage 'slop-diagram': the diagram, 'slop-diagram-ui': the choices), so a reload keeps the work; a private
 * window simply starts empty. Classic script.
 *   DG.state.doc()                        the diagram (change it only through commit, preview or replace)
 *   commit(label, fn, { tag })            one undo step: fn(doc) changes the diagram in place
 *   begin(label) / preview(fn) / end()    a drag: the diagram changes live, and becomes one step when it ends
 *   replace(doc, label)                   a whole new diagram (an example, a file, the text mode) as one step
 *   undo(), redo(), canUndo(), canRedo(), history
 *   select(ids, { add, toggle }), selected() → ids, nodes() / edges() → the selected ones, isSel(id)
 *   ui(), setUi(patch)                    mode (diagram | split | text), snap, grid, showGrid, format, bg, scale
 *   on('doc' | 'sel' | 'ui', fn) → off    'doc' gets { preview, label, from }
 *   snapshot() / restore(s)               the assistant's "Undo all AI changes" */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, M = D.model;
  const KEY = 'slop-diagram', UI_KEY = 'slop-diagram-ui';
  const UI_DEFAULTS = Object.freeze({ mode: 'diagram', snap: true, grid: 20, showGrid: true, format: 'svg', bg: 'white', scale: 2 });
  const fns = { doc: new Set(), sel: new Set(), ui: new Set() };
  const history = D.history.create({ limit: 200 });
  let doc = M.empty(), sel = new Set(), ui = Object.assign({}, UI_DEFAULTS), drag = null, version = 0, saveTimer = 0;
  try { const s = localStorage.getItem(KEY); if (s) doc = M.parse(s); } catch (e) { doc = M.empty(); }
  try { const s = JSON.parse(localStorage.getItem(UI_KEY) || 'null'); if (s && typeof s === 'object') ui = clean(Object.assign({}, ui, s)); } catch (e) { /* defaults */ }

  function clean(u) {
    const o = Object.assign({}, UI_DEFAULTS);
    if (['diagram', 'split', 'text'].includes(u.mode)) o.mode = u.mode;
    o.snap = u.snap !== false; o.showGrid = u.showGrid !== false;
    if ([10, 20, 40].includes(+u.grid)) o.grid = +u.grid;
    if (['svg', 'png', 'json', 'mmd'].includes(u.format)) o.format = u.format;
    if (['white', 'none'].includes(u.bg)) o.bg = u.bg;
    if ([1, 2, 3].includes(+u.scale)) o.scale = +u.scale;
    return o;
  }
  const emit = (kind, info) => { for (const f of fns[kind]) { try { f(info || {}); } catch (e) { console.error(e); } } };
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, M.serialize(doc)); } catch (e) { /* full or blocked: the page still works */ } }, 300);
  }
  /** Drops selected ids that are gone. */
  function prune() {
    const ids = new Set([...doc.nodes, ...doc.edges].map((x) => x.id));
    let changed = false;
    for (const id of [...sel]) if (!ids.has(id)) { sel.delete(id); changed = true; }
    if (changed) emit('sel');
  }
  function changed(info) { version++; save(); prune(); emit('doc', info); }

  function commit(label, fn, opts = {}) {
    const before = M.clone(doc);
    const r = fn(doc);
    if (JSON.stringify(before) === JSON.stringify(doc)) return r;
    history.record(before, label, opts.tag || null);
    changed({ label, from: opts.from });
    return r;
  }
  function begin(label) { drag = { label, before: M.clone(doc) }; }
  function preview(fn) { fn(doc); version++; emit('doc', { preview: true }); }
  function end() {
    if (!drag) return false;
    const d = drag;
    drag = null;
    if (JSON.stringify(d.before) === JSON.stringify(doc)) { emit('doc', {}); return false; }
    history.record(d.before, d.label);
    history.cut();
    changed({ label: d.label });
    return true;
  }
  /** A drag that is called off: the diagram as it was when it began. */
  function cancel() { if (!drag) return; doc = drag.before; drag = null; changed({}); }
  function replace(next, label, opts = {}) {
    const before = M.clone(doc);
    doc = M.normalize(next);
    if (JSON.stringify(before) === JSON.stringify(doc)) return false;
    history.record(before, label, opts.tag || null);
    if (!opts.keepSel) sel.clear();
    changed({ label, from: opts.from, replaced: true });
    emit('sel');
    return true;
  }
  function step(r) {
    if (!r) return null;
    doc = M.normalize(r.doc);
    changed({ label: r.label, undo: true });
    return r.label;
  }
  const undo = () => step(history.undo(doc));
  const redo = () => step(history.redo(doc));

  function select(ids, opts = {}) {
    const list = (Array.isArray(ids) ? ids : ids == null ? [] : [ids]).filter((id) => M.nodeById(doc, id) || M.edgeById(doc, id));
    const before = [...sel].join();
    if (opts.toggle) for (const id of list) { if (sel.has(id)) sel.delete(id); else sel.add(id); }
    else { if (!opts.add) sel.clear(); for (const id of list) sel.add(id); }
    if ([...sel].join() !== before) emit('sel');
  }
  const selected = () => [...sel];
  const nodes = () => doc.nodes.filter((n) => sel.has(n.id));
  const edges = () => doc.edges.filter((e) => sel.has(e.id));
  function setUi(patch) {
    const next = clean(Object.assign({}, ui, patch));
    if (JSON.stringify(next) === JSON.stringify(ui)) return;
    ui = next;
    try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) { /* not kept */ }
    emit('ui');
  }
  function on(kind, fn) { fns[kind].add(fn); return () => fns[kind].delete(fn); }

  g.DG = g.DG || {};
  g.DG.state = {
    doc: () => doc, version: () => version, commit, begin, preview, end, cancel, dragging: () => !!drag, replace, undo, redo,
    canUndo: () => history.canUndo, canRedo: () => history.canRedo, history,
    select, selected, nodes, edges, isSel: (id) => sel.has(id), clearSel: () => select([]),
    ui: () => ui, setUi, on, UI_DEFAULTS,
    snapshot: () => M.serialize(doc), restore: (s) => replace(M.parse(s), 'restore'),
  };
})(window);
