/* Slop Stems: the mixer, one row per stem: its colour and name, a small waveform of it, Solo, Mute, its volume and a ⋯ menu
 * (that stem alone: download it, save it to Slop Drive). Right-click or the Menu key on a row opens the same menu (SlopCtx).
 * The rows only report what is pressed; main.js changes the state (with undo) and calls update(). Classic script:
 * SlopStems.mixerUI.
 *   mount(host, { change(index, patch, key), menu(index) → menu items })
 *   show(stems: [{ id, buffer }], state)    new rows (a new split); state: the mixer's stems (core/mixer.js)
 *   update(state)                           the buttons and sliders follow the state (an undo, a key, the assistant) */
(function (g) {
  'use strict';
  const S = (g.SlopStems = g.SlopStems || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let host = null, o = null, rows = [], shown = [];
  const el = (tag, cls, attrs) => { const n = document.createElement(tag); if (cls) n.className = cls; for (const k in attrs || {}) n.setAttribute(k, attrs[k]); return n; };
  const name = (id) => t('stems.stem.' + id);

  function row(stem, i, st) {
    const nm = name(stem.id), r = el('div', 'st-row', { 'data-stem': stem.id, role: 'group', 'aria-label': nm });
    r.style.setProperty('--c', `var(--st-${stem.id})`);
    const label = el('span', 'st-row-name'); label.append(el('span', 'st-swatch', { 'aria-hidden': 'true' }), document.createTextNode(nm));
    const wave = el('canvas', 'st-row-wave', { 'aria-hidden': 'true' });
    const solo = el('button', 'sui-btn st-sm st-solo', { type: 'button', 'aria-pressed': 'false', 'aria-label': t('stems.mix.solo_aria', { stem: nm }), title: t('stems.mix.solo_title', { key: 'Shift+' + (i + 1) }) });
    solo.textContent = t('stems.mix.solo_short');
    const mute = el('button', 'sui-btn st-sm st-mute', { type: 'button', 'aria-pressed': 'false', 'aria-label': t('stems.mix.mute_aria', { stem: nm }), title: t('stems.mix.mute_title', { key: String(i + 1) }) });
    mute.textContent = t('stems.mix.mute_short');
    const vol = el('input', 'st-vol', { type: 'range', min: '0', max: '150', step: '1', 'aria-label': t('stems.mix.volume_aria', { stem: nm }) });
    const out = el('output', 'st-vol-out');
    const more = el('button', 'sui-btn st-sm st-more', { type: 'button', 'aria-haspopup': 'menu', 'aria-label': t('stems.mix.more_aria', { stem: nm }), title: t('stems.mix.more_aria', { stem: nm }) });
    more.textContent = '⋯';
    solo.addEventListener('click', () => o.change(i, { solo: !rows[i].st.solo }, null));
    mute.addEventListener('click', () => o.change(i, { mute: !rows[i].st.mute }, null));
    vol.addEventListener('input', () => o.change(i, { gain: Number(vol.value) / 100 }, 'gain:' + i));
    vol.addEventListener('dblclick', () => o.change(i, { gain: 1 }, null));
    more.addEventListener('click', () => { const b = more.getBoundingClientRect(); g.SlopUI.menu(o.menu(i), b.left, b.bottom + 4); });
    const controls = el('span', 'st-row-ctl');
    controls.append(solo, mute, vol, out, more);
    r.append(label, wave, controls);
    rows[i] = { r, solo, mute, vol, out, wave, st };
    return r;
  }
  function apply(i, st) {
    const x = rows[i];
    if (!x) return;
    x.st = st;
    x.solo.setAttribute('aria-pressed', String(!!st.solo));
    x.mute.setAttribute('aria-pressed', String(!!st.mute));
    const v = Math.round(st.gain * 100);
    if (Number(x.vol.value) !== v) x.vol.value = String(v);
    x.out.textContent = v + ' %';
  }
  function update(state) {
    const heard = S.mixer.heard(state);
    state.forEach((st, i) => { apply(i, st); if (rows[i]) rows[i].r.classList.toggle('st-silent', !heard[i]); });
  }
  function waves() {
    rows.forEach((x, i) => {
      const b = shown[i] && shown[i].buffer;
      if (!b || !x.wave.clientWidth) return;
      const w = Math.round(x.wave.clientWidth * Math.min(2, g.devicePixelRatio || 1));
      S.wave.paint(x.wave, S.wave.peaks([b.getChannelData(0), b.getChannelData(1)], w), g.getComputedStyle(x.r).getPropertyValue('--c').trim() || '#888');
    });
  }
  function show(stems, state) {
    shown = stems.slice(); rows = [];
    host.replaceChildren(...stems.map((s, i) => row(s, i, state[i])));
    update(state);
    g.requestAnimationFrame(waves);
  }
  function mount(el2, opts) {
    host = el2; o = opts;
    if (g.SlopCtx) g.SlopCtx.bind(host, (target) => { const r = target && target.closest && target.closest('.st-row'); return r ? o.menu([...host.children].indexOf(r)) : null; });
    if (g.ResizeObserver) new g.ResizeObserver(() => waves()).observe(host);
  }
  S.mixerUI = { mount, show, update, redraw: waves };
})(window);
