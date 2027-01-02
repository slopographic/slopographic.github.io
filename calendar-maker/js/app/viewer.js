/* Slop Calendar Maker: one page opened large, to look at closely before printing: the shared viewer (shared/preview:
 * wheel and pinch zoom, drag to move, + - 0 1 and the arrow keys) in a full-window dialog, a page at a time. The page is
 * the same vector drawing as on the screen, so it stays sharp at any size; at 100 % it is about its printed size.
 * Classic script. CalApp.viewer = { open(index) } */
(function (g) {
  'use strict';
  const app = g.CalApp;
  const t = (k, v) => g.SlopI18n.t(k, v);
  const PX = 96 / 25.4;   // CSS px per mm of paper

  function open(index) {
    const pages = app.preview.pages();
    if (!pages[index]) return;
    const host = document.createElement('div');
    host.className = 'cm-view-host';
    let at = index, view = null, dialog = null;

    function show(i) {
      at = Math.min(pages.length - 1, Math.max(0, i));
      const { page, label } = pages[at];
      const sheet = document.createElement('div');
      sheet.className = 'cm-paper cm-sheet';
      sheet.style.width = page.w * PX + 'px';
      sheet.style.height = page.h * PX + 'px';
      sheet.append(g.SlopPageScreen.svg(page));
      app.preview.watermark(sheet, page, at);
      if (view) view.close();
      view = g.SlopPreview.create({ title: label, kind: 'pdf', chrome: false, renderPages: async () => ({ pages: [sheet] }),
        onPrev: () => show(at - 1), onNext: () => show(at + 1) });
      host.replaceChildren(view.el);
      view.el.focus({ preventScroll: true });
      const title = dialog && dialog.box.querySelector('.sui-title');
      if (title) title.textContent = t('calendar-maker.view.page_n', { n: at + 1, name: label });
    }

    dialog = g.SlopUI.dialog({ title: t('calendar-maker.view.page_n', { n: index + 1, name: pages[index].label }), cls: 'sui-full cm-viewer', body: host,
      buttons: pages.length > 1 ? [
        { label: t('calendar-maker.view.prev'), act: () => { show(at - 1); return false; } },
        { label: t('calendar-maker.view.next'), act: () => { show(at + 1); return false; } },
      ] : [], onClose: () => { if (view) view.close(); } });
    try { g.history.pushState(g.history.state, '', g.location.href); } catch (e) { /* blocked */ }   // a step for the phone's Back to take
    show(index);
  }

  app.viewer = { open };
})(window);
