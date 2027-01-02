/* Slop PDF form answers: they stay on a page after its text is edited (the page then shows a derived copy of its file,
   editor/text-strip.js, and the answers are kept under the opened file), in the saved file and in the Forms panel (one
   list, not one per copy); a stored tab keeps them and its copies' link to the opened file when its file ids change; a
   field's /MaxLen holds in the panel and in the saved file (pdf-lib refuses a longer text and kept nothing); the Forms and
   Metadata panels follow undo; answers kept for a file are drawn on the page before the Forms panel has read its fields;
   a derived copy is no file of its own in Organize ▸ Files and the captions, and is saved only while a page shows it.
   Covers: pdf/js/io/forms.js, pdf/js/tools/doc-panels.js, pdf/js/io/export.js, pdf/js/io/doc-state.js, pdf/js/core/pdfjs.js,
     pdf/js/io/ocg.js, pdf/js/ui/ai-commands.js, pdf/js/editor/text-strip.js, pdf/js/core/model.js, pdf/js/io/session.js,
     pdf/js/tools/organize-panel.js, pdf/js/organize/grid.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor } = SlopTest;
  const doc = () => PT.win.document;
  const makeForm = () => PT.makePdf([{ text: 'Form', w: 400, h: 400 }], { form: (d, form, pages) => {
    const p = pages[0];
    form.createTextField('name').addToPage(p, { x: 20, y: 300, width: 200, height: 24 });
    const zip = form.createTextField('zip'); zip.setMaxLength(5); zip.addToPage(p, { x: 20, y: 250, width: 80, height: 24 });
  } });
  const valOf = (out, n) => out.fields[n].find((w) => w.type).value;
  const fill = (fid, vals) => PT.E.commit('Fill', (st) => { st.forms[fid] = Object.assign({}, st.forms[fid] || {}, vals); });
  /** Takes the word "Form" off page 1 (a derived copy of its file) and points the page at the copy, one undo step. */
  async function editText() {
    const E = PT.E, X = PT.SP.editor._.strip, p = E.state.pages[0];
    await E.libs();
    const r = await X.take(p, [{ x0: 20, x1: 62, y: 20, fs: 18 }]);
    expect(!!r.to).toBe(true, 'the text could be taken off the page');
    E.commit('Edit text', (st) => { X.use(st.pages[0], r.to); });
    return r.to;
  }

  describe('form answers', () => {
    it('stay on a page, in the saved file and in one Forms list after the page\'s text is edited', async () => {
      if (!PT.SP) await PT.boot();
      PT.reset();
      const E = PT.E, f = await PT.open(await makeForm(), 'form.pdf');
      fill(f.id, { name: 'Ann' });
      const to = await editText();
      expect(E.state.pages[0].f).toBe(to);
      expect(E.formRoot(to)).toBe(f.id);
      expect(E.formKey(to)).toBe(E.formKey(f.id), 'the copy draws the same answers');
      const out = await PT.read(await E.build());
      expect(valOf(out, 'name')).toBe('Ann');
      expect(out.pages[0].text.includes('Form')).toBe(false);
      PT.A.setTool('forms');
      await waitFor(() => doc().querySelectorAll('#props .form-field').length === 2);
      expect(doc().querySelectorAll('#props .form-file').length).toBe(1, 'the copy is not listed as a second form');
      const inp = [...doc().querySelectorAll('#props .form-field')].find((w) => w.title === 'name').querySelector('input');
      expect(inp.value).toBe('Ann');
      inp.value = 'Bea'; inp.dispatchEvent(new PT.win.Event('input'));
      expect(E.state.forms[f.id].name).toBe('Bea', 'the panel writes under the opened file');
      expect(valOf(await PT.read(await E.build()), 'name')).toBe('Bea');
    }, { timeout: 60000 });

    it('a stored tab whose file ids change keeps its answers and its copy\'s opened file', async () => {
      const E = PT.E, D = PT.SP.docs, rec = D.list().find((d) => d.live);
      const root = E.formRoot(E.state.pages[0].f);
      const back = await D.load(D.fromState(D.serialize(rec)));
      try {
        const files = [...back.files.values()], copy = files.find((x) => x.derived), orig = files.find((x) => !x.derived);
        expect(!!copy && !!orig).toBe(true);
        expect(orig.id === root).toBe(false, 'the live tab holds the old id');
        expect(copy.derived.from).toBe(orig.id);
        expect(back.state.pages[0].f).toBe(copy.id);
        expect(back.state.forms[orig.id].name).toBe('Bea');
        expect(back.state.forms[root]).toBe(undefined);
      } finally { back.files.forEach((x) => x.doc.destroy()); }
    }, { timeout: 60000 });

    it('a derived copy is not a file of its own: one Files row, plain captions, saved only while a page shows it', async () => {
      const E = PT.E, A = PT.A, D = PT.SP.docs, rec = () => D.list().find((d) => d.live);
      A.showGrid();
      A.setTool('organize');
      const rows = await waitFor(() => { const r = doc().querySelectorAll('#props .file-item'); return r.length ? r : null; });
      expect(rows.length).toBe(1);
      expect(rows[0].querySelector('.fi-meta').textContent).toBe('1/1 p');
      const cap = await waitFor(() => { const c = doc().querySelector('#grid .thumb .psrc'); return c && c.textContent ? c : null; });
      expect(cap.textContent).toBe('p1');
      expect(D.serialize(rec()).files.length).toBe(2, 'the opened file and the copy page 1 shows');
      expect(E.serialize().files.filter((x) => x.derived).length).toBe(1);
      A.undo(); A.undo(); // Bea, then the text edit: page 1 shows the opened file again
      expect(E.state.pages[0].f).toBe(E.formRoot(E.state.pages[0].f));
      expect(D.serialize(rec()).files.length).toBe(1, 'a copy only the redo steps point at is not saved');
      expect(E.serialize().files.length).toBe(1);
      A.redo(); A.redo();
      expect(E.state.forms[E.formRoot(E.state.pages[0].f)].name).toBe('Bea');
    }, { timeout: 60000 });

    it('the Forms and Metadata panels show the value after undo', async () => {
      const E = PT.E, A = PT.A, f = [...E.files.values()].find((x) => !x.derived);
      const inp = () => [...doc().querySelectorAll('#props .form-field')].find((w) => w.title === 'name').querySelector('input');
      A.setTool('forms');
      await waitFor(() => doc().querySelectorAll('#props .form-field').length === 2);
      expect(inp().value).toBe('Bea');
      A.undo();
      expect(E.state.forms[f.id].name).toBe('Ann');
      expect(inp().value).toBe('Ann', 'the undone answer leaves the input');
      A.setTool('metadata');
      const title = await waitFor(() => doc().querySelector('#props input'));
      title.value = 'Typed'; title.dispatchEvent(new PT.win.Event('input'));
      expect(E.state.meta.title).toBe('Typed');
      A.undo();
      expect(doc().querySelector('#props input').value).toBe(E.state.meta.title || '');
      expect(doc().querySelector('#props input').value === 'Typed').toBe(false);
      A.setTool('organize');
    }, { timeout: 60000 });

    it('a field\'s MaxLen holds in the panel and in the saved file', async () => {
      PT.reset();
      const E = PT.E, f = await PT.open(await makeForm(), 'zip.pdf');
      const zip = (await E.loadFields(f)).find((x) => x.name === 'zip');
      expect(zip.maxLen).toBe(5);
      PT.A.setTool('forms');
      await waitFor(() => doc().querySelectorAll('#props .form-field').length === 2);
      expect([...doc().querySelectorAll('#props .form-field')].find((w) => w.title === 'zip').querySelector('input').maxLength).toBe(5);
      fill(f.id, { zip: '12345-6789' }); // the assistant or an older saved state: longer than the field takes
      expect(valOf(await PT.read(await E.build()), 'zip')).toBe('12345');
      fill(f.id, { zip: '54321' });
      expect(valOf(await PT.read(await E.build()), 'zip')).toBe('54321');
      PT.A.setTool('organize');
    }, { timeout: 60000 });

    it('answers kept for a file are drawn before its fields are read', async () => {
      PT.reset();
      const E = PT.E, f = await PT.open(await makeForm(), 'restored.pdf');
      expect(f.fields).toBe(undefined);
      fill(f.id, { name: 'Cleo' });
      await E.renderToCanvas(f, 0, 0.5);
      const w = f.fields.find((x) => x.name === 'name').widgets[0];
      expect(f.doc.annotationStorage.getValue(w.id, {}).value).toBe('Cleo');
    }, { timeout: 60000 });
  });
})();
