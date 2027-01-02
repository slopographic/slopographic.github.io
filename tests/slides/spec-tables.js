/* Slop Slides: Insert table, a cell edited in place (Tab to the next cell, Tab in the last cell adds a row), rows and
   columns from the right-click menu, each one undo step.
   Covers: slides/js/ui/tables.js, slides/js/ui/textedit.js, slides/js/render/table.js, slides/js/render/scene.js,
   slides/js/ui/canvas-view.js, slides/js/io/pptx.js, slides/css/app.css */
(function () {
  'use strict';
  const { describe, it, expect, waitFor } = SlopTest;
  let w;
  const ta = () => w.document.getElementById('editor');
  const tbl = () => w.SS.app.slide().objects.find((o) => o.type === 'table');
  const text = (r, c) => w.SS.objects.plain(tbl().cells[r][c].text);
  function ptr(type, x, y) {
    const c = w.SS.stage.toClient(x, y);
    w.SS.stage.cv.dispatchEvent(new w.PointerEvent(type, { clientX: c.x, clientY: c.y, bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
  }
  describe('tables', () => {
    it('Insert table: the grid inserts a table of the size clicked', async () => {
      w = await ST.open('../../slides/');
      w.SS.ops.newSlide();
      w.document.getElementById('insTable').click();
      await waitFor(() => w.document.querySelectorAll('.sl-tgrid-cell').length === 64, { timeout: 3000 });
      w.document.querySelector('.sl-tgrid-cell[data-r="3"][data-c="4"]').click();
      const t = tbl();
      expect(t.cells.length).toBe(3);
      expect(t.cells[0].length).toBe(4);
      expect(w.SS.app.sel).toEqual([t.id]);
    }, { timeout: 30000 });
    it('a double-click opens the cell under the pointer; Tab moves on and adds a row after the last cell', () => {
      const t = tbl(), q = w.SS.tableScene.cells(t).find((x) => x.r === 1 && x.c === 2);
      const x = t.x + q.x + q.w / 2, y = t.y + q.y + q.h / 2;
      ptr('pointerdown', x, y); ptr('pointerup', x, y);
      ptr('pointerdown', x, y); ptr('pointerup', x, y);
      expect(w.SS.textEdit.cell).toEqual({ r: 1, c: 2 });
      ta().value = 'Plums';
      ta().dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      expect(text(1, 2)).toBe('Plums');
      expect(w.SS.textEdit.cell).toEqual({ r: 1, c: 3 });
      w.SS.textEdit.commit();
      w.SS.tables.edit(tbl(), { r: 2, c: 3 });
      ta().value = 'Last';
      ta().dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      expect(tbl().cells.length).toBe(4);
      expect(w.SS.textEdit.cell).toEqual({ r: 3, c: 0 });
      ta().dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      expect(text(2, 3)).toBe('Last');
    });
    it('the right-click menu inserts and deletes rows and columns, one undo step each', () => {
      const t = tbl(), h0 = t.h;
      const items = w.SS.ctxmenu.objectItems([t], { x: t.x + 5, y: t.y + 5 });
      const sub = items.find((i) => i && i.label === 'Rows and columns').sub;
      sub.find((i) => i.label === 'Insert column right').act();
      expect(tbl().cells[0].length).toBe(5);
      sub.find((i) => i.label === 'Insert row above').act();
      expect(tbl().cells.length).toBe(5);
      expect(tbl().h).toBeGreaterThan(h0);
      w.SS.app.undo();
      expect(tbl().cells.length).toBe(4);
      w.SS.app.undo();
      expect(tbl().cells[0].length).toBe(4);
      w.SS.tables.remove(tbl(), 'col', 0);
      expect(tbl().cells[0].length).toBe(3);
      expect(text(1, 1)).toBe('Plums');
      ST.close(w);
    });
  });
})();
