/* Slop Calendar Maker: the page. Header, the pages in the middle with the layout chooser above them, the settings on the
 * right (shared/frame), files coming in through the one intake (pictures, .ics, a saved design), printing through the
 * shared dialog. Classic script, last of the app's scripts. */
(function (g) {
  'use strict';
  const app = g.CalApp, $ = (id) => document.getElementById(id);
  const t = (k, v) => g.SlopI18n.t(k, v);
  const toast = (m) => g.SlopUI.toast(m, 4000);
  const DESIGNS = '.json,.zip,application/json,application/zip';   // a saved design, with or without its pictures
  let bar = null, timer = 0;

  const actions = () => [
    { id: 'open', label: t('calendar-maker.act.open_design'), icon: 'open', onClick: () => g.SlopIntake.pick({ to: 'calendar-maker', accept: DESIGNS, multiple: false }) },
    { id: 'print', label: t('calendar-maker.act.print'), icon: 'print', onClick: () => app.out.print() },
    { id: 'pdf', label: t('calendar-maker.act.pdf'), icon: 'download', primary: true, onClick: () => app.out.download() },
  ];
  const menu = () => [
    { id: 'undo', label: t('calendar-maker.act.undo'), icon: 'undo', onClick: () => app.undo() },
    { id: 'redo', label: t('calendar-maker.act.redo'), onClick: () => app.redo() },
    { id: 'png', label: t('calendar-maker.act.png'), onClick: () => app.out.png() },
    { id: 'ics', label: t('calendar-maker.act.ics'), onClick: () => app.out.ics() },
    { separator: true },
    ...app.share.items(),
    { id: 'save', label: t('calendar-maker.act.save_design'), icon: 'save', onClick: () => app.out.saveDesign() },
    g.SlopOuttake && g.SlopHub ? { id: 'send', label: t('calendar-maker.act.open_in'), onClick: () => g.SlopUI.menu(app.out.openInItems(), g.innerWidth - 260, 56) } : null,
    { separator: true },
    { id: 'new', label: t('calendar-maker.act.new'), onClick: () => newDesign() },
  ].filter(Boolean);

  async function newDesign() {
    if (!(await g.SlopUI.confirm(t('calendar-maker.ask.new_title'), t('calendar-maker.ask.new_text')))) return;
    app.reset();
    await homeCountry();   // a new calendar starts as a first visit does, with the holidays of home
    g.SlopUndo.toast(t('calendar-maker.ask.new_done'), () => app.undo());
  }

  function layouts() {
    const host = $('cm-layouts');
    host.setAttribute('aria-label', t('calendar-maker.layout.label'));
    host.replaceChildren(...g.CalDesign.LAYOUTS.map((id) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sui-btn';
      b.dataset.layout = id;
      b.textContent = t('calendar-maker.layout.' + id);
      b.setAttribute('aria-pressed', String(app.design.layout === id));
      b.addEventListener('click', () => app.set({ layout: id }));
      return b;
    }));
    for (const [id, word] of [['cm-undo', 'undo'], ['cm-redo', 'redo']]) { $(id).setAttribute('aria-label', t('calendar-maker.act.' + word)); $(id).title = t('calendar-maker.act.' + word); }
    $('cm-zoom-in').setAttribute('aria-label', t('calendar-maker.view.zoom_in'));
    $('cm-zoom-out').setAttribute('aria-label', t('calendar-maker.view.zoom_out'));
  }

  const draw = () => { clearTimeout(timer); timer = setTimeout(() => app.preview.render(), 40); };

  /** One file from the intake: a picture for the next empty month, dates, or a whole design. */
  async function takeFile(file) {
    const name = (file.name || '').toLowerCase();
    if (/\.(json|zip)$/.test(name) || /^application\/(json|zip|x-zip-compressed)$/.test(file.type)) { await app.out.openDesign(file); return true; }
    if (name.endsWith('.ics') || file.type === 'text/calendar') { await app.dates.importIcs(file); return true; }
    if (/\.(csv|tsv|txt)$/.test(name) || /^text\/(csv|plain|tab-separated-values)/.test(file.type)) return app.dates.importList(file);
    if (app.freeMonth() < 0) throw new Error(t('calendar-maker.pic.full'));
    if (!(await app.addPhotos([file]))) throw new Error(t('calendar-maker.done.failed', { why: file.name }));
    if (app.design.photo === 'none') app.set({ photo: 'top' });
    return true;
  }

  /** A first visit starts with the holidays of the country the browser's language names (sv-SE: Sweden). */
  async function homeCountry() {
    const region = [g.navigator.language, ...(g.navigator.languages || [])].map((l) => (String(l).match(/-([A-Z]{2})$/) || [])[1]).find(Boolean);
    const meta = region ? await g.SlopHolidays.index().catch(() => null) : null;
    if (meta && meta.countries[region]) app.set({ countries: [{ cc: region }] }, { undo: false });
  }

  /** ?layout=year&year=2028&country=SE,NO&paper=A3&style=sea, the links other pages use to open a ready design. */
  function fromUrl() {
    const q = new URLSearchParams(g.location.search), patch = {};
    const look = g.CalPresets.LIST.find((l) => l.id === q.get('style'));
    if (look) Object.assign(patch, look.patch);
    for (const key of ['layout', 'year', 'paper', 'lang']) if (q.get(key)) patch[key] = q.get(key);
    if (q.get('country')) patch.countries = q.get('country').split(',').map((c) => ({ cc: c.split('-')[0], region: c.split('-')[1] || '' }));
    if (Object.keys(patch).length) app.set(patch, { undo: false });
  }

  function words() {
    bar.setSubtitle(t('calendar-maker.app.subtitle'));
    bar.setActions(actions());
    bar.setMenu(menu());
    layouts();
    app.panel.build();
    draw();
  }

  /** The phone's Back closes what covers the page (a dialog, the settings sheet) before it steps through the changes. */
  function closeTop() {
    const back = [...document.querySelectorAll('.sui-back:not(.sui-out)')].pop();
    if (back) { back.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; }
    const sheet = g.SlopSheet && g.SlopSheet.list().find((s) => s.isPhone() && s.isOpen());
    if (sheet) sheet.close();
    return !!sheet;
  }
  const buttons = () => { $('cm-undo').disabled = !app.canUndo(); $('cm-redo').disabled = !app.canRedo(); };

  async function boot() {
    bar = g.SlopAppBar.mount($('cm-bar'), { home: '../', title: 'Slop Calendar Maker', subtitle: t('calendar-maker.app.subtitle'), actions: actions(), menu: menu() });
    const kept = await app.restore();
    if (!kept) await homeCountry();
    const before = app.design;
    fromUrl();
    g.CalUrl.start(app, { closeTop });
    // a link opened over a calendar kept from before: that one is a step of Undo away, not gone
    if (kept && app.design !== before) { const linked = app.design; app.design = before; app.set(linked); g.SlopUndo.toast(t('calendar-maker.ask.link_opened'), () => app.undo()); }
    for (const [id, run] of [['cm-undo', app.undo], ['cm-redo', app.redo]]) $(id).addEventListener('click', () => run());
    app.onHistory(buttons);
    buttons();
    app.preview.mount();
    g.SlopFrame.mount($('cm-main'), { view: $('cm-view'), panel: $('cm-panel'), phone: '(max-width: 900px)', panelLabel: 'calendar-maker.app.settings',
      storageKey: 'calendar-maker', command: false, phoneButton: false, width: 340, min: 300, max: 480 });
    layouts();
    app.panel.build();

    g.SlopIntake.register({ id: 'calendar-maker', limit: 24, driveAccept: ['image/*', 'text/calendar', 'application/json', 'application/zip', 'text/csv', 'text/plain'],
      accept: { types: ['image/*', 'text/calendar', 'application/json', 'application/zip', 'application/x-zip-compressed', 'text/csv', 'text/plain'], exts: ['.ics', '.json', '.zip', '.heic', '.csv', '.tsv', '.txt'], noun: 'calendar-maker.app.noun' },
      process: (file) => takeFile(file) });
    g.SlopIntake.dropTarget($('cm-view'), { to: 'calendar-maker' });

    app.on((what) => {
      if (what === 'design') { app.panel.sync(); for (const b of $('cm-layouts').children) b.setAttribute('aria-pressed', String(app.design.layout === b.dataset.layout)); }
      if (what === 'photos') app.panel.sync();
      draw();
    });
    g.addEventListener('cm-busy', () => app.panel.footer());
    g.SlopI18n.on(words);
    if (g.SlopPrint) g.SlopPrint.register('calendar-maker', async () => { await app.out.print(); return null; });   // its own dialog, with the paper's size and the first page
    if (app.watermark.on) await app.watermarkUI.load().catch((e) => toast(e.message));
    await app.preview.render();
    if (g.SlopHub) g.SlopHub.register('calendar-maker');
    g.SlopIntake.launch({ to: 'calendar-maker' });
    app.ready = true;
  }

  boot().catch((e) => { console.error(e); toast(t('calendar-maker.app.boot_failed', { why: e.message })); });
})(window);
