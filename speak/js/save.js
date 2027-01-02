/* Slop Speak: the text as a sound file, made on this device by the voice model (js/tts/engine.js). The first time, a
 * dialog names the model, its maker, its size and its licence, and nothing is downloaded until the person presses
 * Download; it is then kept by this browser (Settings › Storage) and works offline. A text that does not read as English
 * asks first (the model speaks English only). The file is WAV, or MP3 through File convert's encoder (lamejs); it is
 * played in the page and goes out through SlopOuttake (Download, Save to Slop Drive, Open in…). Classic script:
 * SlopSpeak.save.
 *   init(onChange)   onChange() after every state change (the panel's foot and the result follow)
 *   make()           the whole flow (Promise; resolves the result or null when cancelled)
 *   cancel(), state() → 'idle' | 'download' | 'making', progress() → { done, total }, result() → { blob, name, secs } | null
 *   download(), toDrive(), openInItems(), discard(), status() (the model: 'installed' …), removeModel() */
(function (g) {
  'use strict';
  const R = (g.SlopSpeak = g.SlopSpeak || {});
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const toast = (m) => g.SlopUI && g.SlopUI.toast(m);
  const ROOT = new URL('../../', (document.currentScript && document.currentScript.src) || g.location.href).href;
  let st = 'idle', ctrl = null, prog = { done: 0, total: 0 }, made = null, audio = null, notify = () => {}, model = 'unknown', began = 0;
  const E = () => R.engine, M = () => g.SlopSpeakModels, L = () => g.SlopAIModels;

  function set(s) { st = s; notify(); }
  async function status() {
    const why = E().support();
    model = why ? 'unsupported' : await E().status().catch(() => 'unknown');
    line();
    return model;
  }
  const size = () => (L() ? L().formatSize(L().downloadBytes(M().MODEL)) : '');
  /** The line under the file settings: what the model is and where it stands, or the progress. */
  function line(text) {
    const el = $('sp-model'), why = E().support();
    el.textContent = text || (why ? t(why) : model === 'installed' || model === 'update' ? t('speak.model.ready') : t('speak.model.needed', { size: size() }));
    el.classList.toggle('sp-warn', !!why);
  }
  function bar(frac) {
    $('sp-progress').hidden = frac == null;
    $('sp-progress-bar').style.width = Math.round(Math.max(0, Math.min(1, frac || 0)) * 100) + '%';
  }

  /** The licence dialog: Download names the model, its maker, size and licence. Resolves true when the person agrees. */
  function consent() {
    const m = M().MODEL;
    const body = g.SlopUI.el('div', { class: 'sp-consent' },
      g.SlopUI.el('p', null, t('speak.model.ask', { name: m.name, maker: m.maker, size: size() })),
      g.SlopUI.el('ul', null,
        g.SlopUI.el('li', null, t('speak.model.licence', { licence: L() ? L().LICENCES[m.licence] : m.licence })),
        g.SlopUI.el('li', null, t('speak.model.from')),
        g.SlopUI.el('li', null, t('speak.model.kept'))),
      g.SlopUI.el('p', { class: 'sp-fine' }, g.SlopUI.el('a', { href: m.upstream, target: '_blank', rel: 'noopener' }, t('speak.model.about'))));
    return new Promise((resolve) => {
      let ok = false;
      g.SlopUI.dialog({ title: t('speak.model.title'), body, cls: 'sp-dlg', onClose: () => resolve(ok), buttons: [
        { label: t('menu.cancel'), act: () => {} },
        { label: t('speak.model.download', { size: size() }), primary: true, act: () => { ok = true; } },
      ] });
    });
  }
  async function install(signal) {
    set('download'); bar(0);
    await E().install((p) => { bar(p.total ? p.loaded / p.total : 0); line(t('speak.model.loading', { done: L().formatSize(p.loaded), total: L().formatSize(p.total) })); }, signal);
    if (g.SlopFirstRun && g.SlopFirstRun.mark) g.SlopFirstRun.mark('speak');
    model = 'installed';
  }
  /** English or not: how many of its words the dictionaries know. */
  async function english(text) {
    const c = await E().coverage(text.slice(0, 4000), R.settings.get().mvoice);
    if (c.words < 4 || c.known / c.words >= 0.6) return true;
    return g.SlopUI.confirm(t('speak.save.not_english_title'), t('speak.save.not_english'), t('speak.save.anyway'));
  }

  async function make() {
    if (st !== 'idle') return null;
    const text = R.view.text();
    if (!text.trim()) { toast(t('speak.err.no_text')); return null; }
    const why = E().support();
    if (why) { toast(t(why)); return null; }
    ctrl = new AbortController();
    try {
      if (!/^(installed|update)$/.test(await status())) { if (!(await consent())) return null; await install(ctrl.signal); }
      set('making'); bar(0); line(t('speak.save.starting'));
      if (!(await english(text))) return null;
      const s = R.settings.get(), pieces = R.sentences.split(text, { max: 300 });
      began = Date.now();
      const out = await E().synth(pieces, { voice: s.mvoice, speed: s.rate, signal: ctrl.signal, onProgress: (done, total) => progressed(done, total) });
      const file = { samples: out.samples, rate: out.rate, secs: out.samples.length / out.rate, name: baseName(), format: '', blob: null };
      await encode(s.format, file);
      made = file; show();
      return made;
    } catch (e) {
      if (e && e.name === 'AbortError') toast(t('speak.save.cancelled'));
      else toast(t('speak.err.make', { why: (e && e.message) || String(e) }));
      return null;
    } finally { ctrl = null; bar(null); set('idle'); await status(); }
  }
  function progressed(done, total) {
    prog = { done, total };
    bar(total ? done / total : 0);
    const left = done ? Math.round(((Date.now() - began) / done) * (total - done) / 1000) : 0;
    line(done ? t('speak.save.progress_left', { done, total, time: R.view.clock(left) }) : t('speak.save.progress', { done, total }));
    notify();
  }
  /** The file in the chosen format, made again only when the format changed. */
  async function encode(format, into) {
    const f = into || made;
    if (!f || f.format === format) return f;
    const A = await import(new URL('convert/js/core/audio.js', ROOT).href);
    f.blob = format === 'mp3' ? A.encodeMp3(await A.loadLame(), [f.samples], f.rate, 96) : new Blob([A.encodeWav([f.samples], f.rate)], { type: 'audio/wav' });
    f.format = format;
    if (f === made) show();
    return f;
  }
  function baseName() {
    const f = R.app && R.app.fileName && R.app.fileName();
    const words = (f ? f.replace(/\.[^.]+$/, '') : R.view.text().trim().split(/\s+/).slice(0, 6).join(' ')).replace(/[^\p{L}\p{N}_-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    return words || t('speak.save.default_name');
  }
  const fileName = () => made.name + '.' + made.format;
  function show() {
    if (audio) URL.revokeObjectURL(audio);
    const box = $('sp-result');
    box.hidden = !made;
    if (!made) { $('sp-audio').removeAttribute('src'); audio = null; return; }
    audio = URL.createObjectURL(made.blob);
    $('sp-audio').src = audio;
    $('sp-result-meta').textContent = t('speak.save.meta', { name: fileName(), time: R.view.clock(Math.round(made.secs)), size: L() ? L().formatSize(made.blob.size) : '' });
  }
  async function download() { if (!made) return null; await encode(R.settings.get().format); g.SlopUI.download(made.blob, fileName()); return fileName(); }
  async function toDrive() {
    if (!made) return null;
    await encode(R.settings.get().format);
    if (!g.SlopHub) throw new Error(t('speak.err.no_drive'));
    const id = await g.SlopHub.put(made.blob, { name: fileName(), from: 'speak' });
    toast(t('speak.save.saved_drive', { name: fileName() }));
    return { id, name: fileName() };
  }
  function openInItems() {
    const O = g.SlopOuttake;
    if (!O || !made) return [];
    return O.items({ get: () => encode(R.settings.get().format).then((x) => x.blob), name: () => fileName(), type: made.format === 'mp3' ? 'audio/mpeg' : 'audio/wav', from: 'speak' });
  }
  function discard() { made = null; show(); notify(); }
  function cancel() { if (ctrl) ctrl.abort(); }
  async function removeModel() { await E().remove(); await status(); notify(); }
  function init(onChange) { notify = onChange || notify; status(); }
  R.save = { init, make, cancel, state: () => st, progress: () => prog, result: () => made, encode, download, toDrive, openInItems, discard, status, removeModel, model: () => model, line };
})(window);
