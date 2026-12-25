/* Slop Unzip: the panel on the right (shared/frame, SlopFrame.panel): the archive's facts, its password and the names'
 * encoding when it needs them, the file or folder in hand with its actions, the extract settings, and at its foot the main
 * button (Extract all, or Extract N ticked) with Save to Slop Drive and Download as ZIP. For a new ZIP: its name and
 * compression, what is in it, Add files and Remove, and Make ZIP at the foot. With nothing open: Open and Make a ZIP.
 * The settings are kept in this browser (a convenience; nothing else is stored). Classic script; sets
 * window.SlopUnzip.panel.
 *   mount(panelEl)   render()  the sections again (a tab, a file in hand)   foot()  the footer again (ticks, busy) */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {}), D = U.docs, K = U.kinds, { t, el, size, date, busy } = U.util;
  const KEY = 'slopunzip.settings';
  const load = () => { try { return JSON.parse(g.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const keep = (k, v) => { try { const s = load(); s[k] = v; g.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private window: not kept */ } };
  let side = null;
  const ui = {};
  const A = () => U.actions;
  const appName = () => (g.slopAppName ? g.slopAppName('unzip') : 'Slop Unzip');   // i18n-ignore: the app's name

  function field(label, control) { return el('label', { class: 'sf-field' }, el('span', { class: 'sf-lab' }, label), control); }
  /** The controls, made once and moved into the sections by render() (their state stays). */
  function controls() {
    const s = load();
    ui.conflictLab = el('span', { class: 'sf-lab' });
    ui.conflict = el('select', { class: 'uz-select' }, ['keep', 'replace', 'skip'].map((v) => el('option', { value: v })));
    ui.conflict.value = s.conflict || 'keep';
    ui.conflict.addEventListener('change', () => keep('conflict', ui.conflict.value));
    ui.mac = el('input', { type: 'checkbox', checked: s.showMac ? null : true });
    ui.mac.addEventListener('change', () => { keep('showMac', !ui.mac.checked); for (const d of D.all()) { d.hideMac = ui.mac.checked; D.rebuild(d); } render(); });
    ui.macLab = el('span');
    ui.enc = el('select', { class: 'uz-select' }, ['auto', 'utf-8', 'cp437', 'windows-1252', 'shift_jis', 'gbk', 'big5', 'euc-kr', 'ibm866', 'windows-1251'].map((v) => el('option', { value: v })));
    ui.enc.addEventListener('change', () => A().reopen(D.active(), ui.enc.value));
    ui.pass = el('input', { type: 'password', class: 'uz-input', autocomplete: 'off' });
    ui.passBtn = el('button', { type: 'button', class: 'sui-btn', onclick: () => { const d = D.active(); if (d && d.archive) { d.archive.pass = ui.pass.value; g.SlopUI.toast(t('unzip.pass.set')); U.preview.show(d.current); } } });
    ui.zipName = el('input', { type: 'text', class: 'uz-input', spellcheck: 'false' });
    ui.zipName.addEventListener('input', () => { const p = D.pack(); if (p) { p.pack.name = ui.zipName.value.trim() || 'Archive.zip'; p.pack.result = null; } });
    ui.compress = el('select', { class: 'uz-select' }, ['auto', 'yes', 'no'].map((v) => el('option', { value: v })));
    ui.compress.value = s.compress || 'auto';
    ui.compress.addEventListener('change', () => { keep('compress', ui.compress.value); const p = D.pack(); if (p) { p.pack.compress = ui.compress.value; p.pack.result = null; } });
  }
  function words() {
    ['keep', 'replace', 'skip'].forEach((v, i) => { ui.conflict.options[i].textContent = t('unzip.panel.conflict_' + v); });
    ui.conflictLab.textContent = t('unzip.panel.conflict');
    ui.macLab.textContent = t('unzip.panel.hide_mac');
    [...ui.enc.options].forEach((o) => { o.textContent = t('unzip.enc.' + o.value.replace(/[-_]/g, '')); });
    ui.pass.setAttribute('aria-label', t('unzip.pass.label')); ui.pass.placeholder = t('unzip.pass.label');
    ui.passBtn.textContent = t('unzip.pass.use');
    ['auto', 'yes', 'no'].forEach((v, i) => { ui.compress.options[i].textContent = t('unzip.pack.compress_' + v); });
  }

  function fileSection(d, n) {
    if (!n) return null;
    if (n.dir) {
      return { key: 'file', title: t('unzip.panel.folder'), rows: [[t('unzip.panel.name'), n.name], [t('unzip.panel.files'), U.util.num(n.files)], [t('unzip.panel.size'), size(n.size)]],
        actions: [{ id: 'uz-f-extract', label: t('unzip.panel.extract_folder'), run: () => A().extract([n]) }, { id: 'uz-f-zip', label: t('unzip.panel.zip_folder'), run: () => U.extract.zip(d, [n]) },
          { id: 'uz-f-drive', label: t('unzip.panel.drive'), run: () => U.save.toDrive(d, [n]) }] };
    }
    const e = n.entry, text = K.of(n.name).kind === 'text';
    const acts = [{ id: 'uz-f-dl', label: t('unzip.panel.download'), run: () => U.save.download(d, n) },
      { id: 'uz-f-open', label: t('unzip.panel.open_in'), menu: () => U.save.openIn(d, n) },
      text ? { id: 'uz-f-copy', label: t('unzip.panel.copy_text'), run: () => U.save.copyText(d, n) } : null,
      d.kind === 'pack' ? { id: 'uz-f-remove', label: t('unzip.pack.remove_one'), run: () => A().remove([n]) } : null].filter(Boolean);
    return { key: 'file', title: t('unzip.panel.file'), rows: [[t('unzip.panel.name'), n.name], [t('unzip.panel.size'), size(e.size)], [t('unzip.panel.modified'), date(n.time)],
      [t('unzip.panel.in'), n.parent && n.parent.path ? n.parent.path : ''], [t('unzip.panel.method'), e.method || '']], actions: acts };
  }
  function archiveSections(d) {
    const a = d.archive, st = U.tree.stats(d.root), enc = a.entries.filter((e) => e.encrypted).length, out = [];
    out.push({ key: 'facts', title: t('unzip.panel.archive'), rows: [[t('unzip.panel.format'), a.label], [t('unzip.panel.files'), U.util.num(st.files)], [t('unzip.panel.folders'), U.util.num(st.dirs)],
      [t('unzip.panel.size'), size(st.size)], [t('unzip.panel.packed'), size(a.size) + (st.size > 0 ? ' · ' + Math.round((a.size / st.size) * 100) + '%' : '')], [t('unzip.panel.comment'), a.comment || '']] });
    if (enc) out.push({ key: 'pass', title: t('unzip.panel.password'), settings: [el('p', { class: 'sf-note' }, t('unzip.pass.some', { n: enc })), ui.pass, ui.passBtn] });
    if (a.guessed || a.encoding) { ui.enc.value = a.encoding || 'auto'; out.push({ key: 'names', title: t('unzip.panel.names'), settings: [field(t('unzip.panel.names_label'), ui.enc), el('p', { class: 'sf-note' }, t('unzip.panel.names_note'))] }); }
    if (d.root.unsafe) out.push({ key: 'warn', title: t('unzip.panel.warning'), note: t('unzip.panel.unsafe', { n: d.root.unsafe }) });
    return out;
  }
  function extractSection(d) {
    const set = [];
    if (U.extract.canFolder()) set.push(el('label', { class: 'sf-field' }, ui.conflictLab, ui.conflict));
    if (d.root.junk || !ui.mac.checked) set.push(el('label', { class: 'uz-check' }, ui.mac, ui.macLab));
    set.push(el('p', { class: 'sf-note' }, t(U.extract.canFolder() ? 'unzip.panel.folder_note' : 'unzip.panel.downloads_note')));
    return { key: 'extract', title: t('unzip.panel.extract'), settings: set };
  }
  function packSections(d) {
    const p = d.pack, n = d.ticks.size;
    ui.zipName.value = p.name;
    ui.compress.value = p.compress;
    return [{ key: 'pack', title: t('unzip.pack.title'), settings: [field(t('unzip.pack.name'), ui.zipName), field(t('unzip.pack.compress'), ui.compress), el('p', { class: 'sf-note' }, t('unzip.pack.note'))] },
      { key: 'contents', title: t('unzip.pack.contents'), rows: [[t('unzip.panel.files'), U.util.num(p.items.length)], [t('unzip.panel.size'), size(p.total())]],
        actions: [{ id: 'uz-p-add', label: t('unzip.pack.add'), run: () => A().addFiles() }, { id: 'uz-p-folder', label: t('unzip.pack.add_folder'), run: () => A().addFiles(true) },
          { id: 'uz-p-remove', label: n ? t('unzip.pack.remove_n', { n }) : t('unzip.pack.remove'), disabled: !n && !d.current, run: () => A().remove(n ? D.ticked(d) : [d.current]) },
          { id: 'uz-p-clear', label: t('unzip.pack.clear'), disabled: !p.items.length, run: () => A().remove([d.root]) }] }];
  }
  function render() {
    if (!side) return;
    const d = D.active();
    words();
    if (!d) {
      side.setTitle(appName());
      side.render([{ key: 'start', title: t('unzip.panel.start'), note: t('unzip.panel.start_note') },
        { key: 'formats', title: t('unzip.panel.formats'), note: t('unzip.panel.formats_note') }]);
    } else {
      side.setTitle(d.title);
      side.render(d.kind === 'pack' ? [...packSections(d), fileSection(d, d.current)].filter(Boolean)
        : [...archiveSections(d), fileSection(d, d.current), extractSection(d)].filter(Boolean));
    }
    foot();
  }
  function foot() {
    if (!side) return;
    const d = D.active(), off = busy.active(), more = t('unzip.app.actions');
    if (!d) { side.footer([{ id: 'uz-open', label: t('unzip.app.open'), primary: true, disabled: off, run: () => A().open() }], { more, note: t('unzip.panel.open_note') }); return; }
    const n = d.ticks.size, nodes = n ? D.ticked(d) : [d.root], files = n || d.root.files;
    if (d.kind === 'pack') {
      side.footer([{ id: 'uz-make', label: t('unzip.pack.make'), primary: true, disabled: off || !d.pack.items.length, run: () => A().make() },
        { id: 'uz-make-drive', label: t('unzip.pack.drive'), disabled: off || !d.pack.items.length, run: () => A().make({ drive: true }) }], { stack: true, more, note: t('unzip.pack.make_note') });
      return;
    }
    side.footer([{ id: 'uz-extract', label: n ? t('unzip.foot.extract_n', { n }) : t('unzip.foot.extract_all', { n: files }), primary: true, disabled: off || !files, run: () => A().extract(nodes) },
      { id: 'uz-drive', label: t('unzip.foot.drive'), disabled: off || !files, run: () => U.save.toDrive(d, nodes) },
      { id: 'uz-zip', label: t('unzip.foot.zip'), disabled: off || !files, run: () => U.extract.zip(d, nodes) }], { stack: true, more, note: t('unzip.foot.note') });
  }
  function mount(panelEl) {
    controls();
    side = g.SlopFrame.panel(panelEl, { title: appName() });
    D.on((what) => { if (what !== 'ticks') return; const d = D.active(); if (d && d.kind === 'pack') render(); else foot(); });   // a new ZIP's Remove N ticked
    g.document.addEventListener('uz:busy', foot);
    render();
  }
  U.panel = { mount, render, foot, conflict: () => (ui.conflict ? ui.conflict.value : 'keep'), hideMac: () => (ui.mac ? ui.mac.checked : true), compress: () => (ui.compress ? ui.compress.value : 'auto') };
})(window);
