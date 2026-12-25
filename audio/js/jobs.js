/* Slop Audio: one long job at a time (an effect, reading files, making the file to save), with its line under the wave:
 * what is being done, how far it is, and Cancel (Escape too). Classic script, after core/pace.js: SlopAudio.job.
 *   run(label, fn)   → Promise of fn(tick, signal)'s result; tick is core/pace.js's (await it in loops). A cancelled job
 *                    resolves undefined and says so; another error is shown in plain words and thrown again
 *   busy(), cancel(), on(fn)   on: fn(busy) when a job starts or ends (the buttons are disabled meanwhile)
 *   note(text)       a line of news in the same place when no job runs ('' clears it) */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const $ = (id) => document.getElementById(id);
  let cur = null, noteTimer = 0;
  const fns = new Set();
  const emit = () => fns.forEach((fn) => { try { fn(!!cur); } catch (e) { console.error(e); } });

  function show(label, p) {
    const box = $('au-status');
    if (!box) return;
    box.hidden = false;
    box.classList.toggle('au-working', p != null);
    $('au-status-text').textContent = p == null ? label : `${label} ${Math.round(p * 100)}%`;
    $('au-status-bar').hidden = p == null;
    $('au-status-bar').value = p || 0;
    $('au-status-cancel').hidden = p == null;
  }
  function note(text, ms = 6000) {
    clearTimeout(noteTimer);
    if (cur) return;
    const box = $('au-status');
    if (!box) return;
    if (!text) { box.hidden = true; return; }
    show(text, null);
    if (ms) noteTimer = setTimeout(() => { if (!cur) box.hidden = true; }, ms);
  }
  async function run(label, fn) {
    if (cur) throw new Error(t('audio.err.busy'));
    clearTimeout(noteTimer);
    const ac = new AbortController();
    cur = { label, ac };
    show(label, 0);
    emit();
    const tick = A.pace.pace({ progress: (p) => { if (cur && cur.ac === ac) show(label, p); }, signal: ac.signal });
    try {
      const r = await fn(tick, ac.signal);
      cur = null; emit(); note('');
      return r;
    } catch (e) {
      cur = null; emit();
      if (e && e.name === 'AbortError') { note(t('audio.job.cancelled', { what: label })); return undefined; }
      note(t('audio.err.failed', { what: label, why: (e && e.message) || String(e) }), 12000);
      throw e;
    }
  }
  function cancel() { if (cur) cur.ac.abort(); }
  document.addEventListener('DOMContentLoaded', () => {
    const b = $('au-status-cancel');
    if (b) b.addEventListener('click', cancel);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cur && !(g.SlopUI && g.SlopUI.openDialogs)) { e.preventDefault(); cancel(); } });
  A.job = { run, cancel, note, busy: () => !!cur, label: () => (cur ? cur.label : ''), on(fn) { fns.add(fn); return () => fns.delete(fn); } };
})(typeof window !== 'undefined' ? window : globalThis);
