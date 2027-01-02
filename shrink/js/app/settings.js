/* Slop Shrink: the settings in the right panel (size goal, picture, sound, file), kept in this browser (localStorage
 * 'slop.shrink.settings'). The controls are the page's own (#sk-settings, index.html); the panel adopts them (layout.js).
 * Every change a person makes is one step Undo (Ctrl+Z) takes back. Classic script: SlopShrink.settings.
 *   init(onChange, onEdit)   wires the controls and restores the last settings; onEdit(previous) for each person's change
 *   get()                    the settings, checked (core/plan.js clean)
 *   set(patch, { edit })     changes some (the assistant, the tests, Undo), redraws, saves, calls onChange; edit: also onEdit
 *   reset()                  the defaults again (one undoable step)
 *   lock(on), redraw(info)   greys the controls out while a video is being made; draws them again (a video's own sizes) */
(function (g) {
  'use strict';
  const S = (g.SlopShrink = g.SlopShrink || {}), KEY = 'slop.shrink.settings';
  const $ = (id) => document.getElementById(id);
  let cur = null, changed = () => {}, edited = () => {}, info = null, locked = false;

  function load() { try { return JSON.parse(g.localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  function save() { try { g.localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e) { /* private mode: not kept */ } }

  function draw() {
    const W = S.words;
    W.options(info);
    for (const b of document.querySelectorAll('#sk-goal button')) {
      b.setAttribute('aria-pressed', String(b.dataset.v === cur.target));
      if (b.dataset.v !== 'custom') b.textContent = W.t('shrink.unit.mb', { n: W.num(Number(b.dataset.v)) });   // '10 MB', '10 Mo'
    }
    $('sk-goal-note').textContent = W.t('shrink.goal.' + cur.target);
    $('sk-custom-row').hidden = cur.target !== 'custom';
    if (document.activeElement !== $('sk-custom')) $('sk-custom').value = String(cur.custom);
    $('sk-size').value = cur.size; $('sk-fps').value = cur.fps; $('sk-audio').value = cur.audio;
    $('sk-mono').checked = cur.mono; $('sk-mono').disabled = cur.audio === 'off' || locked;
    $('sk-format').value = cur.format; $('sk-engine').value = cur.engine; $('sk-two').checked = cur.twoPass;
  }
  function set(patch, o = {}) {
    const prev = cur, next = S.plan.clean(Object.assign({}, cur, patch));
    if (JSON.stringify(next) === JSON.stringify(prev)) { draw(); return cur; }
    cur = next;
    draw(); save();
    if (o.edit) edited(prev);
    changed(cur);
    return cur;
  }
  const edit = (patch) => set(patch, { edit: true });
  function init(onChange, onEdit) {
    changed = onChange || changed; edited = onEdit || edited;
    cur = S.plan.clean(load());
    for (const b of document.querySelectorAll('#sk-goal button')) b.addEventListener('click', () => {
      edit({ target: b.dataset.v });
      if (b.dataset.v === 'custom') { const f = $('sk-custom'); f.focus(); f.select(); }
    });
    // typing a size updates the plan at once; leaving the field makes it one undoable step
    let before = null;
    $('sk-custom').addEventListener('input', (e) => {
      const n = Number(e.target.value);
      if (!before) before = cur;
      if (e.target.value !== '' && isFinite(n) && n >= 0.2) set({ custom: n });
    });
    $('sk-custom').addEventListener('change', (e) => {
      if (!before) before = cur;
      set({ custom: e.target.value });
      if (JSON.stringify(before) !== JSON.stringify(cur)) edited(before);
      before = null;
    });
    $('sk-size').addEventListener('change', (e) => edit({ size: e.target.value }));
    $('sk-fps').addEventListener('change', (e) => edit({ fps: e.target.value }));
    $('sk-audio').addEventListener('change', (e) => edit({ audio: e.target.value }));
    $('sk-mono').addEventListener('change', (e) => edit({ mono: e.target.checked }));
    $('sk-format').addEventListener('change', (e) => edit({ format: e.target.value }));
    $('sk-engine').addEventListener('change', (e) => edit({ engine: e.target.value }));
    $('sk-two').addEventListener('change', (e) => edit({ twoPass: e.target.checked }));
    $('sk-reset').addEventListener('click', () => reset());
    draw();
  }
  function reset() { return edit(Object.assign({}, S.plan.DEFAULTS)); }
  function lock(on) {
    locked = !!on;
    for (const n of document.querySelectorAll('.sk-group button, .sk-group input, .sk-group select')) n.disabled = locked;
    if (!locked) $('sk-mono').disabled = cur.audio === 'off';
  }
  /** The settings that make a file different: a result made with others is out of date. */
  const key = (s = cur) => JSON.stringify([S.plan.targetBytes(s), s.size, s.fps, s.audio, s.mono, s.format]);
  S.settings = { init, get: () => cur, set, edit, reset, lock, key, redraw: (i) => { if (i !== undefined) info = i; if (cur) draw(); } };
})(typeof window !== 'undefined' ? window : globalThis);
