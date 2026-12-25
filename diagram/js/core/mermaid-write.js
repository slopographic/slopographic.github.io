/* Slop Diagram: a diagram as Mermaid flowchart text. Pure, no DOM; a UMD module (window.SlopDiagram.mermaidWrite).
 *   write(doc) → text   flowchart <direction>, one line per box (its name and shape: A[box], A(rounded), A{diamond},
 *       A((circle)), A[(cylinder)], A>note]), one line per link (A --> B, A -.->|text| B, A ==> B, A --- B, A <--> B),
 *       then style lines for coloured boxes and linkStyle lines for coloured links. A text with brackets, quotes or other
 *       marks is written in quotes, " as #quot;, a line break as <br>. mermaid-parse.js reads it back to the same boxes.
 *   shapeOf(shape) → [open, close]   encode(text) → the text as Mermaid writes it */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopDiagram = root.SlopDiagram || {}).mermaidWrite = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const SHAPES = { box: ['[', ']'], rounded: ['(', ')'], diamond: ['{', '}'], circle: ['((', '))'], cylinder: ['[(', ')]'], note: ['>', ']'] };
  const LINKS = { solid: ['---', '-->', '<-->'], dashed: ['-.-', '-.->', '<-.->'], thick: ['===', '==>', '<==>'] };
  const HEADS = { none: 0, end: 1, both: 2 };
  const shapeOf = (shape) => SHAPES[shape] || SHAPES.box;
  const RESERVED = /^(end|graph|flowchart|subgraph|style|class|classdef|click|linkstyle|direction|default)$/i;
  /** Mermaid's own way to write a mark that would end the text: #quot; for ", #35; for a # that looks like a code. */
  function encode(t, bar) {
    let s = String(t == null ? '' : t).replace(/#(?=\w*;)/g, '#35;').replace(/"/g, '#quot;').replace(/\n/g, '<br>');
    if (bar) s = s.replace(/\|/g, '#124;');
    const plain = /^[\p{L}\p{N} .,!?'’_-]+$/u.test(s) && s === s.trim() && !RESERVED.test(s);
    return plain ? s : '"' + s + '"';
  }
  /** The text's box names: a box's own key when it is a valid one and not used twice, else A, B, … (never one in use). */
  function keys(doc) {
    const ok = (k) => typeof k === 'string' && /^[A-Za-z0-9_À-￿]+$/.test(k) && !RESERVED.test(k), used = new Set(), out = new Map();
    for (const n of doc.nodes) if (ok(n.key) && !used.has(n.key)) { used.add(n.key); out.set(n.id, n.key); }
    let i = 0;
    const next = () => { for (;;) { let s = '', k = ++i; for (; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(65 + ((k - 1) % 26)) + s; if (!used.has(s)) { used.add(s); return s; } } };
    for (const n of doc.nodes) if (!out.has(n.id)) out.set(n.id, next());
    return out;
  }
  /** Black or white text on a fill, whichever reads better (WCAG relative luminance). */
  function ink(hex) {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    const L = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? '#111827' : '#ffffff';
  }
  function write(doc) {
    const K = keys(doc), lines = ['flowchart ' + (doc.direction || 'TD')], pad = '    ';
    for (const n of doc.nodes) {
      const k = K.get(n.id), [o, c] = shapeOf(n.shape);
      lines.push(pad + (n.shape === 'box' && n.text === k ? k : k + o + encode(n.text === '' ? ' ' : n.text) + c));
    }
    const alive = doc.edges.filter((e) => K.has(e.from) && K.has(e.to));
    for (const e of alive) {
      const l = (LINKS[e.line] || LINKS.solid)[HEADS[e.head] == null ? 1 : HEADS[e.head]];
      lines.push(pad + K.get(e.from) + ' ' + l + (e.text ? '|' + encode(e.text, true) + '|' : '') + ' ' + K.get(e.to));
    }
    for (const n of doc.nodes) {
      if (!n.fill && !n.stroke) continue;
      const st = [];
      if (n.fill) st.push('fill:' + n.fill, 'color:' + ink(n.fill));
      if (n.stroke) st.push('stroke:' + n.stroke);
      lines.push(pad + 'style ' + K.get(n.id) + ' ' + st.join(','));
    }
    alive.forEach((e, i) => { if (e.color) lines.push(pad + 'linkStyle ' + i + ' stroke:' + e.color); });
    return lines.join('\n') + '\n';
  }
  return { write, encode, keys, shapeOf, ink };
});
