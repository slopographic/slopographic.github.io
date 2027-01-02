/* Slop Translate: the panel's Engine section. What translates the chosen pair on this device, said in a line (the
 * browser's translator, ready or to download once; the model on this device; or why nothing can), the choice of engine,
 * and, when a model is needed or chosen, the model with its size and licence, Download (after the shared notice) with
 * progress and Cancel. Classic script. Exposes SlopTranslate.engineUi = { init(), refresh(), reveal(), load() }. */
(function (g) {
  'use strict';
  const T = g.SlopTranslate, U = T.util, S = T.state, $ = U.$, t = U.t;
  const MB = 1048576;
  let ctl = null, last = null, n = 0;
  const size = (mb) => (g.SlopFirstRun && g.SlopFirstRun.size ? g.SlopFirstRun.size(mb * MB) : mb >= 1024 ? (mb / 1024).toFixed(1) + ' GB' : Math.round(mb) + ' MB');
  const src = () => (S.from !== 'auto' ? S.from : S.detected ? S.detected.lang : (T.detect.detect($('tl-src').value)[0] || {}).lang || '');

  function fillPref() {
    const sel = $('tl-pref');
    sel.replaceChildren(...T.engines.PREFS.map((p) => U.el('option', { value: p }, t('translate.engine.' + p))));
    sel.value = S.pref;
  }
  async function fillModels() {
    const sel = $('tl-model-pick');
    let list = [];
    try { list = await T.model.choices(); } catch (e) { list = []; }
    sel.replaceChildren(...list.map((m) => U.el('option', { value: m.id }, t('translate.model.option', { name: m.name, size: size(m.sizeMB) }))));
    sel.value = T.model.chosen();
    if (!sel.value && list[0]) sel.value = list[0].id;
    return list;
  }
  /** The status line and the model block, for the pair as it stands. */
  let watching = false;
  async function refresh() {
    const my = ++n, from = src(), to = S.to;
    // a model loaded or closed in another tab (Slop AI) changes what translates here (the kit is there once a model was asked)
    if (!watching && g.SlopAI && g.SlopAI.on) { watching = true; g.SlopAI.on('change', () => refresh()); }
    const plan = await T.engines.plan(from, to, S.pref);
    if (my !== n) return;
    last = plan;
    const pair = { from: from ? T.view.langName(from) : t('translate.engine.any'), to: T.view.langName(to) };
    let line;
    if (plan.kind === 'test') line = t('translate.engine.test');
    else if (plan.kind === 'builtin' && plan.state === 'ready') line = t('translate.engine.builtin_ready', pair);
    else if (plan.kind === 'builtin' && plan.state === 'download') line = t('translate.engine.builtin_download', pair);
    else if (plan.kind === 'builtin' && plan.state === 'downloading') line = t('translate.engine.builtin_downloading', pair);
    else if (plan.state === 'ready') { const r = T.model.ready(); line = t(r && r.remote ? 'translate.engine.model_remote' : 'translate.engine.model_ready', { name: (r && r.name) || '' }); }
    else if (plan.state === 'need-model') line = t('translate.engine.need_model');
    else line = T.go.explain(new Error(plan.why), from, to);
    const st = $('tl-engine-status');
    st.textContent = line;
    st.className = 'tl-status' + (plan.state === 'ready' ? ' tl-ok' : plan.state === 'none' ? ' tl-bad' : '');
    const wantModel = plan.kind === 'model' && plan.state !== 'none' && !(plan.state === 'ready' && T.model.ready() && T.model.ready().remote);
    $('tl-model').hidden = !(wantModel || (S.pref === 'model' && plan.state !== 'none'));
    if (!$('tl-model').hidden) await modelBlock();
    if (T.panel) T.panel.paint();
  }
  async function modelBlock() {
    const list = await fillModels(), id = $('tl-model-pick').value, m = list.find((x) => x.id === id);
    const st = m ? await T.model.status(id) : 'none';
    const ready = T.model.ready(), here = ready && !ready.remote && m && ready.name === m.name;
    $('tl-model-note').textContent = m ? t('translate.model.note', { size: size(m.sizeMB), licence: m.licence }) : '';
    const b = $('tl-model-get');
    b.textContent = t(here ? 'translate.model.loaded' : st === 'ready' ? 'translate.model.use' : st === 'partial' ? 'translate.model.resume' : 'translate.model.download');
    b.disabled = !!here || !!ctl || !m;
    b.classList.toggle('sui-primary', !here && !ready);
  }
  /** Download (when needed, after the notice) and load the chosen model. Resolves true when it is ready. */
  async function load() {
    if (ctl) return false;
    const id = $('tl-model-pick').value || T.model.chosen();
    ctl = new AbortController();
    const prog = $('tl-model-prog'), msg = $('tl-model-msg');
    $('tl-model-stop').hidden = false; $('tl-model-get').disabled = true;
    msg.textContent = t('translate.model.starting'); msg.classList.remove('tl-bad');
    try {
      const ok = await T.model.load(id, { signal: ctl.signal, onProgress: (p) => { prog.hidden = false; prog.value = p; msg.textContent = t('translate.model.loading', { pct: Math.round(p * 100) }); } });
      msg.textContent = ok ? t('translate.model.ready') : '';
      return ok;
    } catch (e) {
      msg.textContent = ctl.signal.aborted ? t('translate.model.cancelled') : t('translate.model.failed', { msg: (e && e.message) || String(e) });
      msg.classList.toggle('tl-bad', !ctl.signal.aborted);
      return false;
    } finally {
      ctl = null; prog.hidden = true; $('tl-model-stop').hidden = true;
      refresh();
    }
  }
  /** Brings the model block into view (a phone opens the sheet) when Translate needs a model first. */
  function reveal() {
    const fr = T.panel && T.panel.frame;
    if (fr && fr.isPhone && fr.isPhone()) fr.openSheet();
    refresh().then(() => { const b = $('tl-model-get'); if (!b.disabled && b.offsetParent) b.focus(); });
  }
  function init() {
    fillPref();
    $('tl-pref').addEventListener('change', () => { S.pref = $('tl-pref').value; S.save(); refresh(); });
    $('tl-model-pick').addEventListener('change', () => { T.model.choose($('tl-model-pick').value); modelBlock(); });
    $('tl-model-get').addEventListener('click', async () => { if (await load() && $('tl-src').value.trim()) T.go.translate(); });
    $('tl-model-stop').addEventListener('click', () => { if (ctl) ctl.abort(); });
    U.onLang(() => { fillPref(); refresh(); });
    refresh();
  }
  T.engineUi = { init, refresh, reveal, load, get plan() { return last; } };
})(window);
