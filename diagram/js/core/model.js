/* Slop Diagram: the document. Pure, no DOM; a UMD module (window.SlopDiagram.model, or require() in Node).
 * A diagram is boxes (nodes) and the links between them (edges), in the order they are drawn (the last on top):
 *   { format: 'slop-diagram', version: 1, title, direction: 'TD' | 'LR' | 'BT' | 'RL',
 *     nodes: [{ id, key, shape, x, y, w, h, text, fill, stroke }],
 *     edges: [{ id, from, to, text, line, head, route, color, fromSide, toSide }] }
 *   id     unique among nodes and edges ('n1', 'e1'); key: the box's name in the Mermaid text ('A', 'B'…, or the text's own)
 *   shape  SHAPES; x, y the top-left corner, w, h the size, in diagram units (1 = one CSS pixel at 100 %)
 *   fill, stroke, color   '#rrggbb' or null (null: the theme's own colours on screen, black on white in an export)
 *   line   solid | dashed | thick;  head: none | end | both;  route: ortho (around the boxes) | straight | curve
 *   fromSide, toSide   a side the link is pinned to (top, right, bottom, left), or null: the side that faces the other box
 * The .json file is this object (serialize / parse); parse and normalize check everything and refuse with an Error whose
 * code is one of MESSAGES (the page shows its own words for it: diagram.err.<code>). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopDiagram = root.SlopDiagram || {}).model = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const FORMAT = 'slop-diagram', VERSION = 1;
  const SHAPES = ['box', 'rounded', 'diamond', 'circle', 'cylinder', 'note'];
  const LINES = ['solid', 'dashed', 'thick'], HEADS = ['none', 'end', 'both'], ROUTES = ['ortho', 'straight', 'curve'];
  const SIDES = ['top', 'right', 'bottom', 'left'], DIRS = ['TD', 'LR', 'BT', 'RL'];
  const SIZE = { box: [140, 60], rounded: [140, 60], diamond: [150, 90], circle: [90, 90], cylinder: [120, 80], note: [150, 80] };
  const LIMITS = { nodes: 1000, edges: 2000, text: 400, title: 120, min: 24, max: 4000, coord: 1e6 };
  const MESSAGES = {
    not_json: () => 'This file is not a diagram: it could not be read as JSON.',
    not_diagram: () => 'This JSON file is not a Slop Diagram file.',
    newer: () => 'This diagram was saved by a newer version of Slop Diagram. Load the page again to get the newest version.',
    too_big: (v) => `The diagram is too big: at most ${v.max} boxes and ${v.edges} links.`,
  };
  const fail = (code, vars = {}) => Object.assign(new Error(MESSAGES[code](vars)), { code, vars });
  const HEX = /^#[0-9a-f]{6}$/;
  const colour = (v) => { const s = String(v == null ? '' : v).trim().toLowerCase(); if (/^#[0-9a-f]{3}$/.test(s)) return '#' + [...s.slice(1)].map((c) => c + c).join(''); return HEX.test(s) ? s : null; };
  const num = (v, def, lo = -LIMITS.coord, hi = LIMITS.coord) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
  const pick = (list, v, def) => (list.includes(v) ? v : def);
  const text = (v, max = LIMITS.text) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').slice(0, max);
  const clone = (x) => JSON.parse(JSON.stringify(x));

  /** A new, empty diagram. */
  const empty = (title = 'Untitled diagram') => ({ format: FORMAT, version: VERSION, title, direction: 'TD', nodes: [], edges: [] });   // i18n-ignore: the default title (the page names a new one in its language)

  /** The n-th box name, spreadsheet style: A … Z, AA, AB … */
  function keyFor(n) {
    let s = '';
    for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    return s;
  }
  function nextKey(doc) {
    const used = new Set(doc.nodes.map((n) => n.key));
    for (let i = 0; ; i++) if (!used.has(keyFor(i))) return keyFor(i);
  }
  function nextId(doc, prefix) {
    const used = new Set([...doc.nodes, ...doc.edges].map((x) => x.id));
    let i = 1 + [...doc.nodes, ...doc.edges].reduce((m, x) => { const r = new RegExp('^' + prefix + '(\\d+)$').exec(x.id); return r ? Math.max(m, +r[1]) : m; }, 0);
    while (used.has(prefix + i)) i++;
    return prefix + i;
  }
  const nodeById = (doc, id) => doc.nodes.find((n) => n.id === id) || null;
  const edgeById = (doc, id) => doc.edges.find((e) => e.id === id) || null;
  const byKey = (doc, key) => doc.nodes.find((n) => n.key === key) || null;
  const edgesOf = (doc, id) => doc.edges.filter((e) => e.from === id || e.to === id);
  const isNode = (doc, id) => !!nodeById(doc, id);

  /** One box from loose properties: every field checked and given its default. */
  function cleanNode(p, id, key) {
    const shape = pick(SHAPES, p.shape, 'box'), [dw, dh] = SIZE[shape];
    return { id, key, shape, x: Math.round(num(p.x, 0)), y: Math.round(num(p.y, 0)), w: Math.round(num(p.w, dw, LIMITS.min, LIMITS.max)), h: Math.round(num(p.h, dh, LIMITS.min, LIMITS.max)),
      text: text(p.text), fill: colour(p.fill), stroke: colour(p.stroke) };
  }
  function cleanEdge(p, id) {
    const side = (v) => (SIDES.includes(v) ? v : null);
    return { id, from: String(p.from), to: String(p.to), text: text(p.text), line: pick(LINES, p.line, 'solid'), head: pick(HEADS, p.head, 'end'),
      route: pick(ROUTES, p.route, 'ortho'), color: colour(p.color), fromSide: side(p.fromSide), toSide: side(p.toSide) };
  }
  /** Adds a box (shape, x, y, w, h, text, fill, stroke; id and key are made when not given or taken). Returns it. */
  function addNode(doc, p = {}) {
    const taken = (id) => doc.nodes.some((n) => n.id === id) || doc.edges.some((e) => e.id === id);
    const id = p.id && !taken(p.id) ? String(p.id) : nextId(doc, 'n');
    const key = p.key && validKey(p.key) && !byKey(doc, p.key) ? String(p.key) : nextKey(doc);
    const n = cleanNode(p, id, key);
    doc.nodes.push(n);
    return n;
  }
  /** Adds a link from one box to another (both ids must be boxes of the diagram). Returns it, or null. */
  function addEdge(doc, from, to, p = {}) {
    if (!isNode(doc, from) || !isNode(doc, to)) return null;
    const taken = (id) => doc.nodes.some((n) => n.id === id) || doc.edges.some((e) => e.id === id);
    const e = cleanEdge(Object.assign({}, p, { from, to }), p.id && !taken(p.id) ? String(p.id) : nextId(doc, 'e'));
    doc.edges.push(e);
    return e;
  }
  /** Removes boxes and links by id; a removed box takes its links with it. Returns { nodes, edges } removed. */
  function remove(doc, ids) {
    const set = new Set(ids), n0 = doc.nodes.length, e0 = doc.edges.length;
    doc.nodes = doc.nodes.filter((n) => !set.has(n.id));
    const alive = new Set(doc.nodes.map((n) => n.id));
    doc.edges = doc.edges.filter((e) => !set.has(e.id) && alive.has(e.from) && alive.has(e.to));
    return { nodes: n0 - doc.nodes.length, edges: e0 - doc.edges.length };
  }
  /** The rectangle around some boxes, or null for none. */
  function bounds(nodes) {
    if (!nodes || !nodes.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of nodes) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  /** A box name Mermaid reads as one word: letters, digits and _ (not a word Mermaid keeps for itself). */
  const RESERVED = new Set(['end', 'graph', 'flowchart', 'subgraph', 'style', 'class', 'classdef', 'click', 'linkstyle', 'direction', 'default']);
  const validKey = (k) => /^[A-Za-z0-9_À-￿]+$/.test(String(k)) && String(k).length <= 60 && !RESERVED.has(String(k).toLowerCase());

  /** A diagram from anything that claims to be one (an opened file, the saved copy): checked, cleaned and capped. */
  function normalize(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Array.isArray(raw.nodes)) throw fail('not_diagram');
    if (raw.format != null && raw.format !== FORMAT) throw fail('not_diagram');
    if (Number(raw.version) > VERSION) throw fail('newer');
    if (raw.nodes.length > LIMITS.nodes || (Array.isArray(raw.edges) && raw.edges.length > LIMITS.edges)) throw fail('too_big', { max: LIMITS.nodes, edges: LIMITS.edges });
    const doc = empty(text(raw.title, LIMITS.title).trim() || 'Untitled diagram');
    doc.direction = DIRS.includes(raw.direction) ? raw.direction : raw.direction === 'TB' ? 'TD' : 'TD';
    const map = new Map();   // the file's ids → ours (a missing or repeated id gets a new one)
    for (const p of raw.nodes) {
      if (!p || typeof p !== 'object') continue;
      const n = addNode(doc, Object.assign({}, p, { id: typeof p.id === 'string' && !map.has(p.id) ? p.id : null }));
      if (typeof p.id === 'string' && !map.has(p.id)) map.set(p.id, n.id);
    }
    for (const p of Array.isArray(raw.edges) ? raw.edges : []) {
      if (!p || typeof p !== 'object' || !map.has(p.from) || !map.has(p.to)) continue;
      addEdge(doc, map.get(p.from), map.get(p.to), Object.assign({}, p, { id: typeof p.id === 'string' ? p.id : null }));
    }
    return doc;
  }
  /** The .json file's text. */
  const serialize = (doc) => JSON.stringify({ format: FORMAT, version: VERSION, title: doc.title, direction: doc.direction, nodes: doc.nodes, edges: doc.edges }, null, 1) + '\n';
  /** A diagram from a .json file's text. */
  function parse(textIn) {
    let raw;
    try { raw = JSON.parse(String(textIn).replace(/^﻿/, '')); } catch (e) { throw fail('not_json'); }
    return normalize(raw);
  }
  /** A short count for the page: { nodes, edges }. */
  const stats = (doc) => ({ nodes: doc.nodes.length, edges: doc.edges.length });

  return { FORMAT, VERSION, SHAPES, LINES, HEADS, ROUTES, SIDES, DIRS, SIZE, LIMITS, MESSAGES, fail, colour, clone, empty, keyFor, nextKey, nextId,
    nodeById, edgeById, byKey, edgesOf, addNode, addEdge, remove, bounds, validKey, normalize, serialize, parse, stats };
});
