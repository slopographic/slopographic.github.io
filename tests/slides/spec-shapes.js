/* Slop Slides: the Shapes menu inserts every shape the model draws; a line has an outline and no fill, and PPTX export
   writes the matching preset geometry.
   Covers: slides/js/ui/ops.js, slides/js/ui/toolbar.js, slides/js/ui/commands.js, slides/js/ui/ctxmenu.js, slides/js/manifest.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor } = SlopTest;
  let w;
  describe('shapes', () => {
    it('the Shapes button lists all thirteen shapes and inserts the one picked', async () => {
      w = await ST.open('../../slides/');
      w.SS.ops.newSlide();
      w.document.getElementById('insShape').click();
      await waitFor(() => w.document.querySelectorAll('.smb-menu [role="menuitem"], .smb-menu [role="menuitemradio"]').length === 13, { timeout: 3000 });
      const row = [...w.document.querySelectorAll('.smb-menu [role^="menuitem"]')].find((r) => r.textContent.includes('Star'));
      expect(row.querySelector('svg')).toBeTruthy();
      row.click();
      const o = w.SS.app.selObjs()[0];
      expect(o.shape).toBe('star5');
      expect(o.fill).toBeTruthy();
    }, { timeout: 30000 });
    it('every kind inserts; a line and an arrow line have an outline and no fill', () => {
      w.SS.objects.SHAPES.forEach((k) => {
        const o = w.SS.ops.addShape(k);
        expect(o.shape).toBe(k);
        if (k === 'line' || k === 'arrowLine') { expect(o.fill).toBe(null); expect(!!o.stroke).toBe(true); }
        if (k === 'arrowLine') expect(o.stroke.tail).toBe('arrow');
      });
      expect(w.SlopCmd.list().some((c) => c.id === 'insert.shape.rightArrow' && c.title === 'Insert right arrow')).toBe(true);
      const empty = w.SS.ctxmenu.emptyItems().find((x) => x && x.label === 'Add shape');
      expect(empty.sub.length).toBe(13);
    });
    it('PPTX export writes each shape with its preset geometry', async () => {
      const r = await w.SS.pptx.write(w.SS.app.deck);
      const Z = await import('../../shared/office/zip.js');
      const files = await Z.readZip(r.blob);
      const n = w.SS.app.idx + 1, slide = Z.readText(files, 'ppt/slides/slide' + n + '.xml');
      ['star5', 'rightArrow', 'hexagon', 'line', 'wedgeRectCallout'].forEach((g) => expect(slide).toContain('prst="' + g + '"'));
      ST.close(w);
    }, { timeout: 30000 });
  });
})();
