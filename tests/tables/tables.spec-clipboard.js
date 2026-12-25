/* Slop Tables: copy, cut and paste of cells through the browser's clipboard events. A whole column or the whole sheet
 * copies its used part; a cut moves formulas as they are, and formulas that pointed at the cut cells follow them.
 * Covers: tables/js/ui/actions.js, tables/js/engine/printer.js, tables/js/ui/buffer.js, tables/js/ui/history.js, tables/js/ui/history-scope.js */
(function () {
  'use strict';
  const { describe, it, expect } = SlopTest;
  const T = () => TB.T, doc = () => TB.doc;
  const MAX_ROWS = 1048576, MAX_COLS = 16384;
  /** Fires copy or cut the way Ctrl+C or Ctrl+X does; returns the text put on the clipboard. */
  const clip = (type) => {
    const dt = new TB.win.DataTransfer();
    doc().getElementById('grid').dispatchEvent(new TB.win.ClipboardEvent(type, { clipboardData: dt, bubbles: true, cancelable: true }));
    return dt.getData('text/plain');
  };
  const paste = (ref, text) => {
    T().select(ref);
    const dt = new TB.win.DataTransfer();
    dt.setData('text/plain', text);
    doc().getElementById('grid').dispatchEvent(new TB.win.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  };
  const formula = (ref) => { const p = /^([A-Z]+)(\d+)$/.exec(ref), c = p[1].charCodeAt(0) - 65, r = Number(p[2]) - 1; const cell = T().sheet.get(r, c); return cell && cell.f; };

  describe('copying a whole column or the whole sheet', () => {
    it('a column-header selection copies its used cells and pastes them', async () => {
      await TB.boot();
      for (const [ref, v] of [['A1', '1'], ['A2', '2'], ['A3', '3']]) T().setCell(ref, v);
      T().S.sel = { r: 0, c: 0, er: MAX_ROWS - 1, ec: 0 }; // what a click on the column header A selects
      expect(clip('copy')).toBe('1\n2\n3');
      paste('C1', '1\n2\n3');
      expect(T().value('C1')).toBe(1);
      expect(T().value('C3')).toBe(3);
    });
    it('Ctrl+A then copy takes the used part of the sheet, and cut clears it', () => {
      T().command('edit.selectAll');
      expect(T().S.sel.er).toBe(MAX_ROWS - 1);
      expect(T().S.sel.ec).toBe(MAX_COLS - 1);
      expect(clip('copy')).toBe('1\t\t1\n2\t\t2\n3\t\t3');
      expect(clip('cut')).toBe('1\t\t1\n2\t\t2\n3\t\t3');
      expect(T().value('A1')).toBe(null);
      T().undo();
      expect(T().value('A1')).toBe(1);
    });
  });

  describe('cut and paste moves formulas', () => {
    it('the moved formula keeps its references, and a formula that pointed at the cut cell follows it', async () => {
      await TB.boot();
      T().setCell('B1', '10');
      T().setCell('A1', '=B1*2');
      T().setCell('C1', '=A1');
      T().select('A1');
      const text = clip('cut');
      paste('A3', text);
      expect(formula('A3')).toBe('B1*2');
      expect(T().value('A3')).toBe(20);
      expect(formula('C1')).toBe('A3');
      expect(T().value('C1')).toBe(20);
      T().undo(); // the paste is one step: the formula is gone from A3 and C1 points at A1 again
      expect(formula('A3')).toBe(undefined);
      expect(formula('C1')).toBe('A1');
    });
    it('a copy (not a cut) still shifts relative references', () => {
      T().setCell('A1', '=B1*2');
      T().select('A1');
      paste('A3', clip('copy'));
      expect(formula('A3')).toBe('B3*2');
    });
    it('a CSV table in the shared buffer pastes as cells, and undo takes the whole paste back in one step', () => {
      const SB = TB.win.SlopBuffer, get = SB && SB.get;
      if (!SB) return;
      T().S.clip = null;
      SB.get = () => ({ t: Date.now() + 60000, formats: { 'text/csv': 'name,qty\npear,3' } });
      try { paste('H1', 'ignored'); } finally { SB.get = get; }
      expect([T().value('H1'), T().value('I1'), T().value('H2'), T().value('I2')]).toEqual(['name', 'qty', 'pear', 3]);
      expect(T().S.hist.undo[T().S.hist.undo.length - 1].full).toBe(false);   // a scoped step, not a copy of the workbook
      T().undo();
      expect([T().value('H1'), T().value('I2')]).toEqual([null, null]);
      T().redo();
      expect(T().value('I2')).toBe(3);
    });
  });
})();
