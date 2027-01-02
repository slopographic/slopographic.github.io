/* Slop Tables: the panel on the right. It names the selection and acts on it with the menus' own commands (format, sort
 * and filter, the chart or pivot table under the cursor), Save and Download sit at its foot, and View ▸ Selection panel
 * (Ctrl+Alt+B) hides it so the grid takes the room.
 * Covers: tables/js/ui/panel.js, tables/js/ui/commands.js, tables/js/ui/main.js, tables/css/sidebar.css, tables/index.html */
(function () {
  'use strict';
  const { describe, it, expect, waitFor } = SlopTest;
  const T = () => TB.T, doc = () => TB.doc;
  const panel = () => doc().getElementById('tPanel');
  const btn = (label) => [...panel().querySelectorAll('.sf-btn')].find((b) => b.textContent.replace('▾', '').trim() === label);

  describe('the panel on the right', () => {
    it('sits right of the grid with Save and Download at its foot', async () => {
      await TB.boot();
      T().flush();
      const grid = doc().getElementById('grid').getBoundingClientRect(), r = panel().getBoundingClientRect();
      expect(r.width).toBeGreaterThan(150);
      expect(r.left).toBeGreaterThanOrEqual(grid.right - 1);
      const save = doc().getElementById('btnSave');
      expect(save.closest('.sf-p-foot').parentNode).toBe(panel());
      expect(save.classList.contains('sui-primary')).toBe(true);
      expect(!!btn('Download')).toBe(true);
      expect(doc().querySelector('header .topbar, .topbar').contains(save)).toBe(false);
    });

    it('names the selection and runs the Format and Data commands on it', async () => {
      T().setCell('A1', 'n'); T().setCell('A2', '3'); T().setCell('A3', '1');
      T().S.sel = { r: 0, c: 0, er: 2, ec: 0 };
      T().flush();
      expect(panel().textContent).toContain('A1:A3');
      btn('Bold').click();
      T().flush();
      expect(T().el('A2').classList.contains('b')).toBe(true);
      T().undo();
      expect(btn('Clear filter').disabled).toBe(true);
      T().select('A2');
      T().flush();
      btn('Sort A → Z').click();
      expect([T().value('A1'), T().value('A2'), T().value('A3')]).toEqual(['n', 1, 3]);
      T().undo();
    });

    it('View ▸ Selection panel hides it and the grid grows; again shows it', async () => {
      const w0 = doc().getElementById('grid').getBoundingClientRect().width;
      T().command('view.panel');
      T().flush();
      expect(panel().getBoundingClientRect().width).toBe(0);
      await waitFor(() => doc().getElementById('grid').getBoundingClientRect().width > w0 + 100, { timeout: 3000 });
      expect(doc().getElementById('btnPanel').getAttribute('aria-pressed')).toBe('false');
      expect(TB.win.SlopCmd.list().find((c) => c.id === 'view.panel').keys).toEqual(['Mod+Alt+B']);
      T().command('view.panel');
      T().flush();
      expect(panel().getBoundingClientRect().width).toBeGreaterThan(150);
    });
  });
})();
