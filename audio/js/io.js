/* Slop Audio: files in, through the shared intake (shared/intake, spec 'audio': Open…, a drop anywhere, a paste, Slop
 * Drive, ?drive= from another app's Open in…, the samples). Classic script, after edit.js: SlopAudio.io.
 * Any file the browser plays can come in, the sound of a video too (render.decode). With nothing open the first file
 * becomes the document (at its own sample rate) and the others are joined after it; with a file open the intake asks
 * whether to add them (joined where the panel's Files section says: at the end or the playhead, with a gap or a
 * crossfade between) or to open them instead. Each file joined is one Undo step.
 *   register()            the spec; launch() takes what another app sent
 *   open(files, mode)     → the intake's summary (mode 'new' or 'add'; tests and the assistant)
 *   sample(kind)          'tune' (a short piece made on the page) or 'voice' (24 s of the Moon landing, public domain) */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {}), S = A.state, D = A.doc, T = A.time;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const TYPES = ['audio/*', 'video/*'];
  const EXTS = ['.mp3', '.wav', '.m4a', '.m4r', '.aac', '.ogg', '.oga', '.opus', '.flac', '.aif', '.aiff', '.caf', '.weba', '.webm', '.mp4', '.mov', '.mkv', '.3gp', '.amr', '.wma'];
  const started = new WeakMap();   // batch → a new document was started by one of its files

  /** A name for a joined file that no other part has, so each file is its own part ("Song (2).mp3"). */
  function tagFor(name) {
    const used = new Set(S.doc ? D.parts(S.doc).map((p) => p.tag) : []);
    if (!used.has(name)) return name;
    const base = T.baseName(name), ext = name.slice(base.length);
    for (let i = 2; ; i++) if (!used.has(`${base} (${i})${ext}`)) return `${base} (${i})${ext}`;
  }
  async function take(file, ctx) {
    if (A.job.busy()) throw new Error(t('audio.err.busy'));
    const fresh = ctx.mode !== 'add' && !started.get(ctx.batch);
    A.job.note(t('audio.io.reading', { name: file.name }), 0);
    ctx.progress(0.1);
    try {
      const rate = fresh ? (ctx.source === 'sample' ? 44100 : 0) : S.doc.rate;
      const r = await A.render.decode(file, rate);
      ctx.progress(0.9);
      const src = D.source(r.chans);
      A.render.adopt(src, r.buffer);
      if (fresh) {
        if (A.player.playing()) A.player.stop();
        started.set(ctx.batch, true);
        S.load(D.whole(src, r.rate, file.name), T.baseName(file.name));
        A.wave.fit();
      } else {
        A.edit.join(D.whole(src, r.rate, tagFor(file.name)), A.panel ? A.panel.joinSettings() : {}, t('audio.op.add_name', { name: file.name }));
      }
      A.job.note(t('audio.io.opened', { name: file.name, len: T.span(r.chans[0].length / r.rate) }));
      return file.name;
    } catch (e) { A.job.note(''); throw e; }
  }
  function register() {
    g.SlopIntake.register({
      id: 'audio', concurrency: 1,
      accept: { types: TYPES, exts: EXTS, noun: 'audio.io.noun' },
      driveAccept: ['audio/*', 'video/*'],
      hasOpen: () => !!(S.doc && S.doc.len), openName: () => S.name || t('audio.app.untitled'),
      labels: { get title() { return t('audio.io.ask_title'); }, get add() { return t('audio.io.ask_add'); }, get new() { return t('audio.io.ask_new'); } },
      process: take,
    });
  }
  const open = (files, mode) => g.SlopIntake.take(files, { to: 'audio', mode, source: 'api' });
  async function sampleFile(kind) {
    const M = g.SlopSamples;
    if (kind === 'voice') return M.asset('moon-landing.ogg', 'Moon landing, Apollo 11.ogg', 'audio/ogg');
    return M.media.melody(20, { tune: 'night drive' });
  }
  function sample(kind) {
    return g.SlopIntake.sample(() => sampleFile(kind).then((f) => [f]), { to: 'audio', mode: 'new' });
  }
  const launch = () => g.SlopIntake.launch({ to: 'audio' });
  A.io = { register, open, sample, launch, TYPES, EXTS };
})(typeof window !== 'undefined' ? window : globalThis);
