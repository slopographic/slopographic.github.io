/* Slop Diagram: files in, one way only (shared/intake, spec 'diagram': the Open button, Ctrl+O, a drop anywhere on the
 * page, a paste of a file, Slop Drive, another app's Open in…). What opens:
 *   .json                 a diagram saved here (core/model.js)
 *   .svg, .png            a picture exported here: the diagram rides inside it (core/svg.js, core/pngmeta.js); another
 *                         picture is refused in plain words
 *   .mmd, .mermaid, .txt  Mermaid flowchart text, laid out (core/sync.js); .md: its first ```mermaid block
 * With a diagram open, the shared question asks whether to add the file's boxes beside it or open it on its own.
 *   DG.io.register()   take(file, mode) → its name   read(file) → a diagram (throws in plain words)   Classic script. */
(function (g) {
  'use strict';
  const D = g.SlopDiagram, M = D.model, S = () => g.DG.state, V = () => g.DG.view;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const extOf = (name) => (/\.[^.]+$/.exec(String(name || '').toLowerCase()) || [''])[0];
  const baseOf = (name) => String(name || '').replace(/\.(diagram\.)?[^.]+$/i, '').trim();
  /** An error with the page's words for a core code (diagram.err.<code>), else its own message. */
  function says(e) {
    if (e && e.code && g.SlopI18n && g.SlopI18n.has('diagram.err.' + e.code)) return new Error(t('diagram.err.' + e.code, e.vars || {}));
    return e instanceof Error ? e : new Error(String(e));
  }
  /** The first ```mermaid block of a Markdown file (or the whole text when it has none). */
  function mermaidBlock(text) {
    const m = /```\s*mermaid\s*\n([\s\S]*?)```/i.exec(text);
    return m ? m[1] : text;
  }
  function fromMermaid(text) {
    const r = D.sync.fromText(text, null);
    if (r.errors.length) {
      const p = r.errors[0], msg = g.SlopI18n && g.SlopI18n.has('diagram.err.' + p.code) ? t('diagram.err.' + p.code, p.vars) : p.message;
      throw new Error(t('diagram.io.text_error', { n: p.line, msg }));
    }
    return r.doc;
  }
  async function read(file) {
    const ext = extOf(file.name), type = file.type || '';
    let doc;
    try {
      if (ext === '.png' || type === 'image/png') {
        const json = D.pngmeta.read(new Uint8Array(await file.arrayBuffer()), 'slop-diagram');
        if (!json) throw new Error(t('diagram.io.png_plain', { name: file.name }));
        doc = M.parse(json);
      } else {
        const text = await file.text();
        if (ext === '.svg' || type === 'image/svg+xml' || /^\s*<(\?xml|svg)\b/.test(text)) {
          const raw = D.svg.readEmbedded(text);
          if (!raw) throw new Error(t('diagram.io.svg_plain', { name: file.name }));
          doc = M.normalize(raw);
        } else if (ext === '.json' || /^\s*\{/.test(text)) doc = M.parse(text);
        else if (!text.trim()) throw new Error(t('diagram.io.empty_file', { name: file.name }));
        else doc = fromMermaid(ext === '.md' || ext === '.markdown' ? mermaidBlock(text) : text);
      }
    } catch (e) { throw says(e); }
    if (!doc.title || doc.title === 'Untitled diagram') doc.title = baseOf(file.name) || t('diagram.app.untitled');
    return doc;
  }
  /** The file's boxes beside the open diagram (new ids, so nothing is replaced). */
  function addBeside(doc) {
    const cur = S().doc(), b = M.bounds(cur.nodes), nb = M.bounds(doc.nodes);
    if (!nb) return [];
    const dx = b ? b.x + b.w + 80 - nb.x : 0, dy = b ? b.y - nb.y : 0;
    const ids = S().commit(t('diagram.undo.open'), (d) => {
      const map = new Map(), out = [];
      for (const n of doc.nodes) { const c = M.addNode(d, Object.assign({}, n, { id: null, x: n.x + dx, y: n.y + dy })); map.set(n.id, c.id); out.push(c.id); }
      for (const e of doc.edges) { const c = M.addEdge(d, map.get(e.from), map.get(e.to), Object.assign({}, e, { id: null })); if (c) out.push(c.id); }
      return out;
    });
    S().select(ids);
    return ids;
  }
  async function take(file, mode) {
    const doc = await read(file);
    if (mode === 'add' && S().doc().nodes.length) addBeside(doc);
    else S().replace(doc, t('diagram.undo.open'));
    V().fit();
    return file.name;
  }
  function register() {
    const types = ['application/json', 'text/plain', 'text/markdown', 'text/vnd.mermaid', 'image/svg+xml', 'image/png'];
    g.SlopIntake.register({
      id: 'diagram',
      accept: { types, exts: ['.json', '.mmd', '.mermaid', '.txt', '.md', '.markdown', '.svg', '.png'], noun: 'diagram.io.noun' },
      driveAccept: types.concat(['application/x-slop-diagram', 'application/octet-stream']),
      hasOpen: () => S().doc().nodes.length > 0,
      openName: () => S().doc().title,
      labels: { get add() { return t('diagram.io.add_beside'); }, get new() { return t('diagram.io.open_alone'); } },
      process: (file, ctx) => take(file, ctx && ctx.mode),
    });
  }
  g.DG.io = { register, take, read, mermaidBlock, says };
})(window);
