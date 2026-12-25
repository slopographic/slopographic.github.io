/* Slop Shrink: the page as the suite's List · View · Panel (shared/frame). The videos on the left (only with two or more),
 * the video in the middle, and on the right the settings (Size goal, Picture, Sound, File), the Plan (what this video will
 * become: the size to expect, the picture, the bitrates, how it will look, the engine), the Result's actions, and Shrink
 * stuck to the panel's foot (Cancel while it runs; Download once it is done). Phones: the list is the page, the panel a
 * bottom sheet whose foot always shows. The controller (app/main.js) calls paint() after every change. Classic script.
 *   SlopShrink.layout = { frame, panel, paint(), list() } */
(function (g) {
  'use strict';
  const S = g.SlopShrink, $ = (id) => document.getElementById(id), W = S.words, t = W.t;
  const A = () => S.app;
  const fr = g.SlopFrame.mount($('sk-main'), {
    list: $('sk-list'), view: $('sk-view'), panel: $('sk-panel'), phone: '(max-width: 900px)', panelLabel: 'shrink.app.settings',
    storageKey: 'shrink', command: false, phoneButton: false, width: 320, min: 280, max: 480,
  });
  const groups = [...document.querySelectorAll('#sk-settings > .sk-group')];
  const panel = g.SlopFrame.panel($('sk-panel'), { title: t('shrink.app.panel') });
  $('sk-back').addEventListener('click', () => fr.showList());
  $('sk-panel-open').addEventListener('click', () => fr.openSheet());

  function planRows(it) {
    if (!it) return { title: t('shrink.plan.title'), key: 'plan', note: t('shrink.plan.no_video') };
    const p = A().planFor(it), s = S.settings.get(), rows = [];
    if (it.info.needsProbe) return { title: t('shrink.plan.title'), key: 'plan', note: t('shrink.plan.probe') };
    if (!p.ok) return { title: t('shrink.plan.title'), key: 'plan', cls: 'sk-plan-bad', note: t('shrink.plan.too_small', { goal: W.size(p.target), len: W.len(p.duration), min: W.size(p.minBytes) }) };
    rows.push([t('shrink.plan.expected'), t('shrink.plan.expected_v', { size: W.size(p.expected) })]);
    rows.push([t('shrink.plan.picture'), t('shrink.plan.picture_v', { w: String(p.w), h: String(p.h), fps: String(p.fps) })]);
    rows.push([t('shrink.plan.video'), W.kbps(p.videoKbps)]);
    rows.push([t('shrink.plan.sound'), p.audioKbps ? t(p.mono ? 'shrink.plan.sound_mono' : 'shrink.plan.sound_stereo', { kbps: W.kbps(p.audioKbps) }) : t('shrink.plan.sound_none')]);
    rows.push([t('shrink.plan.look'), t('shrink.plan.look_' + p.look)]);
    const ch = A().engineFor(it, s);
    rows.push([t('shrink.plan.engine'), ch ? t('shrink.plan.eng_' + ch.engine) : t('shrink.plan.eng_checking')]);
    const notes = [];
    if (p.already) notes.push(t('shrink.plan.already', { size: W.size(it.info.size) }));
    if (ch && ch.engine === 'ffmpeg' && ch.why && ch.why !== 'chosen') notes.push(t('shrink.plan.why_' + ch.why, { codec: (it.info.video && it.info.video.label) || '?', format: s.format.toUpperCase() }));
    if (ch && ch.engine === 'none') notes.push(t('shrink.err.browser_only'));
    return { title: t('shrink.plan.title'), key: 'plan', rows, note: notes.join(' ') || undefined, cls: p.look === 'low' ? 'sk-plan-warn' : '' };
  }

  function resultSection(it) {
    const st = A().state(), done = st.items.filter((x) => x.result);
    if (!it || !it.result) return null;
    return { title: t('shrink.res.title'), key: 'result', actions: [
      { id: 'sk-act-download', label: t('shrink.act.download'), disabled: st.busy, run: () => A().download() },
      { id: 'sk-act-drive', label: t('shrink.act.drive'), disabled: st.busy || !g.SlopHub, run: () => A().toDrive() },
      { id: 'sk-act-openin', label: t('shrink.act.open_in'), disabled: st.busy || !g.SlopOuttake, menu: () => S.save.openInItems(it) },
      done.length > 1 ? { id: 'sk-act-zip', label: t('shrink.act.zip', { n: done.length }), disabled: st.busy || !g.SlopZip, run: () => A().zipAll() } : null,
    ] };
  }

  /** The foot: Shrink (this video, or every one not done), Cancel while it runs, Download when this one is done. */
  function footer() {
    const st = A().state(), it = st.item, s = S.settings.get(), goal = W.goal(s);
    if (st.busy) return [{ id: 'sk-cancel', label: t('menu.cancel'), primary: true, title: t('shrink.run.cancel_tip'), run: () => A().cancel() }];
    const todo = st.items.filter((x) => !A().fresh(x)), p = it ? A().planFor(it) : null;
    const other = todo.length > 1 || (todo.length === 1 && todo[0] !== it);   // Shrink makes the others, not this one
    const go = { id: 'sk-run', label: other ? t('shrink.run.go_all', { n: todo.length, size: goal }) : it && it.result ? t('shrink.run.again', { size: goal }) : t('shrink.run.go', { size: goal }),
      primary: true, title: t('shrink.run.tip'), disabled: !it || (todo.length <= 1 && p && !p.ok && !it.info.needsProbe), run: () => A().run() };
    if (it && A().fresh(it)) {
      const dl = { id: 'sk-download', label: t('shrink.act.download'), primary: true, run: () => A().download() };
      return todo.length ? [go, Object.assign(dl, { primary: false })] : [dl, { id: 'sk-drive', label: t('shrink.act.drive'), disabled: !g.SlopHub, run: () => A().toDrive() }];
    }
    return [go];
  }

  let shape = '';
  function paint() {
    const st = A().state(), it = st.item;
    const now = JSON.stringify([st.items.map((x) => [x.id, x.status, !!x.result]), st.busy, it && it.id, S.settings.key(), it && A().engineFor(it, S.settings.get()), g.SlopI18n && g.SlopI18n.lang]);
    if (now !== shape) {
      shape = now;
      panel.setTitle(it ? it.name : t('shrink.app.panel'));
      panel.render([...groups.map((gr) => ({ title: t(gr.dataset.key), key: gr.dataset.title, settings: gr })), planRows(it), resultSection(it)]);
      list();
    }
    panel.footer(footer(), { note: t('shrink.run.keys_note'), more: t('ui.settings'), stack: !!(it && it.result) });
  }

  function rowState(x) {
    if (x.status === 'running') return t('shrink.list.running', { pct: Math.round((x.frac || 0) * 100) + ' %' });
    if (x.result) return t(x.result.over ? 'shrink.list.over' : 'shrink.list.done', { size: W.size(x.result.blob.size) });
    return t('shrink.list.' + (x.status === 'failed' ? 'failed' : x.status === 'cancelled' ? 'cancelled' : 'waiting'));
  }
  function list() {
    const st = A().state(), rows = $('sk-rows');
    fr.setList(st.items.length > 1);
    $('sk-back').hidden = st.items.length < 2;
    $('sk-count').textContent = t('shrink.list.count', { n: st.items.length });
    $('sk-back').textContent = t('shrink.list.back', { n: st.items.length });
    rows.replaceChildren(...st.items.map((x) => {
      const li = document.createElement('li'), b = document.createElement('button'), name = document.createElement('span'), meta = document.createElement('span'), del = document.createElement('button');
      li.className = 'sk-row' + (x === st.item ? ' sk-on' : '') + (x.result ? ' sk-row-done' : '');
      li.dataset.id = String(x.id);
      b.type = 'button'; b.className = 'sk-row-open';
      if (x === st.item) b.setAttribute('aria-current', 'true');
      name.className = 'sk-row-name'; name.textContent = x.name;
      meta.className = 'sk-row-meta';
      meta.textContent = t('shrink.list.meta', { size: W.size(x.info.size), len: W.len(x.info.duration), state: rowState(x) });
      b.append(name, meta);
      b.addEventListener('click', () => { A().select(x); fr.showView(); });
      del.type = 'button'; del.className = 'sui-btn sk-row-del'; del.textContent = '×'; del.disabled = st.busy;
      del.setAttribute('aria-label', t('shrink.list.remove', { name: x.name })); del.title = del.getAttribute('aria-label');
      del.addEventListener('click', () => A().remove(x));
      li.append(b, del);
      return li;
    }));
  }
  /** The live percentage on the running row, without drawing the list again. */
  function rowProgress(x) {
    const li = document.querySelector(`#sk-rows .sk-row[data-id="${x.id}"] .sk-row-meta`);
    if (li) li.textContent = t('shrink.list.meta', { size: W.size(x.info.size), len: W.len(x.info.duration), state: rowState(x) });
  }

  // right-click (or the Menu key) on a video in the list: shrink it, download it, remove it
  if (g.SlopCtx) g.SlopCtx.bind($('sk-rows'), (target) => {
    const li = target && target.closest && target.closest('.sk-row'), st = A().state();
    const x = li && st.items.find((y) => String(y.id) === li.dataset.id);
    if (!x) return null;
    return [
      { label: t('shrink.ctx.shrink'), disabled: st.busy, act: () => { A().select(x); A().run({ only: x }); } },
      { label: t('shrink.act.download'), disabled: !x.result, act: () => { A().select(x); A().download(); } },
      '-',
      { label: t('shrink.ctx.remove'), disabled: st.busy, act: () => A().remove(x) },
    ];
  });

  W.on(() => { panel.setTitle(A().state().item ? A().state().item.name : t('shrink.app.panel')); shape = ''; paint(); });
  S.layout = { frame: fr, panel, paint, list, rowProgress, refresh: () => { shape = ''; paint(); } };
})(typeof window !== 'undefined' ? window : globalThis);
