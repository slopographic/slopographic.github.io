/* Slop Watermark: the watermark (the shared panel, shared/watermark/panel.js, in the side panel), its saved copy in this
 * browser and the per-group overrides. Classic script. Exposes window.WMSettings. The saved copy is one localStorage
 * record { v: 2, data: { spec, groups } }; a logo rides inside the spec when the record stays under 2.5 MB (a bigger one
 * is kept in My watermarks, which has room). A record from before the spec ({ v: 1, data: { cfg, logo, groups } }) still
 * loads. Every storage call is in try/catch: without storage the page still works. Each change is one undo step
 * (SlopUndo, shared/ui/undo.js: Ctrl+Z, the wm.undo command); a run of changes to one field is one step, and Reset
 * says so in a toast with Undo.
 *   init({ onChange }) ; restore() ; spec() ; set(spec, label) ; panel() ; group(kind) ; setGroup(kind, patch) ;
 *   specFor(kind) ; undo() ; canUndo() */
(function () {
  'use strict';
  const KEY = 'slopwatermark.setup', VERSION = 2, LIMIT = 2.5 * 1048576;
  const $ = window.WMUtil.$, t = window.WMUtil.t, G = window.WMGroups, S = window.SlopWatermarkSpec;
  const state = { spec: S.defaults(), groups: {} };
  let onChange = () => {}, saveTimer = 0, panel = null, lastKey = null;
  const history = window.SlopUndo ? window.SlopUndo.create({ limit: 100 }) : null;

  function status(text) { $('wm-saved').textContent = text; }
  function saveNow() {
    try {
      let rec = JSON.stringify({ v: VERSION, data: { spec: state.spec, groups: state.groups } }), note = t('watermark.saved.plain');
      if (rec.length > LIMIT) {
        const bare = Object.assign({}, state.spec, { layers: state.spec.layers.map((L) => Object.assign({}, L, { logo: '' })) });
        rec = JSON.stringify({ v: VERSION, data: { spec: bare, groups: state.groups } });
        note = t('watermark.saved.no_logo');
      } else if (state.spec.layers.some((L) => L.logo)) note = t('watermark.saved.logo');
      localStorage.setItem(KEY, rec);
      status(note);
    } catch (e) { status(t('watermark.saved.blocked')); }
  }
  function persist() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 250); }
  function changed() { persist(); onChange(); }

  /** Keeps the setup as it is now as an undo step, unless this change goes on the run of changes the last step began. */
  function remember(label, key) {
    if (!history || (key && key === lastKey && history.size)) return;
    lastKey = key || null;
    const prev = { spec: state.spec, groups: Object.assign({}, state.groups) };
    history.push(label || t('watermark.undo.change'), async () => {
      lastKey = null;
      state.spec = prev.spec; state.groups = prev.groups;
      if (panel) panel.set(state.spec);
      changed();
      return { ok: true };
    });
  }
  /** Undoes the newest change and says what was undone. */
  async function undo() {
    if (!history || (window.WMApp && window.WMApp.busy())) return;
    const r = await history.undo();
    window.SlopUI.toast(r.ok ? t('watermark.undo.undone', { what: r.label }) : r.message);
  }

  function set(spec, label) { remember(label); state.spec = S.normalize(spec); if (panel) panel.set(state.spec); changed(); }
  /** A group's override. Turning it on copies the shared watermark; off drops it, so the group follows the shared one. */
  function setGroup(kind, patch) {
    const next = Object.assign({}, group(kind), patch);
    remember(t('watermark.undo.group'), 'group:' + kind + ':' + Object.keys(patch).join());
    if (next.on) state.groups[kind] = next; else delete state.groups[kind];
    changed();
  }
  function group(kind) { return state.groups[kind] || G.overrideFrom(state.spec); }

  function init(opts) {
    onChange = (opts && opts.onChange) || onChange;
    panel = window.SlopWatermarkPanel.mount($('wm-settings'), {
      value: state.spec,
      media: { pages: false, time: false },
      onChange: (spec, how) => { remember(how && how.label, how && how.key); state.spec = spec; changed(); },
      actions: [
        { label: 'watermark.set.reset', title: 'watermark.set.reset_title', act: reset },
        { label: 'watermark.set.workflow', title: 'watermark.set.workflow_title', act: () => opts.toWorkflow && opts.toWorkflow() },
      ],
    });
    // the shared panel draws the two buttons once: marked, they follow a language change (shared/i18n apply())
    if (history) window.SlopUndo.keys(history, undo, { when: () => !(window.WMApp && window.WMApp.busy()) });
    const keys = [['watermark.set.reset', 'watermark.set.reset_title'], ['watermark.set.workflow', 'watermark.set.workflow_title']];
    $('wm-settings').querySelectorAll('.swp-actions > button').forEach((b, i) => {
      if (keys[i]) { b.dataset.i18n = keys[i][0]; b.dataset.i18nAttr = 'title:' + keys[i][1]; }
    });
  }

  /** Back to the defaults, groups too: one undo step, offered in the toast as well. */
  function reset() {
    remember(t('watermark.set.reset'));
    state.groups = {};
    state.spec = S.normalize(S.defaults());
    if (panel) panel.set(state.spec);
    changed();
    if (window.SlopUndo) window.SlopUndo.toast(t('watermark.undo.reset_done'), undo);
  }

  /** Puts back the saved setup when there is one (an old one too). Storage that is blocked or corrupt means the defaults. */
  function restore() {
    let rec = null;
    try { rec = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { rec = null; }
    const data = rec && rec.data && typeof rec.data === 'object' ? rec.data : null;
    if (!data || (rec.v !== 1 && rec.v !== VERSION)) return;
    if (rec.v === 1 && data.cfg && typeof data.cfg === 'object') state.spec = S.fromCfg(data.cfg, data.logo && data.logo.dataUrl);
    else if (data.spec) state.spec = S.normalize(data.spec);
    else return;
    state.groups = {};
    for (const k of G.KINDS) { const ov = G.clean(data.groups && data.groups[k], state.spec); if (ov) state.groups[k] = ov; }
    if (panel) panel.set(state.spec);
    status(t(state.spec.layers.some((L) => L.logo) ? 'watermark.saved.logo' : 'watermark.saved.plain'));
  }

  window.WMSettings = {
    init, restore, set, setGroup, group, undo,
    canUndo: () => !!history && history.size > 0,
    spec: () => state.spec,
    panel: () => panel,
    specFor: (kind) => G.applyOverride(state.spec, state.groups[kind]),
  };
})();
