/* Slop Speak: the panel's settings. The browser's voices by language (the page's language first; those on this device
 * before the online ones, which are marked: their maker's server hears the text), speed and pitch, the text size and the
 * word highlight; for an audio file, the model's voice and WAV or MP3. Kept in localStorage (slop.speak.settings).
 * Classic script: SlopSpeak.settings.
 *   init(onChange)  fills and wires the controls; onChange(what) after each change ('voice', 'rate', 'size', 'file' …)
 *   get()           { voiceId, lang, rate, pitch, size, words, mvoice, format }   voice() → the SpeechSynthesisVoice or null
 *   set(partial)    checks and applies values (the assistant's commands), refresh() redraws the voice lists */
(function (g) {
  'use strict';
  const R = (g.SlopSpeak = g.SlopSpeak || {});
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const KEY = 'slop.speak.settings';
  const V = () => R.voices, M = () => g.SlopSpeakModels;
  const DEF = { voiceId: '', lang: '', rate: 1, pitch: 1, size: 'm', words: true, mvoice: 'af_heart', format: 'wav' };
  let s = Object.assign({}, DEF), items = [], notify = () => {};

  function load() { try { Object.assign(s, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* private mode */ } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode */ } }
  const uiLang = () => (g.SlopI18n && g.SlopI18n.get && g.SlopI18n.get()) || navigator.language || 'en';
  /** A language's name in the page's language ('Swedish', 'svenska'), the code when the browser has no name. */
  function langName(code) {
    try { const n = new Intl.DisplayNames([uiLang()], { type: 'language' }).of(code); if (n && n !== code) return n.charAt(0).toLocaleUpperCase() + n.slice(1); } catch (e) { /* old browser */ }
    return code;
  }
  const opt = (value, label) => Object.assign(document.createElement('option'), { value, textContent: label });

  function synthVoices() { try { return g.speechSynthesis ? g.speechSynthesis.getVoices() : []; } catch (e) { return []; } }
  /** The voice lists: every language with voices, then that language's voices, on this device first. */
  function refresh() {
    items = V().list(synthVoices());
    const langSel = $('sp-lang'), voiceSel = $('sp-voice');
    const chosen = V().pick(items, { id: s.voiceId, lang: s.lang || uiLang() });
    if (chosen && !items.some((v) => v.id === s.voiceId)) s.lang = s.lang || chosen.base;
    const langs = V().languages(items).map((l) => l.base).sort((a, b) => langName(a).localeCompare(langName(b), uiLang()));
    langSel.replaceChildren(...langs.map((b) => opt(b, langName(b))));
    const lang = chosen ? (items.some((v) => v.base === s.lang) ? s.lang : chosen.base) : '';
    langSel.value = lang; langSel.disabled = !langs.length;
    const here = items.filter((v) => v.base === lang), local = here.filter((v) => v.local), online = here.filter((v) => !v.local);
    const group = (label, list) => { const og = document.createElement('optgroup'); og.label = label; og.append(...list.map((v) => opt(v.id, v.name + (v.lang.includes('-') ? ' (' + v.lang + ')' : '')))); return og; };
    voiceSel.replaceChildren(...[local.length ? group(t('speak.set.on_device'), local) : null, online.length ? group(t('speak.set.online'), online) : null].filter(Boolean));
    const pick = here.find((v) => v.id === s.voiceId) || V().pick(here, { lang: s.lang || uiLang() });
    voiceSel.value = pick ? pick.id : ''; voiceSel.disabled = !here.length;
    s.voiceId = pick ? pick.id : s.voiceId;
    note();
  }
  function note() {
    const v = voice(), el = $('sp-voice-note');
    el.textContent = !items.length ? t('speak.set.no_voices') : v && !v.localService ? t('speak.set.online_note') : '';
    el.classList.toggle('sp-warn', !!(v && !v.localService) || !items.length);
    $('sp-try').disabled = !v;
  }
  function voice() { const it = items.find((v) => v.id === s.voiceId); return it ? it.voice : null; }
  function modelVoices() {
    const sel = $('sp-mvoice'), regions = { us: 'en-US', gb: 'en-GB' };
    sel.replaceChildren(...M().VOICES.map((v) => opt(v.id, t('speak.save.voice_label', { name: v.name, accent: langName(regions[v.accent]), gender: t('speak.save.' + (v.gender === 'f' ? 'female' : 'male')) }))));
    if (!M().voice(s.mvoice)) s.mvoice = M().DEFAULT_VOICE;
    sel.value = s.mvoice;
  }
  function seg(id, value) { for (const b of $(id).querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', String(b.dataset.v === value)); }
  function draw() {
    const fmt = (n) => (g.SlopI18n && g.SlopI18n.num ? g.SlopI18n.num(n, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : n.toFixed(1));
    $('sp-rate').value = String(s.rate); $('sp-rate-out').textContent = t('speak.set.rate_x', { x: fmt(s.rate) });
    $('sp-pitch').value = String(s.pitch); $('sp-pitch-out').textContent = fmt(s.pitch);
    seg('sp-size', s.size); seg('sp-format', s.format);
    $('sp-words').checked = !!s.words;
    $('sp-mvoice').value = s.mvoice;
  }
  function set(p) {
    const X = V();
    if ('rate' in p) s.rate = X.clamp(p.rate, X.RATE.min, X.RATE.max, s.rate);
    if ('pitch' in p) s.pitch = X.clamp(p.pitch, X.PITCH.min, X.PITCH.max, s.pitch);
    if ('size' in p && ['m', 'l', 'xl'].includes(p.size)) s.size = p.size;
    if ('words' in p) s.words = !!p.words;
    if ('format' in p && ['wav', 'mp3'].includes(p.format)) s.format = p.format;
    if ('mvoice' in p && M().voice(p.mvoice)) s.mvoice = p.mvoice;
    if ('voiceId' in p && items.some((v) => v.id === p.voiceId)) { s.voiceId = p.voiceId; s.lang = items.find((v) => v.id === p.voiceId).base; refresh(); }
    if ('lang' in p && items.some((v) => v.base === p.lang)) { s.lang = p.lang; s.voiceId = ''; refresh(); }
    save(); draw(); note();
  }
  function init(onChange) {
    notify = onChange || notify;
    load();
    s.rate = V().clamp(s.rate, V().RATE.min, V().RATE.max, 1); s.pitch = V().clamp(s.pitch, V().PITCH.min, V().PITCH.max, 1);
    const change = (what, p) => { set(p); notify(what); };
    $('sp-lang').addEventListener('change', (e) => change('voice', { lang: e.target.value }));
    $('sp-voice').addEventListener('change', (e) => change('voice', { voiceId: e.target.value }));
    $('sp-rate').addEventListener('input', (e) => change('rate', { rate: e.target.value }));
    $('sp-pitch').addEventListener('input', (e) => change('rate', { pitch: e.target.value }));
    $('sp-reset').addEventListener('click', () => change('rate', { rate: 1, pitch: 1 }));
    $('sp-words').addEventListener('change', (e) => change('words', { words: e.target.checked }));
    $('sp-mvoice').addEventListener('change', (e) => change('file', { mvoice: e.target.value }));
    for (const [id, key, what] of [['sp-size', 'size', 'size'], ['sp-format', 'format', 'file']]) {
      $(id).addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) change(what, { [key]: b.dataset.v }); });
    }
    if (g.speechSynthesis && g.speechSynthesis.addEventListener) g.speechSynthesis.addEventListener('voiceschanged', () => { refresh(); notify('voices'); });
    modelVoices(); refresh(); draw();
  }
  /** After a language change: the lists' labels. */
  function redraw() { modelVoices(); refresh(); draw(); }
  R.settings = { init, get: () => Object.assign({}, s), set, voice, refresh, redraw, items: () => items, langName, DEF };
})(window);
