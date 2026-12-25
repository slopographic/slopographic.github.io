/* Slop Audio: the right panel (SlopFrame, shared/frame): Selection (start, end and length typed in any time format, the
 * ringtone length), Effect (fx-panel.js), Files (the files joined, in order: select one, move it, remove it; add more and
 * how they join) and Save as (format, quality, channels, the whole file or the selection, soft ends, the name), with
 * Download, Save to Slop Drive and Open in… at its foot (the closed phone sheet still shows them). The Save as and Files
 * settings are kept in this browser (localStorage 'slop.audio.save'). Classic script, after export.js: SlopAudio.panel.
 *   init(frame, guard)    builds the sections; render() again when the panel's shape changes (a file opened or closed)
 *   saveSettings(), setSave(patch), joinSettings()   the settings, checked (export.js clean; Files: where, between)
 *   footer()              the foot's buttons for the current state (every change of state) */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {}), S = A.state, T = A.time, KEY = 'slop.audio.save';
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let side = null, frame = null, guard = (p) => p, nameTouched = false, lastName = null;

  function saveSettings() {
    const fmt = (document.querySelector('#au-format [aria-pressed="true"]') || {}).dataset;
    return A.out.clean({ format: fmt ? fmt.v : 'mp3', kbps: $('au-kbps').value, depth: $('au-depth').value, aac: $('au-aac').value,
      channels: $('au-channels').value, part: $('au-part').value, ends: $('au-ends').checked, name: $('au-name').value.trim() });
  }
  const joinSettings = () => ({ where: $('au-where').value, between: $('au-between').value });
  function keep() {
    const o = Object.assign(saveSettings(), joinSettings());
    delete o.name; delete o.part;
    try { g.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* not kept */ }
  }
  function setSave(p = {}) {
    const o = A.out.clean(Object.assign(saveSettings(), p));
    for (const b of document.querySelectorAll('#au-format button')) b.setAttribute('aria-pressed', String(b.dataset.v === o.format));
    $('au-kbps').value = String(o.kbps); $('au-depth').value = String(o.depth); $('au-aac').value = String(o.aac);
    $('au-channels').value = o.channels; $('au-part').value = o.part; $('au-ends').checked = o.ends;
    if (p.name != null) { $('au-name').value = o.name; nameTouched = true; }
    if (p.where) $('au-where').value = p.where === 'cursor' ? 'cursor' : 'end';
    if (p.between && [...$('au-between').options].some((x) => x.value === p.between)) $('au-between').value = p.between;
    saveDraw(); keep(); footer();
    return o;
  }
  function saveDraw() {
    const o = saveSettings();
    $('au-q-mp3').hidden = o.format !== 'mp3';
    $('au-q-wav').hidden = o.format !== 'wav';
    $('au-q-aac').hidden = o.format !== 'm4a' && o.format !== 'm4r';
    $('au-part').querySelector('[value="sel"]').disabled = !S.sel;
    if (!S.sel && $('au-part').value === 'sel') $('au-part').value = 'all';
    const warn = A.out.warning(o);
    $('au-save-note').textContent = warn || (o.format === 'm4a' || o.format === 'm4r' ? t('audio.out.engine_note') : o.format === 'wav' ? t('audio.out.wav_note') : t('audio.out.mp3_note'));
    $('au-save-note').classList.toggle('au-warn', !!warn);
  }

  /** The selection's fields: typed times (any format core/time.js reads) move the selection. */
  function selDraw() {
    const s = S.sel, busy = document.activeElement;
    const put = (id, v) => { if (busy !== $(id)) $(id).value = v; };
    if (s) { put('au-sel-a', T.clock(S.secs(s.a))); put('au-sel-b', T.clock(S.secs(s.b))); put('au-sel-len', T.clock(S.secs(s.b - s.a))); }
    else { put('au-sel-a', T.clock(S.secs(S.cursor))); put('au-sel-b', ''); put('au-sel-len', ''); }
    $('au-sel-note').textContent = !S.doc ? '' : s ? t('audio.panel.sel_note') : t('audio.panel.no_sel_note');
    $('au-sel-none').disabled = !s;
  }
  function typed(which) {
    const el = $(which), v = T.parse(el.value), dur = S.duration();
    if (!S.doc) return;
    if (Number.isNaN(v)) { el.setAttribute('aria-invalid', 'true'); A.job.note(t('audio.err.time', { text: el.value })); return; }
    el.removeAttribute('aria-invalid');
    const s = S.sel ? [S.secs(S.sel.a), S.secs(S.sel.b)] : [S.secs(S.cursor), S.secs(S.cursor)];
    let [a, b] = s;
    if (which === 'au-sel-a') a = v; else if (which === 'au-sel-b') b = v; else b = a + v;
    [a, b] = T.range(a, b, dur);
    if (b > a) S.setSel(S.frames(a), S.frames(b)); else { S.setSel(null); S.setCursor(S.frames(a)); }
    A.wave.show(S.frames(a));
    selDraw();
  }

  /** The files joined, in order, each with Select, Earlier, Later and Remove. */
  function partsDraw() {
    const ol = $('au-parts'), parts = S.doc ? A.doc.parts(S.doc) : [];
    ol.replaceChildren();
    parts.forEach((p, i) => {
      const li = document.createElement('li'), pick = document.createElement('button');
      pick.type = 'button'; pick.className = 'au-part-pick';
      const nm = document.createElement('span'), meta = document.createElement('span');
      nm.className = 'au-part-name'; nm.textContent = p.tag || t('audio.app.untitled');
      meta.className = 'au-part-meta'; meta.textContent = `${T.clock(S.secs(p.a), 1)} · ${T.span(S.secs(p.b - p.a))}`;
      pick.append(nm, meta);
      pick.setAttribute('aria-label', t('audio.panel.part_select', { name: nm.textContent }));
      pick.addEventListener('click', () => { A.edit.selectPart(i); A.wave.zoomTo(p.a, p.b); });
      li.append(pick);
      if (parts.length > 1) {
        const btn = (txt, key, fn, off) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sui-btn au-part-btn'; b.textContent = txt; b.title = t(key, { name: nm.textContent }); b.setAttribute('aria-label', b.title); b.disabled = !!off; b.addEventListener('click', () => guard(Promise.resolve().then(fn))); return b; };
        li.append(btn('↑', 'audio.panel.part_up', () => A.edit.movePart(i, -1), i === 0), btn('↓', 'audio.panel.part_down', () => A.edit.movePart(i, 1), i === parts.length - 1),
          btn('×', 'audio.panel.part_remove', () => A.edit.removePart(i)));
      }
      ol.append(li);
    });
    ol.hidden = !parts.length;
  }

  function footer() {
    if (!side) return;
    const o = saveSettings(), has = !!(S.doc && S.doc.len), busy = A.job.busy(), part = o.part === 'sel' && S.sel;
    const label = t(part ? 'audio.out.download_sel' : 'audio.out.download', { format: o.format.toUpperCase() });
    const acts = [
      { id: 'au-download', label, primary: true, disabled: !has || busy, run: () => guard(A.out.download()) },
      { id: 'au-drive', label: t('audio.out.to_drive'), disabled: !has || busy, run: () => guard(A.out.toDrive()) },
      { id: 'au-openin', label: t('audio.out.open_in'), disabled: !has || busy, menu: () => A.out.openInItems() },
    ];
    side.footer(acts, { stack: true, more: t('ui.settings'), note: has ? t('audio.out.key_note') : '' });
  }
  const GROUPS = ['au-g-sel', 'au-g-fx', 'au-g-files', 'au-g-save'];
  let groupEls = null;
  function render() {
    // the page's own groups (kept here: a group the panel leaves out goes back to #au-settings, so its controls stay findable)
    if (!groupEls) groupEls = GROUPS.map((id) => $(id));
    const shown = groupEls.filter((gr) => S.doc || gr.id === 'au-g-save');
    for (const gr of groupEls) if (!shown.includes(gr)) $('au-settings').append(gr);
    side.render(shown.map((gr) => ({ key: gr.dataset.title, title: t(gr.dataset.key), settings: gr })));
    side.setTitle(S.doc ? S.name || t('audio.app.untitled') : t('audio.panel.title'));
    footer();
  }

  function restore() {
    let o = null;
    try { o = JSON.parse(g.localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; }
    if (o && typeof o === 'object') setSave(o);
  }
  function init(fr, gd) {
    frame = fr; guard = gd || guard;
    side = g.SlopFrame.panel($('au-panel'), { title: t('audio.panel.title') });
    restore();
    for (const b of document.querySelectorAll('#au-format button')) b.addEventListener('click', () => setSave({ format: b.dataset.v }));
    for (const id of ['au-kbps', 'au-depth', 'au-aac', 'au-channels', 'au-part', 'au-ends', 'au-where', 'au-between']) $(id).addEventListener('change', () => { saveDraw(); keep(); footer(); });
    $('au-name').addEventListener('input', () => { nameTouched = true; footer(); });
    for (const id of ['au-sel-a', 'au-sel-b', 'au-sel-len']) {
      $(id).addEventListener('change', () => typed(id));
      $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); typed(id); } });
    }
    $('au-sel-all').addEventListener('click', () => guard(Promise.resolve().then(() => A.edit.selectAll())));
    $('au-sel-none').addEventListener('click', () => S.setSel(null));
    $('au-ring').addEventListener('click', () => guard(Promise.resolve().then(() => {
      const [a, b] = A.edit.ringtone(Number($('au-ring-len').value));
      A.wave.zoomTo(S.frames(a), S.frames(b));
      setSave({ part: 'sel', ends: true });
    })));
    $('au-add').addEventListener('click', () => g.SlopIntake.pick({ to: 'audio', multiple: true, mode: 'add' }));
    let shape = null;
    S.on((what) => {
      if (what === 'doc') {
        const now = !!S.doc;
        if (now !== shape) { shape = now; render(); }
        if (S.name !== lastName) { lastName = S.name; nameTouched = false; }   // a new file: its own name again
        if (!nameTouched) $('au-name').value = S.name || '';
        side.setTitle(S.doc ? S.name || t('audio.app.untitled') : t('audio.panel.title'));
        partsDraw();
      }
      selDraw(); saveDraw(); footer();
    });
    A.job.on(footer);
    A.fx.init(guard);
    shape = !!S.doc; render(); selDraw(); saveDraw(); partsDraw();
  }
  function relabel() { render(); selDraw(); saveDraw(); partsDraw(); A.fx.redraw(); }
  A.panel = { init, render, footer, saveSettings, setSave, joinSettings, relabel, frame: () => frame, nameTouched: (v) => { nameTouched = !!v; } };
})(typeof window !== 'undefined' ? window : globalThis);
