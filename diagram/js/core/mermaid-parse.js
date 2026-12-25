/* Slop Diagram: Mermaid flowchart text to boxes and links. Pure, no DOM; a UMD module (window.SlopDiagram.mermaidParse).
 * Needs mermaid-lex.js. Written for this app from Mermaid's documented flowchart syntax; no Mermaid code.
 *   parse(text) → { direction, title, nodes: [{ key, shape, text, fill, stroke }], edges: [{ from, to, text, line, head,
 *                   color, at }], errors: [{ line, code, vars, message }], warnings: [same] }
 * It reads: the header (graph or flowchart, then TD, TB, BT, LR or RL), statements on lines or split by ;, %% comments,
 * a --- title: … --- front matter, chains (A --> B --> C), groups (A & B --> C), every node shape and link of
 * mermaid-lex.js, style A fill:…,stroke:…, classDef with class and :::class, linkStyle n stroke:…. Subgraphs keep their
 * boxes (the group itself is not drawn: a warning says so); click, accTitle and accDescr lines are skipped.
 * A problem is an error with its line and plain words (MESSAGES); with any error nothing should be drawn from the text. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mermaid-lex.js'));
  else { const D = (root.SlopDiagram = root.SlopDiagram || {}); D.mermaidParse = factory(D.mermaidLex); }
})(typeof window !== 'undefined' ? window : globalThis, function (L) {
  'use strict';
  const MAX = 1000;
  const MESSAGES = {
    header: () => 'Start with “flowchart TD” (top to bottom) or “flowchart LR” (left to right).',
    kind: (v) => `Only flowcharts can be drawn here, and “${v.word}” is another kind of Mermaid diagram.`,
    direction: (v) => `“${v.dir}” is not a direction. Use TD, TB, BT, LR or RL.`,
    unclosed: (v) => `“${v.open}” is not closed. Add “${v.close}” after the text.`,
    quote: () => 'A quote mark is not closed. Add another " after the text.',
    link_end: () => 'A link needs a box after it.',
    link_start: () => 'A link needs a box before it.',
    link_text: (v) => `The text after “${v.open}” needs the rest of its link, as in -- text --> B.`,
    unexpected: (v) => `“${v.text}” is not understood here.`,
    too_many: (v) => `The text has more than ${v.max} boxes.`,
    end: () => '“end” has no subgraph to close.',
    subgraph: () => 'Subgraphs are drawn as their boxes, without the group around them.',
    subgraph_open: () => 'A subgraph is not closed with “end”.',
  };
  const KINDS = /^(sequenceDiagram|classDiagram|classDiagram-v2|stateDiagram|stateDiagram-v2|erDiagram|gantt|pie|journey|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|C4Context|C4Container|C4Component|C4Dynamic|C4Deployment|sankey-beta|sankey|xychart-beta|block-beta|block|packet-beta|packet|kanban|architecture-beta|radar-beta|treemap-beta|zenuml)\b/;
  const COLOR_NAMES = { white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500',
    purple: '#800080', pink: '#ffc0cb', gray: '#808080', grey: '#808080', lightgray: '#d3d3d3', lightgrey: '#d3d3d3', lightblue: '#add8e6',
    lightgreen: '#90ee90', lightyellow: '#ffffe0', darkgray: '#a9a9a9', navy: '#000080', teal: '#008080', brown: '#a52a2a' };
  function colour(v) {
    const s = String(v || '').trim().toLowerCase();
    let m = /^#([0-9a-f]{3})$/.exec(s);
    if (m) return '#' + [...m[1]].map((c) => c + c).join('');
    m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(s);
    if (m) return '#' + m[1];
    m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(s);
    if (m) return '#' + m.slice(1, 4).map((x) => Math.min(255, +x).toString(16).padStart(2, '0')).join('');
    return COLOR_NAMES[s] || null;
  }
  /** "fill:#f9f,stroke:#333,stroke-width:4px" → { fill, stroke, color } (commas inside rgb() kept). */
  function styles(s) {
    const out = {};
    for (const part of String(s).replace(/;\s*$/, '').split(/,(?![^(]*\))/)) {
      const k = part.indexOf(':');
      if (k < 0) continue;
      const name = part.slice(0, k).trim().toLowerCase(), c = colour(part.slice(k + 1));
      if (c && (name === 'fill' || name === 'stroke' || name === 'color')) out[name] = c;
    }
    return out;
  }
  /** The statements of the text with their line numbers: split on ; outside quotes and brackets, comments left out. */
  function statements(text) {
    const out = [], lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    let title = null, i0 = 0;
    const first = lines.findIndex((l) => l.trim());
    if (first >= 0 && lines[first].trim() === '---') {   // front matter
      const close = lines.findIndex((l, k) => k > first && l.trim() === '---');
      if (close > 0) {
        for (const l of lines.slice(first + 1, close)) { const m = /^\s*title\s*:\s*(.+)$/.exec(l); if (m) title = m[1].trim().replace(/^["']|["']$/g, ''); }
        i0 = close + 1;
      }
    }
    for (let n = i0; n < lines.length; n++) {
      let l = lines[n];
      if (/^\s*%%/.test(l)) continue;
      let depth = 0, quote = false, cur = '';
      for (let k = 0; k < l.length; k++) {
        const ch = l[k];
        if (ch === '"') quote = !quote;
        else if (!quote && '[({'.includes(ch)) depth++;
        else if (!quote && '])}'.includes(ch)) depth = Math.max(0, depth - 1);
        if (!quote && !depth && ch === '%' && l[k + 1] === '%') break;
        if (!quote && !depth && ch === ';') { if (cur.trim()) out.push({ line: n + 1, s: cur.trim() }); cur = ''; continue; }
        cur += ch;
      }
      if (cur.trim()) out.push({ line: n + 1, s: cur.trim() });
    }
    return { list: out, title };
  }

  function parse(text) {
    const res = { direction: 'TD', title: null, nodes: [], edges: [], errors: [], warnings: [] };
    const say = (list, line, code, vars = {}) => list.push({ line, code, vars, message: MESSAGES[code](vars) });
    const { list, title } = statements(text);
    res.title = title;
    if (!list.length) return res;
    const head = list[0], hm = /^(graph|flowchart)\b\s*(\S+)?\s*(.*)$/i.exec(head.s);
    if (!hm) {
      const k = KINDS.exec(head.s);
      say(res.errors, head.line, k ? 'kind' : 'header', k ? { word: k[1] } : {});
      return res;
    }
    const dir = (hm[2] || 'TD').toUpperCase();
    if (!['TD', 'TB', 'BT', 'LR', 'RL'].includes(dir)) say(res.errors, head.line, 'direction', { dir: hm[2] });
    else res.direction = dir === 'TB' ? 'TD' : dir;
    if (hm[3] && hm[3].trim()) list.splice(1, 0, { line: head.line, s: hm[3].trim() });
    const nodes = new Map(), classes = {}, assigned = [], styled = [], linkStyled = [];
    let depth = 0, warnedSub = false;
    const touch = (r, line) => {
      let n = nodes.get(r.key);
      if (!n) {
        if (nodes.size >= MAX) { if (!res.errors.some((e) => e.code === 'too_many')) say(res.errors, line, 'too_many', { max: MAX }); return null; }
        n = { key: r.key, shape: 'box', text: r.key, fill: null, stroke: null };
        nodes.set(r.key, n);
      }
      if (r.shape) { n.shape = r.shape; n.text = r.text == null ? r.key : r.text; }
      else if (r.text != null) n.text = r.text;
      if (r.cls) assigned.push([[r.key], r.cls]);
      return n;
    };
    for (const st of list.slice(1)) {
      const s = st.s;
      let m;
      if (/^subgraph\b/i.test(s)) { depth++; if (!warnedSub) { say(res.warnings, st.line, 'subgraph'); warnedSub = true; } continue; }
      if (/^end$/i.test(s)) { if (depth) depth--; else say(res.warnings, st.line, 'end'); continue; }
      if (/^(direction\s+\w+|click\s|accTitle\s*:|accDescr\s*[:{]|title\s)/i.test(s)) continue;
      if ((m = /^classDef\s+([\w,-]+)\s+(.+)$/i.exec(s))) { for (const c of m[1].split(',')) classes[c.trim()] = styles(m[2]); continue; }
      if ((m = /^class\s+(.+?)\s+([\w-]+)$/i.exec(s))) { assigned.push([m[1].split(',').map((x) => x.trim()), m[2]]); continue; }
      if ((m = /^style\s+(\S+)\s+(.+)$/i.exec(s))) { styled.push([m[1], styles(m[2])]); continue; }
      if ((m = /^linkStyle\s+(default|[\d,\s]+?)\s+(.+)$/i.exec(s))) { linkStyled.push([m[1], styles(m[2])]); continue; }
      chain(s, st.line);
    }
    if (depth) say(res.warnings, list[list.length - 1].line, 'subgraph_open');
    function chain(s, line) {
      let i = 0, prev = null, pending = null;
      for (;;) {
        const group = [];
        for (;;) {
          const r = L.node(s, i);
          if (r && r.error) { say(res.errors, line, r.error, r.vars); return; }
          if (!r) break;
          const n = touch(r, line);
          if (!n) return;
          group.push(n.key);
          i = r.end;
          const k = /^\s*&\s*/.exec(s.slice(i));
          if (!k) break;
          i += k[0].length;
        }
        if (!group.length) {
          if (pending) say(res.errors, line, 'link_end');
          else if (L.link(s, i)) say(res.errors, line, 'link_start');
          else say(res.errors, line, 'unexpected', { text: s.slice(i, i + 16).trim() });
          return;
        }
        if (pending && !pending.invisible) {
          for (const a of prev) for (const b of group) {
            const both = pending.start && pending.head, from = !pending.head && pending.start ? b : a, to = from === a ? b : a;
            res.edges.push({ from, to, text: pending.text, line: pending.line, head: both ? 'both' : pending.head || pending.start ? 'end' : 'none', color: null, at: line });
          }
        }
        const ln = L.link(s, i);
        if (ln && ln.error) { say(res.errors, line, ln.error, ln.vars); return; }
        if (!ln) {
          const rest = s.slice(i).trim();
          if (rest) say(res.errors, line, 'unexpected', { text: rest.slice(0, 16) });
          return;
        }
        prev = group; pending = ln; i = ln.end;
      }
    }
    for (const [keys, cls] of assigned) for (const k of keys) { const n = nodes.get(k), c = classes[cls]; if (n && c) Object.assign(n, pick(c)); }
    for (const [k, st] of styled) { const n = nodes.get(k); if (n) Object.assign(n, pick(st)); }
    for (const [which, st] of linkStyled) {
      if (!st.stroke) continue;
      const idx = /default/i.test(which) ? res.edges.map((e, i) => i) : which.split(',').map((x) => +x.trim()).filter((x) => Number.isInteger(x));
      for (const i of idx) if (res.edges[i]) res.edges[i].color = st.stroke;
    }
    res.nodes = [...nodes.values()];
    return res;
  }
  const pick = (st) => { const o = {}; if (st.fill) o.fill = st.fill; if (st.stroke) o.stroke = st.stroke; return o; };
  return { parse, MESSAGES, styles, colour };
});
