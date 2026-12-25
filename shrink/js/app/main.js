/* Slop Shrink: the controller. Videos come in through the one intake (shared/intake, spec 'shrink': Open video…, From
 * Slop Drive…, a drop, a paste, ?drive=, a launch, the sample) and each joins the list. Shrink makes this one, or every one
 * not made with the current settings, one after another (engine/run.js); Cancel stops it. Removing a video and every
 * change of a setting is one step of Undo (Ctrl+Z, and the toast's Undo). The page's layout is app/layout.js, the middle
 * app/view.js. Classic script, after the other shrink scripts. Exposes SlopShrink.app for commands.js and the tests.
 *   open(file), run({ only }), cancel(), select(item), remove(item), undo(), download(), toDrive(), zipAll(),
 *   withEngine(engine), state(), planFor(item), engineFor(item, settings), fresh(item) */
(function (g) {
  'use strict';
  const S = g.SlopShrink, $ = (id) => document.getElementById(id), W = S.words, t = W.t;
  const st = { items: [], item: null, busy: false, cancelled: false, job: null };
  const history = [], picks = new Map();
  let nextId = 1, bar = null;
  const toast = (m, action) => { if (g.SlopUI && g.SlopUI.toast) g.SlopUI.toast(m, 3200, action || null); };

  const planFor = (it) => S.plan.make(it.info, S.settings.get());
  const fresh = (it) => !!(it && it.result && it.result.key === S.settings.key());
  /** The engine a shrink of this video would use with these settings (worked out once, in the background): null until known. */
  function engineFor(it, s) {
    const p = planFor(it);
    if (!p.ok || it.info.needsProbe) return null;
    const k = JSON.stringify([it.id, s.engine, s.format, p.w, p.h, p.fps, p.audioKbps > 0, p.mono]);
    if (picks.has(k)) return picks.get(k);
    picks.set(k, null);
    S.run.pick(it.info, p, s).then((c) => { picks.set(k, c); paint(); }, () => { picks.set(k, { engine: 'ffmpeg', why: 'failed' }); paint(); });
    return null;
  }
  function paint() {
    if (S.layout) S.layout.paint();
    S.view.result(st.item, !!(st.item && st.item.result && !fresh(st.item)));
    if (bar && bar.busy !== st.busy) { bar.busy = st.busy; bar.setActions(actions()); }   // the header's buttons, only when they change
  }
  function actions() {
    return [
      { id: 'open', label: t('shrink.app.open'), icon: 'open', disabled: st.busy, onClick: () => g.SlopIntake.pick({ to: 'shrink' }) },
      { id: 'drive', label: t('shrink.app.from_drive'), disabled: st.busy, onClick: () => g.SlopIntake.fromDrive({ to: 'shrink', title: t('shrink.app.drive_title') }) },
    ];
  }

  /** The one reader (the intake's process): the file becomes a video in the list, and the one shown. */
  async function open(file, o = {}) {
    const info = await S.source.open(file);
    if (info.noVideo) throw new Error(t('shrink.err.no_video', { name: file.name }));
    const it = { id: nextId++, name: file.name || 'video', file, info, url: URL.createObjectURL(file), status: 'ready', result: null, frac: 0, drive: o.drive || null };
    st.items.push(it);
    select(it);
    return it.name;
  }
  function select(it) {
    st.item = it || null;
    S.settings.redraw(st.item ? st.item.info : null);
    S.view.show(st.item);
    paint();
    return st.item;
  }
  function remove(it) {
    if (st.busy || !it) return false;
    const at = st.items.indexOf(it);
    if (at < 0) return false;
    st.items.splice(at, 1);
    history.push({ kind: 'remove', item: it, at });
    select(st.items[Math.min(at, st.items.length - 1)] || null);
    toast(t('shrink.act.removed', { name: it.name }), { label: t('shrink.act.undo'), run: () => undo() });
    return true;
  }
  /** Takes back the last change: a removed video comes back where it was, a setting goes back to what it was. */
  function undo() {
    if (st.busy) return false;
    const u = history.pop();
    if (!u) return false;
    if (u.kind === 'settings') S.settings.set(u.prev);
    else { st.items.splice(Math.min(u.at, st.items.length), 0, u.item); select(u.item); }
    S.view.note(t('shrink.act.undone'));
    return true;
  }

  function why(e, it) {
    if (e && e.name === 'AbortError') return t('shrink.err.cancelled');
    const code = e && e.code;
    if (code === 'too_small') { const p = e.plan; return t('shrink.plan.too_small', { goal: W.size(p.target), len: W.len(p.duration), min: W.size(p.minBytes) }); }
    if (code === 'unreadable') return t('shrink.err.unreadable', { name: it.name });
    if (code && /^(browser_|no_)/.test(code)) return t('shrink.err.browser_only');   // this browser's codecs, asked for by name, cannot
    if (e instanceof RangeError || /memory|allocation/i.test(String(e && e.message))) return t('shrink.err.memory');
    return t('shrink.err.failed', { name: it.name, why: (e && e.message) || String(e) });
  }
  async function runOne(it) {
    const s = S.settings.get(), key = S.settings.key(s);
    it.status = 'running'; it.frac = 0;
    S.view.note('');
    S.view.progress({ stage: s.engine === 'ffmpeg' ? 'engine' : 'video', pass: 1, frac: 0, left: null });
    paint();
    const job = st.job = S.run.start(it, s, (state) => { it.frac = state.frac; S.view.progress(state); S.layout.rowProgress(it); });
    try {
      const r = await job.done;
      if (it.result) URL.revokeObjectURL(it.result.url);
      it.result = Object.assign(r, { url: URL.createObjectURL(r.blob), name: S.plan.outName(it.name, s, s.format), key });
      it.status = 'done';
      S.view.note(t(r.over ? 'shrink.res.over_short' : 'shrink.res.done', { size: W.size(r.blob.size), goal: W.size(r.plan.target) }));
      return { name: it.name, ok: true, size: r.blob.size, over: !!r.over, engine: r.engine, passes: r.passes };
    } catch (e) {
      if (!(e && e.name === 'AbortError')) console.warn('Slop Shrink:', e);
      const msg = why(e, it);
      it.status = e && e.name === 'AbortError' ? 'cancelled' : 'failed';
      S.view.note(msg);
      if (it.status === 'failed') toast(msg);
      return { name: it.name, ok: false, why: msg };
    } finally { st.job = null; S.view.progress(null); }
  }
  /** Shrink: o.only, or every video not made with these settings (two or more), else the one shown (again). */
  async function run(o = {}) {
    if (st.busy) { toast(t('shrink.err.busy')); return null; }
    if (!st.item) { toast(t('shrink.err.nothing')); return null; }
    const todo = o.only ? [o.only] : st.items.filter((x) => !fresh(x));
    const queue = todo.length > 1 ? todo : [todo[0] || st.item];
    st.busy = true; st.cancelled = false;
    S.settings.lock(true);
    if (g.SlopGuard) g.SlopGuard.setUnsaved('shrink', true);
    const out = [];
    try {
      for (const it of queue) {
        if (st.cancelled) break;
        select(it);
        out.push(await runOne(it));
      }
    } finally {
      st.busy = false;
      S.settings.lock(false);
      if (g.SlopGuard) g.SlopGuard.setUnsaved('shrink', false);
      select(st.item);
    }
    return out;
  }
  function cancel() { if (!st.busy) return false; st.cancelled = true; if (st.job) st.job.cancel(); return true; }
  function withEngine(engine) { S.settings.edit({ engine }); return run({ only: st.item }); }
  const guard = async (p) => { try { return await p; } catch (e) { toast(e.message); throw e; } };

  function goalCards() {
    const box = document.createElement('div');
    box.className = 'sk-cards';
    for (const v of ['10', '25', 'custom']) {
      const b = document.createElement('button'), n = document.createElement('span'), w = document.createElement('span');
      b.type = 'button'; b.className = 'sk-card'; b.dataset.v = v;
      n.className = 'sk-card-n';
      if (v === 'custom') { n.dataset.i18n = 'shrink.goal.custom_btn'; n.textContent = t('shrink.goal.custom_btn'); } else n.dataset.mb = v;
      w.className = 'sk-card-w'; w.dataset.i18n = 'shrink.goal.card_' + v; w.textContent = t('shrink.goal.card_' + v);
      b.append(n, w);
      b.addEventListener('click', () => { S.settings.edit({ target: v }); g.SlopIntake.pick({ to: 'shrink' }); });
      box.append(b);
    }
    cardSizes(box);
    return box;
  }
  /** The cards' sizes in the language's way of writing them ('10 MB', '10 Mo'). */
  const cardSizes = (root) => { for (const n of root.querySelectorAll('.sk-card-n[data-mb]')) n.textContent = W.size(Number(n.dataset.mb) * 1e6); };

  function boot() {
    bar = g.SlopAppBar.mount($('sk-bar'), { home: '../', title: 'Slop Shrink', subtitle: t('shrink.app.subtitle'), actions: actions(), menu: [] });
    S.settings.init(() => paint(), (prev) => { history.push({ kind: 'settings', prev }); if (history.length > 60) history.shift(); });
    S.view.wire();
    g.SlopIntake.register({ id: 'shrink', limit: 20, driveAccept: ['video/*'],
      accept: { types: ['video/*'], exts: ['.mp4', '.m4v', '.mov', '.webm', '.mkv', '.avi', '.wmv', '.flv', '.3gp', '.ts', '.mts', '.m2ts', '.ogv', '.mpg', '.mpeg'], noun: 'shrink.app.noun' },
      process: (file, ctx) => open(file, { drive: ctx.drive ? ctx.drive.id : null }) });
    g.SlopDrop.attach($('sk-drop'), { intake: 'shrink', label: 'shrink.drop.label', hint: 'shrink.drop.hint', targets: [$('sk-view'), $('sk-list')],
      preview: { picture: goalCards(), steps: ['shrink.drop.step1', 'shrink.drop.step2', 'shrink.drop.step3'] },
      sample: { label: 'shrink.drop.sample', files: async () => [await S.sample.make()] } });
    const preset = new URLSearchParams(g.location.search).get('goal');   // a task page's link (?goal=25)
    if (preset && S.plan.PRESETS.some(([k]) => k === preset)) S.settings.set({ target: preset });
    W.on(() => { bar.setSubtitle(t('shrink.app.subtitle')); bar.setActions(actions()); cardSizes(document); S.settings.redraw(); if (st.item) S.view.show(st.item); paint(); });
    paint();
    if (g.SlopHub) g.SlopHub.register('shrink');
    g.SlopIntake.launch({ to: 'shrink' });
  }
  S.app = { open, run, cancel, select, remove, undo, withEngine, planFor, engineFor, fresh, canUndo: () => history.length > 0 && !st.busy,
    state: () => st, download: () => guard(Promise.resolve().then(() => S.save.download(st.item))), toDrive: () => guard(S.save.toDrive(st.item)),
    zipAll: () => guard(S.save.zipAll(st.items)), take: (files) => g.SlopIntake.take(files, { to: 'shrink' }) };
  document.addEventListener('DOMContentLoaded', () => {
    try { boot(); } catch (e) { console.error(e); toast(t('shrink.app.boot_failed', { why: e.message })); }
    document.body.classList.add('ready');
  });
})(typeof window !== 'undefined' ? window : globalThis);
