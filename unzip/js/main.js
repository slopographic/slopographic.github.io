/* Slop Unzip: boot. The header (SlopAppBar: Open and From Slop Drive), the List · View · Panel layout (SlopFrame: the
 * tree on the left, the file in the middle, the panel on the right; on a phone the tree is the page, a file opens over
 * it and the panel is a bottom sheet whose foot keeps Extract all in reach), the one way files come in (SlopIntake spec
 * 'unzip': a drop, Open, a paste, Slop Drive, ?drive= and a PWA launch): an archive opens as a tab, any other file goes
 * into the new ZIP, and so does everything dropped on the new ZIP's tab or in a dropped folder. The engine for RAR and 7z
 * is fetched once the page is idle, so it is there offline. Classic script. */
(function (g) {
  'use strict';
  const U = g.SlopUnzip, D = U.docs, A = U.actions, V = U.treeView, { $, t, size, num, busy } = U.util;
  let bar = null, frame = null, zone = null;
  const pending = [];

  const isArchive = async (file) => U.detect.isArchiveName(file.name) || !!U.detect.sniff(await U.bytes.at(file, 0, 65536), file.name).id;
  /** Where a file goes: an archive opens as a tab; anything else, or a drop on the new ZIP, or a folder's file, is packed. */
  async function take(file, ctx) {
    const data = ctx.data || {}, cur = D.active(), inFolder = /\//.test(file.slopPath || file.webkitRelativePath || '');
    const pack = data.pack || inFolder || (!data.open && cur && cur.kind === 'pack' && (ctx.source === 'drop' || ctx.source === 'paste'));
    if (!pack && (await isArchive(file))) return (await A.openArchive(file)).id;
    pending.push(file);
    return 'pack';
  }
  function afterTake() {
    if (pending.length) A.addToPack(pending.splice(0));
    if (frame && frame.isPhone() && D.active()) frame.showList();
  }
  function wireIntake() {
    g.SlopIntake.register({ id: 'unzip', accept: { any: true, noun: 'unzip.drop.noun' }, driveAccept: ['*'], process: take, after: afterTake });
    zone = g.SlopDrop.attach($('uz-drop'), {
      intake: 'unzip', targets: [$('uz-drop'), $('uz-list'), $('uz-view')], label: 'unzip.drop.label', hint: 'unzip.drop.hint',
      files: g.SlopDrop.folders ? (dt) => g.SlopDrop.folders.read(dt) : undefined,
      preview: { picture: picture(), steps: ['unzip.drop.step1', 'unzip.drop.step2', 'unzip.drop.step3'] },
      sample: { label: 'unzip.drop.sample', files: () => U.sample() },
    });
  }
  /** The empty page's picture: an archive with its files coming out (line art in the theme's colours). */
  function picture() {
    const box = g.document.createElement('div');
    box.className = 'uz-hero';
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<svg viewBox="0 0 240 150" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">'
      + '<rect x="20" y="40" width="80" height="96" rx="10"/><path d="M60 40v10m0 8v10m0 8v10"/><rect x="52" y="94" width="16" height="22" rx="4"/>'
      + '<path class="uz-hero-a" d="M112 88h28m-8-8 8 8-8 8"/>'
      + '<path d="M160 22h40l14 14v34h-54z"/><path d="M200 22v14h14"/><rect x="160" y="84" width="54" height="40" rx="6"/><circle cx="174" cy="98" r="5"/><path d="m164 120 16-14 10 8 8-6 12 12"/></svg>';
    return box;
  }

  function counts() {
    const d = D.active(), c = $('uz-count'), all = $('uz-all');
    if (!d) { c.textContent = ''; all.checked = false; all.indeterminate = false; return; }
    const st = D.state(d, d.root), n = d.ticks.size;
    all.checked = st === 'all' && d.root.files > 0; all.indeterminate = st === 'some';
    const found = d.query ? V.list().length : -1;
    const ticked = n ? D.ticked(d).reduce((s, f) => s + Math.max(0, f.size), 0) : 0;
    c.textContent = [found >= 0 ? t('unzip.tree.found_n', { n: found }) : t('unzip.tree.files_n', { n: d.root.files }),
      n ? t('unzip.tree.ticked_n', { n, size: size(ticked) }) : ''].filter(Boolean).join(' · ');
  }
  function layout() {
    const d = D.active();
    frame.setList(!!d);
    $('uz-drop').hidden = !!d;
    if (zone && zone.empty) zone.empty(!d);
    $('uz-find').value = d ? d.query : '';
    $('uz-sort').value = d ? d.sort : 'name';
    if (!d) { U.preview.clear(); frame.showList(); }
  }
  function boot() {
    bar = g.SlopAppBar.mount($('uz-bar'), { home: '../', title: 'Slop Unzip', subtitle: t('unzip.app.subtitle'), actions: barActions(), menu: barMenu() });   // i18n-ignore: the app's name
    frame = g.SlopFrame.mount($('uz-main'), { list: $('uz-list'), view: $('uz-view'), panel: $('uz-panel'), panelLabel: 'unzip.panel.label', listLabel: 'unzip.app.list_label',
      storageKey: 'unzip', command: false, phone: '(max-width: 900px)', phoneButton: false, width: 320, min: 260, max: 520, listWidth: 420, listMin: 260, listMax: 760 });
    frame.setList(false);
    U.panel.mount($('uz-panel'));
    U.tabs.mount($('uz-tabs'));
    V.mount({ host: $('uz-tree'), rows: $('uz-rows'), onShow: (n) => { if (frame.isPhone() && !n.dir) frame.showView(); } });
    U.treeKeys.wire({ host: $('uz-tree'), onShow: (n, enter) => { if (enter && frame.isPhone() && !n.dir) frame.showView(); }, onRemove: (nodes) => A.remove(nodes), menu: U.menu });
    D.on((what) => {
      if (what === 'tree') { V.render(); counts(); layout(); U.panel.render(); }
      else if (what === 'ticks') { V.draw(); counts(); }
      else if (what === 'current') { const d = D.active(); U.preview.show(d && d.current); U.panel.render(); }
      else if (what === 'tabs') { layout(); bar.setMenu(barMenu()); }
    });
    $('uz-find').addEventListener('input', (e) => { const d = D.active(); if (!d) return; d.query = e.target.value; V.render(); counts(); });
    $('uz-find').addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); $('uz-tree').focus(); if (V.list().length) V.move(0, { show: true }); } });
    $('uz-sort').addEventListener('change', (e) => { const d = D.active(); if (!d) return; d.sort = e.target.value; d.desc = d.sort !== 'name'; V.render(); });
    $('uz-all').addEventListener('change', (e) => { const d = D.active(); if (d) D.tick(d, [d.root], e.target.checked); });
    $('uz-back').addEventListener('click', () => frame.showList());
    $('uz-stop').addEventListener('click', () => busy.stop());
    if (g.SlopUndo) g.SlopUndo.keys(A.history(), () => A.undo(), { when: () => !!D.pack() && D.active() === D.pack() });
    wireIntake();
    layout();
    U.util.onLang(() => { bar.setSubtitle(t('unzip.app.subtitle')); bar.setActions(barActions()); bar.setMenu(barMenu()); U.tabs.render(); V.render(); counts(); U.panel.render(); const d = D.active(); if (d && d.current) U.preview.show(d.current); });
    if (g.SlopHub) g.SlopHub.register('unzip');
    g.SlopIntake.launch({ to: 'unzip' });
    warm();
  }
  function barActions() {
    return [{ id: 'open', label: t('unzip.app.open'), icon: 'open', onClick: () => A.open() }, { id: 'drive', label: t('unzip.app.from_drive'), onClick: () => A.fromDrive() }];
  }
  function barMenu() {
    const d = D.active();
    return [{ id: 'pack', label: t('unzip.app.new_zip'), onClick: () => A.addFiles() }, { id: 'close', label: t('unzip.app.close_tab'), disabled: !d, onClick: () => A.closeTab() }];
  }
  /** Fetches the RAR and 7z engine once the page is idle, so the service worker keeps it for offline use. */
  function warm() {
    const c = g.navigator.connection;
    if ((c && c.saveData) || g.navigator.onLine === false) return;
    const go = () => U.engine.warm(), idle = window.requestIdleCallback && window.requestIdleCallback.bind(window);
    if (idle) idle(go, { timeout: 8000 }); else setTimeout(go, 3000);
  }
  U.main = { openFiles: (files) => g.SlopIntake.take(files, { to: 'unzip', data: { open: true } }), frame: () => frame, counts, num };
  g.document.addEventListener('DOMContentLoaded', () => {
    try { boot(); } catch (e) { console.error(e); if (g.SlopUI) g.SlopUI.toast(t('unzip.app.start_failed', { msg: e.message })); }
    g.document.body.classList.add('ready');
  });
})(window);
