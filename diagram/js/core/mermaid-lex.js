/* Slop Diagram: the words of a Mermaid flowchart statement. Pure, no DOM; a UMD module (window.SlopDiagram.mermaidLex).
 * Written for this app from Mermaid's documented flowchart syntax (mermaid.js.org/syntax/flowchart.html); no Mermaid code.
 *   node(s, i) → { key, shape, text, cls, end } | null (no box name here) | { error: code, vars }
 *       A, A[box], A(rounded), A([stadium]), A[[subroutine]], A[(cylinder)], A((circle)), A(((double circle))),
 *       A{diamond}, A{{hexagon}}, A>note], A[/lean/], A[\lean\], A[/trapezoid\], and A@{ shape: …, label: "…" };
 *       a text in "quotes" may hold brackets; :::class after it
 *   link(s, i) → { line, start, head, text, invisible, end } | null | { error }   start, head: an arrow at the start, at the
 *       end; end: the index after the link
 *       -->  ---  -.->  -.-  ==>  ===  <-->  --o  --x  ~~~  and longer ones (--->), with a text -->|text| or -- text -->,
 *       -. text .->, == text ==>
 *   decode(text)  a Mermaid text as plain text: quotes and `markdown` marks off, <br> a line break, #quot; and &amp; codes
 * Shapes this app has no own drawing for map to the nearest one (hexagon → diamond, stadium → rounded, lean → box). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopDiagram = root.SlopDiagram || {}).mermaidLex = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const ID = /[A-Za-z0-9_À-￿]/;
  // openers, longest first: [open, closers, shape]
  const OPEN = [['(((', [')))'], 'circle'], ['((', ['))'], 'circle'], ['([', ['])'], 'rounded'], ['[(', [')]'], 'cylinder'], ['[[', [']]'], 'box'],
    ['{{', ['}}'], 'diamond'], ['[/', ['/]', '\\]'], 'box'], ['[\\', ['\\]', '/]'], 'box'], ['>', [']'], 'note'], ['[', [']'], 'box'], ['(', [')'], 'rounded'], ['{', ['}'], 'diamond']];
  const NEW_SHAPES = { box: /^(rect|rectangle|proc|process|square|lean-r|lean-l|lean-right|lean-left|in-out|out-in|trap-t|trap-b|priority|manual|fr-rect|div-rect|subproc|subprocess|framed-rectangle|div-proc|lin-rect|lin-proc|win-pane|internal-storage|st-rect|procs|processes|stacked-rectangle|tag-rect|tag-proc|tagged-rectangle|bow-rect|stored-data|curv-trap|display|sl-rect|manual-input|text|fork|join|hourglass|collate|bolt|com-link|lightning-bolt|delay|half-rounded-rectangle|notch-pent|loop-limit|tri|triangle|extract|flip-tri|flipped-triangle|manual-file)$/,
    rounded: /^(rounded|event|stadium|pill|terminal)$/, diamond: /^(diam|diamond|decision|question|hex|hexagon|prepare)$/,
    circle: /^(circle|circ|sm-circ|small-circle|start|dbl-circ|double-circle|fr-circ|framed-circle|stop|f-circ|filled-circle|cross-circ|crossed-circle|summary|junction)$/,
    cylinder: /^(cyl|cylinder|database|db|h-cyl|horizontal-cylinder|das|lin-cyl|disk|lined-cylinder)$/,
    note: /^(notch-rect|card|notched-rectangle|doc|document|docs|documents|st-doc|stacked-document|lin-doc|lined-document|tag-doc|tagged-document|brace|brace-l|comment|brace-r|braces|flag|paper-tape|odd|anchor)$/ };
  const err = (code, vars = {}) => ({ error: code, vars });
  const skip = (s, i) => { while (i < s.length && (s[i] === ' ' || s[i] === '\t')) i++; return i; };

  const NAMED = { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'", nbsp: ' ', semi: ';', num: '#' };
  function decode(raw) {
    let s = String(raw == null ? '' : raw).trim();
    if (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"') s = s.slice(1, -1);
    if (s.length >= 2 && s[0] === '`' && s[s.length - 1] === '`') s = s.slice(1, -1);
    s = s.replace(/<br\s*\/?>/gi, '\n')
      .replace(/#(\d+);/g, (m, n) => String.fromCodePoint(Math.min(0x10ffff, +n)))
      .replace(/#([a-z]+);/gi, (m, n) => (NAMED[n.toLowerCase()] != null ? NAMED[n.toLowerCase()] : m))
      .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Math.min(0x10ffff, +n)))
      .replace(/&([a-z]+);/gi, (m, n) => (NAMED[n.toLowerCase()] != null ? NAMED[n.toLowerCase()] : m));
    return s.split('\n').map((l) => l.trim()).join('\n').trim();
  }
  /** The text between an opener and its closer from i: a "quoted" text may hold the closer. → { text, end } | error */
  function inside(s, i, open, closers) {
    let j = skip(s, i);
    if (s[j] === '"') {
      const q = s.indexOf('"', j + 1);
      if (q < 0) return err('quote');
      const k = skip(s, q + 1), c = closers.find((x) => s.startsWith(x, k));
      if (c) return { text: s.slice(j, q + 1), end: k + c.length };
      // a quote inside the text that is not the end of it: read to the closer instead
    }
    let best = -1, len = 0;
    for (const c of closers) { const at = s.indexOf(c, i); if (at >= 0 && (best < 0 || at < best)) { best = at; len = c.length; } }
    if (best < 0) return err('unclosed', { open, close: closers[0] });
    return { text: s.slice(i, best), end: best + len };
  }
  /** A@{ shape: x, label: "y" } (Mermaid 11). */
  function atShape(s, i) {
    const close = s.indexOf('}', i);
    if (close < 0) return err('unclosed', { open: '@{', close: '}' });
    const body = s.slice(i + 2, close), out = { shape: 'box', text: null };
    for (const m of body.matchAll(/(\w+)\s*:\s*("(?:[^"]*)"|[^,]+)/g)) {
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (k === 'shape') { const name = v.replace(/"/g, '').toLowerCase(); out.shape = Object.keys(NEW_SHAPES).find((sh) => NEW_SHAPES[sh].test(name)) || 'box'; }
      if (k === 'label') out.text = v;
    }
    return Object.assign(out, { end: close + 1 });
  }
  function node(s, i) {
    i = skip(s, i);
    let j = i;
    while (j < s.length && ID.test(s[j])) j++;
    if (j === i) return null;
    const key = s.slice(i, j);
    let shape = null, text = null, end = j;
    if (s.startsWith('@{', j)) {
      const r = atShape(s, j);
      if (r.error) return r;
      ({ shape, text, end } = r);
    } else {
      const o = OPEN.find(([op]) => s.startsWith(op, j));
      if (o) {
        const r = inside(s, j + o[0].length, o[0], o[1]);
        if (r.error) return r;
        shape = o[2]; text = r.text; end = r.end;
      }
    }
    let cls = null;
    const m = /^:::([\w-]+)/.exec(s.slice(end));
    if (m) { cls = m[1]; end += m[0].length; }
    return { key, shape, text: text == null ? null : decode(text), cls, end };
  }

  const FULL = [
    [/^(={2,})(>|o(?![\w])|x(?![\w]))/, 'thick', true], [/^={3,}(?![>=])/, 'thick', false],
    [/^-\.+-(>|o(?![\w])|x(?![\w]))/, 'dashed', true], [/^-\.+-(?![>\w.-])/, 'dashed', false],
    [/^(-{2,})(>|o(?![\w])|x(?![\w]))/, 'solid', true], [/^-{3,}(?![>-])/, 'solid', false],
  ];
  // the text forms: an opener, the text, a closer
  const TEXTED = [[/^--(?![-.>])/, /(-{2,})(>|o(?![\w])|x(?![\w]))|-{3,}/, 'solid'], [/^==(?![=>])/, /(={2,})(>|o(?![\w])|x(?![\w]))|={3,}/, 'thick'],
    [/^-\.(?![.-])/, /\.-+(>)?/, 'dashed']];
  function link(s, i) {
    i = skip(s, i);
    let start = false, j = i;
    if (s[j] === '<' && /^<(-|=)/.test(s.slice(j))) { start = true; j++; }
    else if ((s[j] === 'o' || s[j] === 'x') && /^[ox](--|==|-\.)/.test(s.slice(j))) { start = true; j++; }
    const rest = s.slice(j);
    if (/^~{3,}/.test(rest)) { const m = /^~{3,}/.exec(rest); return { invisible: true, line: 'solid', start: false, end: j + m[0].length, head: false, text: '' }; }
    for (const [re, line, head] of FULL) {
      const m = re.exec(rest);
      if (!m) continue;
      let end = j + m[0].length, text = '';
      const k = skip(s, end);
      if (s[k] === '|') {
        const q = s.indexOf('|', k + 1);
        if (q < 0) return err('unclosed', { open: '|', close: '|' });
        text = decode(s.slice(k + 1, q)); end = q + 1;
      }
      return { line, start, head, text, end };
    }
    for (const [open, close, line] of TEXTED) {
      const m = open.exec(rest);
      if (!m) continue;
      const from = j + m[0].length, c = close.exec(s.slice(from));
      if (!c) return err('link_text', { open: m[0] });
      return { line, start, head: line === 'dashed' ? !!c[1] : !!c[2], text: decode(s.slice(from, from + c.index)), end: from + c.index + c[0].length };
    }
    return start ? err('unexpected', { text: s.slice(i, i + 12) }) : null;
  }
  return { node, link, decode, NEW_SHAPES };
});
