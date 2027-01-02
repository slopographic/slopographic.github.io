/* Slop Tables: the Data menu (Sort A → Z and Z → A, Sort range…, Filter, Clear filter) and the column header's sort and
 * filter rows. A sort keeps the header row on top and formulas pointing at their own row, and undoes in one step.
 * Covers: tables/js/ui/data.js, tables/js/ui/data-ops.js, tables/js/ui/commands.js, tables/js/ui/ctxmenu.js, tables/js/ui/ai-ops.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor } = SlopTest;
  const T = () => TB.T, doc = () => TB.doc;
  const dlg = (cls) => doc().querySelector(`.sui-back:not(.sui-out) .${cls}`);
  const press = (cls, label) => [...dlg(cls).querySelectorAll('.sui-foot button')].find((b) => b.textContent === label).click();
  const colA = () => [1, 2, 3, 4, 5].map((r) => T().value('A' + r));
  function fill() {
    [['Item', 'Qty', 'Total'], ['pear', '3'], ['apple', '10'], ['fig', '7'], ['kiwi', '']].forEach((row, r) => row.forEach((v, c) => T().setCell(String.fromCharCode(65 + c) + (r + 1), v)));
    for (let r = 2; r <= 5; r++) T().setCell('C' + r, `=B${r}*2`);
  }

  describe('Data: sort and filter', () => {
    it('the menu bar has a Data menu with sort and filter', async () => {
      await TB.boot();
      fill();
      const b = [...doc().querySelectorAll('.menu-b')].find((x) => x.textContent === 'Data');
      expect(!!b).toBe(true);
      b.click();
      const labels = [...doc().querySelectorAll('.sui-menu .sui-lbl')].map((x) => x.textContent);
      TB.win.SlopUI.closeMenu();
      for (const l of ['Sort A → Z', 'Sort Z → A', 'Sort range…', 'Filter by this column…', 'Clear filter']) expect(labels).toContain(l);
    });

    it('Sort A → Z from a cell sorts its table under the header; formulas follow their row; undo is one step', () => {
      T().select('A3');
      T().command('data.sortAsc');
      expect(colA()).toEqual(['Item', 'apple', 'fig', 'kiwi', 'pear']);
      expect(T().value('C2')).toBe(20);
      expect(T().sheet.get(1, 2).f).toBe('B2*2');
      T().undo();
      expect(colA()).toEqual(['Item', 'pear', 'apple', 'fig', 'kiwi']);
    });

    it('Sort Z → A by a number column puts blanks last', () => {
      T().select('B2');
      T().command('data.sortDesc');
      expect(colA()).toEqual(['Item', 'apple', 'fig', 'pear', 'kiwi']);
      T().undo();
    });

    it('Sort range… sorts by the keys chosen, and without the header row when it is unticked', async () => {
      T().select('A1');
      T().command('data.sortRange');
      await waitFor(() => dlg('sort-dlg'), { timeout: 3000 });
      const box = dlg('sort-dlg'), head = box.querySelector('.sort-head input'), sels = box.querySelectorAll('.sort-key select');
      expect(head.checked).toBe(true);
      sels[0].value = '0'; sels[1].value = 'desc';
      press('sort-dlg', 'Sort');
      await waitFor(() => !dlg('sort-dlg'), { timeout: 3000 });
      expect(colA()).toEqual(['Item', 'pear', 'kiwi', 'fig', 'apple']);
      T().undo();
    });

    it('the column header menu sorts the whole table by that column and filters by its values', async () => {
      const ch = doc().querySelector('.ch[data-c="1"]'), b = ch.getBoundingClientRect();
      ch.dispatchEvent(new TB.win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: b.left + 4, clientY: b.top + 4, detail: 1 }));
      const row = (l) => [...doc().querySelectorAll('.sui-menu[data-level="0"] .sui-row')].find((x) => x.querySelector('.sui-lbl').textContent === l);
      expect(!!row('Sort A → Z')).toBe(true);
      row('Sort A → Z').click();
      expect(colA()).toEqual(['Item', 'pear', 'fig', 'apple', 'kiwi']);
      T().undo();
      T().select('B2');
      T().command('data.filter');
      await waitFor(() => dlg('flt-dlg'), { timeout: 3000 });
      const box = dlg('flt-dlg');
      expect([...box.querySelectorAll('.flt-item')].map((l) => l.textContent.trim())).toEqual(['3', '7', '10', '(blank)']);
      box.querySelector('.flt-cond select').value = 'greater_than';
      box.querySelector('.flt-cond input').value = '5';
      press('flt-dlg', 'Filter');
      await waitFor(() => !dlg('flt-dlg'), { timeout: 3000 });
      expect([1, 2, 3, 4].map((r) => T().sheet.isRowHidden(r))).toEqual([true, false, false, true]);
      expect(T().sheet.isRowHidden(0)).toBe(false);
      T().command('data.clearFilter');
      expect([1, 2, 3, 4].some((r) => T().sheet.isRowHidden(r))).toBe(false);
    });
  });
})();
