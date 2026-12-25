/* Slop Diagram for the assistant (the AI panel, Ctrl+K forms, macros and WebMCP): SlopCmd commands with argument schemas,
 * loaded on demand by SlopCmd.prepare() (commands.js). Each one is the page's own work (DG.ops, DG.state), one undo step,
 * so the person sees every change; "Undo all AI changes" is the state snapshot (commands.js checkpoint). A box is named by
 * its key (A, B… as in the Mermaid text) or by its text.
 *   new_diagram     mermaid?, title?                 a new diagram, from Mermaid flowchart text or empty
 *   add_box         text, shape, after?, label?       a box, linked from the box `after` (with that link's label)
 *   add_link        from, to, text?, line?, arrows?   set_mermaid  mermaid   (the boxes already drawn keep their place)
 *   update_box      box, text?, shape?, fill?, outline?        update_link  from, to, text?, line?, arrows?, color?
 *   delete_items    boxes[], links[{ from, to }]      tidy_layout  direction?      align_boxes  boxes[], how
 *   export_diagram  format, to                        get_diagram  read-only: the Mermaid text, the boxes and the links */
(function (g) {
  'use strict';
  const C = g.SlopCmd, DG = g.DG, D = g.SlopDiagram, M = D.model;
  if (!C || C.get('diagram.ai.new-diagram')) return;
  const S = DG.state, O = DG.ops, t = (k) => (g.SlopI18n ? g.SlopI18n.t(k) : k);   // the undo steps' names, in the page's language
  const add = C.aiAdder ? C.aiAdder('diagram') : (tool, title, args, run, extra) => Object.assign({ id: 'diagram.ai.' + tool.replace(/_/g, '-'), tool, title, group: 'AI', hidden: true, destructive: false, args,
    run: (a) => run(a || g.SlopCmdArgs.defaults(args)) }, extra);
  const SHAPE = { name: 'shape', type: 'enum', values: M.SHAPES, default: 'box', description: 'box, rounded (start/end), diamond (a decision), circle, cylinder (a database), note' };   // i18n-ignore: for the assistant (English: API)
  const LINE = { name: 'line', type: 'enum', values: M.LINES }, ARROWS = { name: 'arrows', type: 'enum', values: M.HEADS, description: 'none, end (an arrow at the second box), both' };   // i18n-ignore: for the assistant (English: API)
  const BOX = (name, d) => ({ name, type: 'string', maxLength: 400, required: true, description: d || 'a box key (A, B…) or its text' });   // i18n-ignore: for the assistant (English: API)
  /** A box by key, else by its text (any case). */
  function find(q) {
    const doc = S.doc(), s = String(q || '').trim();
    const n = M.byKey(doc, s) || doc.nodes.find((x) => x.text === s) || doc.nodes.find((x) => x.text.toLowerCase() === s.toLowerCase());
    if (!n) throw new Error(`No box is called “${s}”. The boxes: ${doc.nodes.map((x) => `${x.key} (${x.text || 'no text'})`).slice(0, 40).join(', ') || 'none'}.`);
    return n;
  }
  const linkOf = (a, b) => { const doc = S.doc(), x = find(a), y = find(b), e = doc.edges.find((k) => k.from === x.id && k.to === y.id); if (!e) throw new Error(`There is no link from ${x.key} to ${y.key}.`); return e; };
  const said = () => { const doc = S.doc(); return `The diagram has ${doc.nodes.length} boxes and ${doc.edges.length} links.`; };
  function fromText(text) {
    const r = D.sync.fromText(String(text), null);
    if (r.errors.length) throw new Error(r.errors.map((p) => `Line ${p.line}: ${p.message}`).join(' '));
    return r.doc;
  }
  C.register([
    add('new_diagram', 'New diagram', [{ name: 'mermaid', type: 'string', maxLength: 40000, description: 'Mermaid flowchart text (flowchart TD …); empty for a blank diagram' },   // i18n-ignore: for the assistant (English: API)
      { name: 'title', type: 'string', maxLength: 120 }], (a) => {
      const doc = a.mermaid ? fromText(a.mermaid) : M.empty();
      if (a.title) doc.title = a.title;
      S.replace(doc, t('diagram.undo.new'));
      DG.view.fit();
      return said();
    }, { destructive: true, description: 'Start a new diagram (the open one is replaced), drawn and laid out from Mermaid flowchart text when given.' }),   // i18n-ignore: for the assistant (English: API)
    add('add_box', 'Add a box', [{ name: 'text', type: 'string', maxLength: 400, default: '' }, SHAPE, { name: 'after', type: 'string', maxLength: 400, description: 'link from this box (key or text) and place the new one beside it' },   // i18n-ignore: for the assistant (English: API)
      { name: 'label', type: 'string', maxLength: 400, description: 'the text of that link' }], (a) => {   // i18n-ignore: for the assistant (English: API)
      const from = a.after ? find(a.after) : null, id = O.add(a.shape || 'box', { from, text: a.text || '' });
      if (from && a.label) { const e = S.doc().edges.find((k) => k.from === from.id && k.to === id); if (e) S.commit(t('diagram.undo.text'), (d) => { M.edgeById(d, e.id).text = a.label; }); }
      return `Added box ${M.nodeById(S.doc(), id).key}. ` + said();
    }),
    add('add_link', 'Link two boxes', [BOX('from'), BOX('to'), { name: 'text', type: 'string', maxLength: 400 }, LINE, ARROWS], (a) => {
      const x = find(a.from), y = find(a.to);
      S.commit(t('diagram.undo.connect'), (d) => M.addEdge(d, x.id, y.id, { text: a.text || '', line: a.line || 'solid', head: a.arrows || 'end' }));
      return `Linked ${x.key} to ${y.key}. ` + said();
    }),
    add('set_mermaid', 'Set the diagram from Mermaid text', [{ name: 'mermaid', type: 'string', maxLength: 40000, required: true }], (a) => {
      const r = D.sync.fromText(String(a.mermaid), S.doc());
      if (r.errors.length) throw new Error(r.errors.map((p) => `Line ${p.line}: ${p.message}`).join(' '));
      r.doc.title = S.doc().title;
      S.replace(r.doc, t('diagram.undo.text_mode'));
      return said();
    }, { description: 'Replace the boxes and links with the ones in Mermaid flowchart text; boxes with the same key keep their place.' }),   // i18n-ignore: for the assistant (English: API)
    add('update_box', 'Change a box', [BOX('box'), { name: 'text', type: 'string', maxLength: 400 }, Object.assign({}, SHAPE, { default: undefined }),
      { name: 'fill', type: 'color' }, { name: 'outline', type: 'color' }], (a) => {
      const n = find(a.box), patch = {};
      if (a.text != null) patch.text = a.text;
      if (a.shape) patch.shape = a.shape;
      if (a.fill) patch.fill = a.fill;
      if (a.outline) patch.stroke = a.outline;
      S.select(n.id); O.setNodes(patch);
      return `Changed box ${n.key}.`;
    }),
    add('update_link', 'Change a link', [BOX('from'), BOX('to'), { name: 'text', type: 'string', maxLength: 400 }, LINE, ARROWS, { name: 'color', type: 'color' }], (a) => {
      const e = linkOf(a.from, a.to), patch = {};
      if (a.text != null) patch.text = a.text;
      if (a.line) patch.line = a.line;
      if (a.arrows) patch.head = a.arrows;
      if (a.color) patch.color = a.color;
      S.select(e.id); O.setEdges(patch);
      return 'Changed the link.';
    }),
    add('delete_items', 'Delete boxes and links', [{ name: 'boxes', type: 'array', items: { type: 'string' }, maxItems: 500 },
      { name: 'links', type: 'array', items: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' } } }, maxItems: 500 }], (a) => {
      const ids = (a.boxes || []).map((b) => find(b).id).concat((a.links || []).map((l) => linkOf(l.from, l.to).id));
      if (!ids.length) throw new Error('Name the boxes or links to delete.');
      S.select(ids); O.remove();
      return said();
    }),
    add('tidy_layout', 'Tidy up the layout', [{ name: 'direction', type: 'enum', values: M.DIRS, description: 'TD top to bottom, LR left to right, BT, RL' }], (a) => {   // i18n-ignore: for the assistant (English: API)
      if (!O.tidy(a.direction)) throw new Error('The diagram is empty.');
      return `Laid out ${S.doc().direction}.`;
    }),
    add('align_boxes', 'Align or spread boxes', [{ name: 'boxes', type: 'array', items: { type: 'string' }, maxItems: 500, required: true },
      { name: 'how', type: 'enum', values: ['left', 'center', 'right', 'top', 'middle', 'bottom', 'spread-h', 'spread-v'], required: true }], (a) => {
      S.select((a.boxes || []).map((b) => find(b).id));
      const n = /^spread-/.test(a.how) ? O.distribute(a.how.slice(-1)) : O.align(a.how);
      return `Moved ${n || 0} boxes.`;
    }),
    add('export_diagram', 'Export the diagram', [{ name: 'format', type: 'enum', values: DG.out.FORMATS.map((f) => f.id), default: 'svg' },
      { name: 'to', type: 'enum', values: ['drive', 'download', 'both'], default: 'drive' }], async (a) => {
      const out = [];
      if (a.to !== 'download') { const r = await DG.out.saveToDrive(a.format); out.push(`Saved ${r.name} to Slop Drive (id ${r.id})`); }
      if (a.to !== 'drive') out.push(`downloaded ${await DG.out.download(a.format)}`);
      return out.join(' and ') + '.';
    }, { description: 'The diagram as SVG, PNG, the diagram .json or Mermaid text (.mmd), to Slop Drive and/or a download.' }),   // i18n-ignore: for the assistant (English: API)
    add('get_diagram', 'Read the diagram', [], () => {
      const doc = S.doc(), key = (id) => (M.nodeById(doc, id) || {}).key;
      return { title: doc.title, direction: doc.direction, mermaid: D.mermaidWrite.write(doc),
        boxes: doc.nodes.map((n) => ({ box: n.key, text: n.text, shape: n.shape, x: n.x, y: n.y, w: n.w, h: n.h })),
        links: doc.edges.map((e) => ({ from: key(e.from), to: key(e.to), text: e.text, line: e.line, arrows: e.head })) };
    }, { readOnly: true, description: 'The diagram as Mermaid text, with every box (key, text, shape, place) and link.' }),   // i18n-ignore: for the assistant (English: API)
  ]);
})(window);
