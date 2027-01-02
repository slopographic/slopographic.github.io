/* Slop Slides: box selection, Ctrl/⌘-click, Align, Distribute, Group and Ungroup.
   Covers: slides/js/ui/arrange.js, slides/js/ui/pointer.js, slides/js/ui/overlay.js, slides/js/ui/ctxmenu.js,
   slides/js/ui/commands.js, slides/js/ui/inspector.js, shared/transform/align.js */
(function () {
  'use strict';
  const { describe, it, expect } = SlopTest;
  let w;
  /** A pointer event on the canvas at slide point (x, y), with modifier keys. */
  function ptr(type, x, y, mods = {}) {
    const c = w.SS.stage.toClient(x, y);
    w.SS.stage.cv.dispatchEvent(new w.PointerEvent(type, Object.assign({ clientX: c.x, clientY: c.y, bubbles: true, cancelable: true,
      pointerId: 1, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }, mods)));
  }
  const A = () => w.SS.app;
  const byName = (n) => A().slide().objects.find((o) => o.name === n);
  const sel = () => A().sel.map((id) => w.SS.objects.find(A().slide(), id).name).sort();
  /** A new slide with four shapes, a to d, none touching. */
  function fourShapes() {
    w.SS.ops.newSlide();
    const O = w.SS.objects;
    const shapes = [['a', 100, 100], ['b', 300, 140], ['c', 520, 120], ['d', 700, 400]].map(([name, x, y]) => O.make('shape', { shape: 'rect', name, x, y, w: 100, h: 60 }));
    A().change('setup', () => { A().slide().objects = shapes; });
    A().select([]);
  }

  describe('box selection and arranging', () => {
    it('a drag from empty space selects the objects the box touches, with no undo step', async () => {
      w = await ST.open('../../slides/');
      fourShapes();
      const undo = A().hist.label();
      ptr('pointerdown', 40, 40);
      ptr('pointermove', 200, 120);
      ptr('pointermove', 360, 170);
      expect(w.SS.overlay.box).toBeTruthy();
      ptr('pointerup', 360, 170);
      expect(sel()).toEqual(['a', 'b']);
      expect(w.SS.overlay.box).toBe(null);
      expect(A().hist.label()).toBe(undo);
      // Shift adds a second box to the selection
      ptr('pointerdown', 680, 380, { shiftKey: true });
      ptr('pointermove', 720, 420, { shiftKey: true });
      ptr('pointerup', 720, 420, { shiftKey: true });
      expect(sel()).toEqual(['a', 'b', 'd']);
    }, { timeout: 30000 });
    it('Ctrl-click (⌘-click on a Mac) adds and removes an object, as Shift-click does', () => {
      const mod = /Mac/.test(w.navigator.platform) ? { metaKey: true } : { ctrlKey: true };
      ptr('pointerdown', 570, 150, mod); ptr('pointerup', 570, 150, mod);
      expect(sel()).toEqual(['a', 'b', 'c', 'd']);
      ptr('pointerdown', 750, 430, mod); ptr('pointerup', 750, 430, mod);
      expect(sel()).toEqual(['a', 'b', 'c']);
    });
    it('Align left lines the objects up in one undo step, and the menu and inspector offer it', () => {
      const items = w.SS.ctxmenu.objectItems(A().selObjs());
      const align = items.find((x) => x && x.label === 'Align');
      expect(align && align.sub.length).toBe(6);
      expect(items.some((x) => x && x.label === 'Group')).toBe(true);
      expect([...w.document.querySelectorAll('.sl-arrange button')].some((b) => b.textContent === 'Align left')).toBe(true);
      w.SlopCmd.run('arrange.align.left');
      expect(['a', 'b', 'c'].map((n) => byName(n).x)).toEqual([100, 100, 100]);
      A().undo();
      expect(byName('c').x).toBe(520);
    });
    it('Distribute horizontally leaves equal gaps between three objects', () => {
      A().select(['a', 'b', 'c'].map((n) => byName(n).id));
      byName('b').x = 220;
      w.SS.arrange.distribute('h');
      const a = byName('a'), b = byName('b'), c = byName('c');
      expect(Math.round(b.x - (a.x + a.w))).toBe(Math.round(c.x - (b.x + b.w)));
      expect(a.x).toBe(100);
      expect(c.x).toBe(520);
    });
    it('Ctrl+G groups the selection, the group moves as one, and Ctrl+Shift+G ungroups it where it was', () => {
      A().select(['a', 'b'].map((n) => byName(n).id));
      w.SlopCmd.run('arrange.group');
      const g = A().selObjs()[0];
      expect(g.type).toBe('group');
      expect(A().slide().objects.length).toBe(3);
      w.SS.ops.nudge(10, 0);
      w.SlopCmd.run('arrange.ungroup');
      expect(A().slide().objects.length).toBe(4);
      expect(sel()).toEqual(['a', 'b']);
      expect(Math.round(byName('a').x)).toBe(110);
      A().undo(); A().undo(); A().undo();
      expect(A().slide().objects.length).toBe(4);
      expect(Math.round(byName('a').x)).toBe(100);
      ST.close(w);
    });
  });
})();
