/* Slop PDF form fields on the page: in page view a field has a control over its box (the select tool or the Forms tool),
   typing there fills it as the Forms panel does (one undo step, the saved file has it), a check box ticks with a click,
   the panel names a field by its tooltip (/TU) instead of its internal name, and its Show on page focuses the field there.
   Covers: pdf/js/editor/form-layer.js, pdf/js/io/forms.js, pdf/js/tools/doc-panels.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor } = SlopTest;
  const doc = () => PT.win.document;
  const field = (name) => doc().querySelector('.pf-layer [data-field="' + name + '"]');
  /** One page: f1_01[0] (a text field whose tooltip is "Your name") and agree (a check box). */
  const makeForm = () => PT.makePdf([{ text: 'Form', w: 400, h: 400 }], { form: (d, form, pages) => {
    const L = PT.win.PDFLib, tf = form.createTextField('f1_01[0]');
    tf.addToPage(pages[0], { x: 40, y: 300, width: 200, height: 24 });
    tf.acroField.dict.set(L.PDFName.of('TU'), L.PDFHexString.fromText('Your name'));
    form.createCheckBox('agree').addToPage(pages[0], { x: 40, y: 250, width: 16, height: 16 });
  } });
  const valOf = (out, n) => out.fields[n].find((w) => w.type).value;

  describe('form fields on the page', () => {
    it('a text field and a check box fill on the page, one undo step, and the saved file has them', async () => {
      if (!PT.SP) await PT.boot();
      PT.reset();
      const E = PT.E, f = await PT.open(await makeForm(), 'onpage.pdf');
      PT.A.openPage(E.state.pages[0].id);
      PT.SP.editor.setTool('select');
      const inp = await waitFor(() => field('f1_01[0]'), { timeout: 8000 });
      expect(inp.getAttribute('aria-label')).toBe('Your name');
      const r = inp.getBoundingClientRect(), page = doc().querySelector('.pv-page').getBoundingClientRect(), z = PT.SP.editor.zoom;
      expect(Math.abs((r.left - page.left) / z - 40) < 2 && Math.abs((r.top - page.top) / z - 76) < 2).toBe(true, 'over its box: ' + (r.left - page.left) / z + ',' + (r.top - page.top) / z);
      inp.focus(); inp.value = 'Dana'; inp.dispatchEvent(new PT.win.Event('input', { bubbles: true }));
      expect(E.state.forms[f.id]['f1_01[0]']).toBe('Dana');
      expect(PT.E.undoLabel()).toBe('Fill “Your name”');
      field('agree').click();
      expect(E.state.forms[f.id].agree).toBe(true);
      expect(field('agree').getAttribute('aria-checked')).toBe('true');
      const out = await PT.read(await E.build());
      expect(valOf(out, 'f1_01[0]')).toBe('Dana');
      PT.A.undo();
      expect(field('agree').getAttribute('aria-checked')).toBe('false');
    }, { timeout: 60000 });

    it('the Forms panel names a field by its tooltip, and Show on page focuses it on the page', async () => {
      PT.A.setTool('forms');
      const row = await waitFor(() => [...doc().querySelectorAll('#props .form-field')].find((w) => w.title === 'f1_01[0]'));
      expect(row.textContent).toContain('Your name');
      row.querySelector('button.ff-page').click();
      await waitFor(() => doc().activeElement === field('f1_01[0]'), { timeout: 8000 });
      expect(PT.A.mode).toBe('page');
      PT.A.setTool('organize');
    }, { timeout: 60000 });
  });
})();
