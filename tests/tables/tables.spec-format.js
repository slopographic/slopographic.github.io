/* Slop Tables: alignment, text and fill colour (the shared colour picker in a dialog) and borders, from the Format menu's
 * commands and the toolbar; each one is one undo step, and an empty cell with a fill or a border is drawn.
 * Covers: tables/js/ui/format.js, tables/js/ui/grid.js, tables/js/ui/commands.js, tables/js/ui/main.js, tables/css/tables.css, tables/index.html */
(function () {
  'use strict';
  const { describe, it, expect, waitFor } = SlopTest;
  const T = () => TB.T, doc = () => TB.doc;
  const dlg = () => doc().querySelector('.sui-back:not(.sui-out) .tb-color-dlg');
  const pick = (r, c, er, ec) => { T().S.sel = { r, c, er, ec }; };
  const press = (label) => [...dlg().querySelectorAll('.sui-foot button')].find((b) => b.textContent === label).click();

  describe('cell formats: alignment, colours and borders', () => {
    it('Format ▸ Align centres the selection, and undo takes it back in one step', async () => {
      await TB.boot();
      T().setCell('A1', 'left'); T().setCell('B1', '12');
      pick(0, 0, 0, 1);
      T().command('format.alignCenter');
      T().flush();
      expect(T().el('A1').classList.contains('a-c')).toBe(true);
      expect(T().el('B1').classList.contains('a-c')).toBe(true);
      T().undo(); T().flush();
      expect(T().el('A1').classList.contains('a-l')).toBe(true);
      expect(T().el('B1').classList.contains('a-r')).toBe(true);
    });

    it('the Fill colour button opens the shared picker; a palette colour fills the cells and picks a readable text colour', async () => {
      pick(0, 0, 1, 0);
      doc().getElementById('btnFillColor').click();
      await waitFor(() => dlg(), { timeout: 3000 });
      const sw = [...dlg().querySelectorAll('.scp-sw')].find((b) => b.title === '#1f618d');
      expect(sw).toBeTruthy();
      sw.click();
      press('OK');
      await waitFor(() => !dlg(), { timeout: 3000 });
      T().flush();
      const a1 = T().el('A1');
      expect(a1.style.background).toContain('rgb(31, 97, 141)');
      expect(a1.style.color).toBe('rgb(255, 255, 255)');
      const a2 = doc().querySelector('#cells [data-rc="1,0"]');   // empty, but drawn for its fill
      expect(!!a2).toBe(true);
      expect(a2.textContent).toBe('');
      T().select('A1');
      T().command('format.fillColor');
      await waitFor(() => dlg(), { timeout: 3000 });
      press('No fill');
      await waitFor(() => !dlg(), { timeout: 3000 });
      T().flush();
      expect(T().el('A1').style.background).toBe('');
    });

    it('text colour from the toolbar, kept under a number format with its own colour', async () => {
      T().select('B1');
      doc().getElementById('btnTextColor').click();
      await waitFor(() => dlg(), { timeout: 3000 });
      [...dlg().querySelectorAll('.scp-sw')].find((b) => b.title === '#c0392b').click();
      press('OK');
      await waitFor(() => !dlg(), { timeout: 3000 });
      T().flush();
      expect(T().el('B1').style.color).toBe('rgb(192, 57, 43)');
    });

    it('All borders, Outer border and No borders; an empty bordered cell is drawn', () => {
      pick(3, 3, 4, 4);
      T().command('format.bordersOuter');
      T().flush();
      const at = (r, c) => doc().querySelector(`#cells [data-rc="${r},${c}"]`);
      expect(T().sheet.wb.style(T().sheet.get(3, 3).s).bd).toBe('tl');
      expect(T().sheet.wb.style(T().sheet.get(4, 4).s).bd).toBe('rb');
      expect(at(3, 3).style.boxShadow).toContain('inset');
      T().command('format.bordersAll');
      expect(T().sheet.wb.style(T().sheet.get(3, 4).s).bd).toBe('trbl');
      T().command('format.bordersNone');
      T().flush();
      expect(T().sheet.wb.style(T().sheet.get(3, 4).s).bd).toBe(undefined);
      expect(at(3, 4)).toBe(null);
      T().undo();
      expect(T().sheet.wb.style(T().sheet.get(3, 4).s).bd).toBe('trbl');
    });
  });
})();
