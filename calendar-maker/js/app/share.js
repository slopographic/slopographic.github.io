/* Slop Calendar Maker: sending a calendar on. Copies the link to this design, or hands the PDF to the device's own share
 * sheet where there is one (a phone: messages, mail, a printer's app). What a person typed is not in the link, and the
 * message says so. Classic script.  CalApp.share = { items() -> menu rows, link(), pdf() } */
(function (g) {
  'use strict';
  const app = g.CalApp;
  const t = (k, v) => g.SlopI18n.t('calendar-maker.share.' + k, v);

  async function link() {
    const d = app.design, url = g.location.href;
    const own = d.title || d.renames || d.events.length || d.columns.some(Boolean) || app.photos.some(Boolean) || app.watermark.on;
    try { await g.navigator.clipboard.writeText(url); } catch (e) { await g.SlopUI.prompt(t('link'), '', url); return url; }   // blocked: shown, to copy by hand
    g.SlopUI.toast(t(own ? 'copied_without' : 'copied'), own ? 8000 : 3500);
    return url;
  }

  const asFile = (blob) => new File([blob], app.out.name('pdf'), { type: 'application/pdf' });
  const able = () => { try { return !!g.navigator.canShare && g.navigator.canShare({ files: [asFile(new Blob(['%PDF-']))] }); } catch (e) { return false; } };
  async function pdf() {
    if (app.out.busy() !== null) return;
    let file;
    try { const made = await app.out.pdf(); if (!made) return; file = asFile(made.blob); } catch (e) { g.SlopUI.toast(g.SlopI18n.t('calendar-maker.done.failed', { why: e.message }), 7000); return; }
    // a browser opens its share sheet only straight after a tap, and making the file took longer than that
    g.SlopUI.dialog({ title: t('ready'), body: file.name, buttons: [{ label: g.SlopI18n.t('menu.cancel') }, { label: t('now'), primary: true, act: () => g.navigator.share({ files: [file], title: app.design.title || file.name }).catch(() => {}) }] });
  }

  const items = () => [
    able() ? { id: 'share', label: t('pdf'), onClick: pdf } : null,
    { id: 'link', label: t('link'), onClick: link },
  ].filter(Boolean);

  app.share = { items, link, pdf };
})(window);
