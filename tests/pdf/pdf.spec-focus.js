/* Slop PDF: keyboard focus in the shared controls. The Sign dialog's tabs and the Layers section's This page / All pages
   are SlopTabs (one tab in the Tab order, the arrow keys move and select, focus stays on the tab chosen); the Replace
   dialog is a SlopUI dialog (Tab stays inside it, Cancel and Escape give focus back to where it was).
   Covers: pdf/js/tools/sign.js, pdf/js/tools/layers-panel.js, pdf/js/find/replace-ui.js, shared/ui/tabs.js */
(function () {
  'use strict';
  const { describe, it, expect, waitFor } = SlopTest;
  const doc = () => PT.win.document;
  const key = (k, o = {}) => doc().activeElement.dispatchEvent(new PT.win.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)));
  const tabbable = (list) => [...list.querySelectorAll('[role="tab"]')].filter((b) => b.tabIndex === 0);

  describe('keyboard focus in tabs and dialogs', () => {
    it('the Sign dialog: one tab in the Tab order, the arrows move between tabs and focus stays in the dialog', async () => {
      if (!PT.SP) await PT.boot();
      const dlg = PT.SP.sign.open(() => {});
      const list = dlg.box.querySelector('.sg-tabs');
      try {
        expect(tabbable(list).length).toBe(1);
        const draw = list.querySelector('[data-view="draw"]'), type = list.querySelector('[data-view="type"]');
        draw.focus();
        key('ArrowRight');
        expect(doc().activeElement).toBe(type, 'the same button, not a new one');
        expect(type.getAttribute('aria-selected')).toBe('true');
        expect(dlg.box.querySelector('.sg-name').closest('.sg-pane').hidden).toBe(false);
        expect(dlg.box.contains(doc().activeElement)).toBe(true);
        expect(list.querySelector('[data-view="saved"]').textContent).toMatch(/\d/);
      } finally { dlg.close(false); }
    });

    it('Layers: This page / All pages move with the arrow keys and keep focus when the section is drawn again', async () => {
      PT.reset();
      await PT.open(await PT.makePdf([{ text: 'one' }, { text: 'two' }]), 'focus-layers.pdf');
      PT.SP.dock.refresh();
      const tab = (v) => doc().querySelector('.lyr-scope-b[data-view="' + v + '"]');
      await waitFor(() => tab('page'));
      expect(tabbable(tab('page').parentNode).length).toBe(1);
      tab('page').focus();
      key('ArrowRight');
      await waitFor(() => tab('all').getAttribute('aria-selected') === 'true');
      expect(doc().activeElement).toBe(tab('all'));
      key('Home');
      await waitFor(() => tab('page').getAttribute('aria-selected') === 'true');
      expect(doc().activeElement).toBe(tab('page'));
    });

    it('Replace: Tab stays inside the dialog, and Cancel gives focus back to where it was', async () => {
      const back = doc().querySelector('#btnDownload');
      back.disabled = false; back.focus();
      PT.win.SlopPdfFind.openReplace('one', {});
      const box = await waitFor(() => doc().querySelector('.find-dialog'));
      await waitFor(() => box.contains(doc().activeElement));
      expect(doc().activeElement.getAttribute('aria-label')).toBe('Replace with');
      const go = box.querySelector('.find-go');
      go.disabled = false; go.focus();
      key('Tab');
      expect(box.contains(doc().activeElement)).toBe(true, 'Tab from the last control goes round, not out');
      box.querySelector('.find-cancel').click();
      await waitFor(() => !doc().querySelector('.find-dialog') || !doc().querySelector('.find-dialog').isConnected || doc().querySelector('.sui-back.sui-out .find-dialog'));
      expect(doc().activeElement).toBe(back);
    });
  });
})();
