/* Slop Docs — ui/clip-html: the selection as clipboard HTML, and clipboard HTML back into the document. Kept: headings
 * (h1-h3; Title and Subtitle as h1 and h2), bulleted and numbered lists with their level, bold, italic, underline and
 * strikethrough, and (between Slop Docs pages) the paragraph style in a data-style attribute. Ctrl+C, Ctrl+X and Ctrl+V (ui/input.js) and the shared buffer (ui/buffer.js) use it, so text copied
 * inside a document, from Word or from a web page keeps its formatting. Adds SlopDocs.clipHtml. Classic script. */
(function () {
  'use strict';
  const S = window.SlopDocs;
  const E = () => window.SlopDocEngine;
  const O = () => E().O;
  const MARKS = ['b', 'i', 'u', 's'];
  const TAG = { b: 'b', i: 'i', u: 'u', s: 's' };
  const HEAD = { Title: 'h1', Subtitle: 'h2', H1: 'h1', H2: 'h2', H3: 'h3', H4: 'h3', H5: 'h3', H6: 'h3' };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const len = (p) => (p.runs || []).reduce((n, r) => n + r.text.length, 0);

  /** The runs of a paragraph between two offsets, as { t, b, i, u, s }. Objects (pictures, fields) are left out. */
  function sliceRuns(p, from, to) {
    const out = [];
    let pos = 0;
    for (const r of p.runs || []) {
      const s = Math.max(from, pos), e = Math.min(to, pos + r.text.length);
      if (e > s && !r.obj) {
        const o = { t: r.text.slice(s - pos, e - pos) };
        MARKS.forEach((k) => { o[k] = !!r[k]; });
        out.push(o);
      }
      pos += r.text.length;
    }
    return out;
  }
  const runHtml = (r) => MARKS.reduce((s, k) => (r[k] ? '<' + TAG[k] + '>' + s + '</' + TAG[k] + '>' : s), esc(r.t).replace(/\n/g, '<br>'));

  /** The selected paragraphs as { style, list: 'bul' | 'num' | null, lvl, runs }. */
  function picked(blocks, sel, lists) {
    const [a, f] = O().ordered(sel), out = [];
    for (let i = a.b; i <= f.b && i < blocks.length; i++) {
      const p = blocks[i];
      if (!p || p.type !== 'p') continue;
      const l = p.props && p.props.list, def = l && lists && lists[l.id];
      out.push({ style: p.style || 'Normal', list: l ? (def && def.kind === 'number' ? 'num' : 'bul') : null, lvl: l ? l.lvl || 0 : 0,
        runs: sliceRuns(p, i === a.b ? a.o : 0, i === f.b ? f.o : len(p)) });
    }
    return out;
  }

  /** The selection as HTML: a heading tag for a heading, <ul>/<ol> around list items (nested by level), else <p>. */
  function write(blocks, sel, lists) {
    let html = '';
    const open = [];   // the list tags open, one per level
    const close = (n) => { while (open.length > n) html += '</' + open.pop() + '>'; };
    picked(blocks, sel, lists).forEach((p) => {
      const body = p.runs.map(runHtml).join('');
      const ds = p.style === 'Normal' ? '' : ' data-style="' + esc(p.style) + '"';
      if (!p.list) { close(0); const tag = HEAD[p.style] || 'p'; html += '<' + tag + ds + '>' + body + '</' + tag + '>'; return; }
      const tag = p.list === 'num' ? 'ol' : 'ul';
      close(p.lvl + 1);
      if (open.length === p.lvl + 1 && open[p.lvl] !== tag) close(p.lvl);
      while (open.length < p.lvl + 1) { html += '<' + tag + '>'; open.push(tag); }
      html += '<li' + ds + '>' + body + '</li>';
    });
    close(0);
    return html;
  }

  /** The marks an element sets on top of the ones it is in. Inline styles count (Google Docs wraps everything in
   * <b style="font-weight:normal">, Word writes spans with font-weight), so a style that says normal turns a mark off. */
  function marksOf(el, m) {
    const tag = el.localName, st = el.style || {}, out = Object.assign({}, m);
    if (tag === 'b' || tag === 'strong') out.b = true;
    if (tag === 'i' || tag === 'em') out.i = true;
    if (tag === 'u' || tag === 'ins') out.u = true;
    if (tag === 's' || tag === 'strike' || tag === 'del') out.s = true;
    const w = st.fontWeight;
    if (w) out.b = w === 'bold' || w === 'bolder' || Number(w) >= 600;
    if (st.fontStyle) out.i = st.fontStyle === 'italic' || st.fontStyle === 'oblique';
    const d = st.textDecorationLine || st.textDecoration || '';
    if (/underline/.test(d)) out.u = true;
    if (/line-through/.test(d)) out.s = true;
    if (/^none$/.test(d)) { out.u = false; out.s = false; }
    return out;
  }
  /** A paragraph style this document has (a built-in one or one of its own). */
  const known = (name) => E().S.STYLE_ORDER.indexOf(name) >= 0 || !!(S.doc && S.doc.styles && S.doc.styles[name]);
  const BLOCK = /^(p|div|li|h[1-6]|blockquote|pre|tr|ul|ol|table|section|article|header|footer)$/;

  /** Clipboard HTML as paragraphs { style, list, lvl, runs }; style is null for a plain paragraph. Text outside any
   * block is a paragraph of its own, and a <br> starts a new one (as Enter does here). Returns [] for HTML with no text. */
  function read(html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const out = [];
    let cur = null;
    const start = (style, list, lvl) => { cur = { style, list, lvl, runs: [] }; out.push(cur); };
    const walk = (node, m, ctx) => {
      node.childNodes.forEach((c) => {
        if (c.nodeType === 3) {
          const t = c.nodeValue.replace(/[\r\n]+/g, ' ').replace(/ {2,}/g, ' ');
          if (!t.trim() && (!cur || !cur.runs.length)) return;
          if (!cur) start(ctx.style, ctx.list, ctx.lvl);
          cur.runs.push(Object.assign({ t }, m));
          return;
        }
        if (c.nodeType !== 1 || /^(script|style|head|title|meta)$/.test(c.localName)) return;
        const tag = c.localName;
        if (tag === 'br') { start(ctx.style, ctx.list, ctx.lvl); return; }
        if (!BLOCK.test(tag)) { walk(c, marksOf(c, m), ctx); return; }
        let next = ctx;
        if (tag === 'ul' || tag === 'ol') next = Object.assign({}, ctx, { kind: tag === 'ol' ? 'num' : 'bul', depth: ctx.depth + 1 });
        else if (tag === 'li') next = Object.assign({}, ctx, { style: null, list: ctx.kind || 'bul', lvl: Math.min(8, Math.max(0, ctx.depth - 1)) });
        else if (/^h[1-6]$/.test(tag)) next = Object.assign({}, ctx, { style: 'H' + Math.min(3, Number(tag[1])), list: null });
        else if (tag !== 'tr' && tag !== 'table') next = Object.assign({}, ctx, { style: null, list: null });
        const named = c.getAttribute('data-style');
        if (named && known(named)) next = Object.assign({}, next, { style: named });
        cur = null;
        walk(c, marksOf(c, m), next);
        cur = null;
      });
    };
    walk(doc.body, {}, { style: null, list: null, lvl: 0, kind: null, depth: 0 });
    out.forEach((p) => {   // trim the spaces HTML layout leaves at the edges of a block
      const r = p.runs;
      if (r.length) { r[0].t = r[0].t.replace(/^ +/, ''); r[r.length - 1].t = r[r.length - 1].t.replace(/ +$/, ''); }
      p.runs = r.filter((x) => x.t);
    });
    return out.filter((p) => p.runs.length || p.list);
  }

  /** Inserts read() paragraphs at the caret as one edit: one undo step and one layout. Each run keeps its marks on top of
   * the caret's font. Every paragraph after the first takes its style (Normal when it has none) and list; the first
   * takes them only when it lands in an empty paragraph, and keeps the paragraph's style when it has none of its own.
   * Returns false when there was nothing to insert. */
  function insert(paras) {
    if (!paras.length) return false;
    const A = S.A, base = A.baseMarks();
    let blocks = S.doc.blocks, sel = S.sel;
    if (!O().collapsed(sel)) { const res = O().replaceText(blocks, sel, '', {}); blocks = res.blocks; sel = { a: res.pos, f: res.pos }; }
    const b0 = sel.f.b, wasEmpty = !len(blocks[b0] || {});
    const put = (text, marks) => { const res = O().replaceText(blocks, sel, text, marks); blocks = res.blocks; sel = { a: res.pos, f: res.pos }; };
    paras.forEach((p, pi) => {
      if (pi) put('\n', base);
      p.runs.forEach((r) => {
        const m = Object.assign({}, base);
        MARKS.forEach((k) => { delete m[k]; if (r[k]) m[k] = true; });
        put(r.t, m);
      });
    });
    let lists = S.doc.lists || {};
    blocks = blocks.slice();
    paras.forEach((p, pi) => {
      const i = b0 + pi, cur = blocks[i];
      if (!cur || cur.type !== 'p' || (pi === 0 && (!wasEmpty || (!p.style && !p.list)))) return;
      const props = Object.assign({}, cur.props || {});
      delete props.list;
      if (p.list) {
        if (!lists[p.list]) lists = Object.assign({}, lists, { [p.list]: p.list === 'num' ? E().S.numberList() : E().S.bulletList() });
        props.list = { id: p.list, lvl: p.lvl };
      }
      blocks[i] = Object.assign({}, cur, { style: p.style || (pi ? 'Normal' : cur.style), props });
    });
    if (lists !== S.doc.lists) S.doc = Object.assign({}, S.doc, { lists });
    S.edit(blocks, sel, 'paste');
    return true;
  }

  S.clipHtml = { write, read, insert };
})();
