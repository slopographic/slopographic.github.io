/* Slop Speak for the assistant: SlopCmd commands with argument schemas (the AI panel, Ctrl+K, macros and WebMCP), loaded
 * by SlopCmd.prepare() (commands.js). The work is the page's own (SlopSpeak.app, settings, view, save), so the assistant
 * and the buttons do the same thing.
 *   new_text        replaces the text to read (and its name)          add_text     puts text at the end
 *   add_file        a text, Markdown, subtitle, Word or PDF file from Slop Drive, in place of the text or after it
 *   list_voices     the browser's voices (on this device or online) and the voice model's
 *   set_voice       the language, the voice, the speed and the pitch   read_aloud   reads from a sentence
 *   pause_reading, stop_reading
 *   set_audio       the model's voice and WAV or MP3                  export_audio the audio file to Slop Drive or a download */
(function () {
  'use strict';
  const C = window.SlopCmd, S = window.SlopSpeak;
  if (!C || C.get('speak.ai.new-text')) return;
  const A = S.app, M = window.SlopSpeakModels;
  const add = C.aiAdder('speak');   // shared/commands/commands.js
  const TEXT = { name: 'text', type: 'string', required: true, maxLength: 200000, description: 'the words to read aloud, plain text (an empty line between paragraphs)' };   // i18n-ignore: written for the assistant (API)
  const summary = () => { const n = S.voices.words(S.view.text()); return `${n} words, ${A.pieces().length} sentences`; };
  const voiceName = () => { const v = S.settings.voice(); return v ? `${v.name} (${v.lang}${v.localService ? '' : ', online'})` : 'no voice'; };

  C.register([
    add('new_text', 'Replace the text to read', [TEXT, { name: 'name', type: 'string', maxLength: 120, description: 'a name for it (shown above the text and used for the audio file)' }], (a) => {   // i18n-ignore: written for the assistant (API)
      A.setText(String(a.text), { name: a.name || '' });
      return `The text is in: ${summary()}.`;
    }, { destructive: true, description: 'Put new text in Slop Speak in place of the text there now (the person can undo it with Ctrl+Z).' }),   // i18n-ignore: written for the assistant (API)
    add('add_text', 'Add text at the end', [TEXT], (a) => {
      const before = S.view.text().trim();
      A.setText(before ? before + '\n\n' + a.text : String(a.text), { name: A.fileName(), keep: true });
      return `Added: ${summary()} now.`;
    }),
    add('add_file', 'Open a file from Slop Drive', [{ name: 'file', type: 'string', required: true, maxLength: 300, description: 'Slop Drive name or id of a .txt, .md, .srt, .vtt, .html, .docx or .pdf file' },   // i18n-ignore: written for the assistant (API)
      { name: 'mode', type: 'enum', values: ['replace', 'append'], default: 'replace' }], async (a) => {
      const r = await window.SlopCmdSources.driveFile(a.file);
      const name = await A.openFile(new File([r.blob], r.name, { type: r.type || r.blob.type || '' }), { mode: a.mode === 'append' ? 'add' : 'new' });
      return `Opened ${name}: ${summary()}.`;
    }),
    add('list_voices', 'List the voices', [], () => ({
      browser: S.settings.items().map((v) => ({ id: v.id, name: v.name, lang: v.lang, onDevice: v.local })),
      model: M.VOICES.map((v) => ({ id: v.id, name: v.name, accent: v.accent === 'gb' ? 'British English' : 'American English', gender: v.gender === 'f' ? 'female' : 'male' })),
    }), { readOnly: true, description: 'The browser\'s voices for reading aloud (onDevice false: an online voice, the text goes to its maker) and the voice model\'s English voices for audio files.' }),   // i18n-ignore: written for the assistant (API)
    add('set_voice', 'Choose the voice and speed', [
      { name: 'language', type: 'string', maxLength: 12, description: 'a language code such as en, sv or fr: its voice on this device is chosen' },   // i18n-ignore: written for the assistant (API)
      { name: 'voice', type: 'string', maxLength: 200, description: 'a voice id from list_voices, or part of its name' },   // i18n-ignore: written for the assistant (API)
      { name: 'rate', type: 'number', min: 0.5, max: 3, step: 0.1, description: 'speed, 1 is normal' },   // i18n-ignore: written for the assistant (API)
      { name: 'pitch', type: 'number', min: 0, max: 2, step: 0.1, description: 'pitch, 1 is normal' }], (a) => {   // i18n-ignore: written for the assistant (API)
      if (a.language) S.settings.set({ lang: String(a.language).toLowerCase().split('-')[0] });
      if (a.voice) {
        const q = String(a.voice).toLowerCase(), hit = S.settings.items().find((v) => v.id === a.voice) || S.settings.items().find((v) => v.name.toLowerCase().includes(q));
        if (!hit) throw new Error(`No voice like "${a.voice}": list_voices shows them`);
        S.settings.set({ voiceId: hit.id });
      }
      S.settings.set({ rate: a.rate, pitch: a.pitch });
      A.apply(); A.refresh();
      const s = S.settings.get();
      return `Voice ${voiceName()}, speed ${s.rate}, pitch ${s.pitch}.`;
    }),
    add('read_aloud', 'Read the text aloud', [{ name: 'from', type: 'number', min: 1, max: 100000, integer: true, description: 'the sentence to start at, 1 is the first (empty: where the cursor is)' }], (a) => {   // i18n-ignore: written for the assistant (API)
      if (!A.play(a.from ? a.from - 1 : null)) throw new Error(S.view.text().trim() ? 'This browser has no voices for reading aloud; export_audio can still make a file' : 'There is no text: new_text first');
      return `Reading ${summary()} with ${voiceName()}.`;
    }),
    add('pause_reading', 'Pause or resume', [], () => { if (A.state() === 'idle') throw new Error('Nothing is being read'); A.reader().toggle(); return A.state() === 'paused' ? 'Paused.' : 'Reading again.'; }),
    add('stop_reading', 'Stop reading', [], () => { A.stop(); return 'Stopped.'; }),
    add('set_audio', 'Choose the audio file\'s voice and format', [{ name: 'voice', type: 'enum', values: M.VOICES.map((v) => v.id) }, { name: 'format', type: 'enum', values: ['wav', 'mp3'] }], (a) => {
      S.settings.set({ mvoice: a.voice, format: a.format });
      A.refresh();
      const s = S.settings.get();
      return `Audio files: ${M.voice(s.mvoice).name}, ${s.format.toUpperCase()}.`;
    }),
    add('export_audio', 'Save the reading as an audio file', [{ name: 'to', type: 'enum', values: ['drive', 'download', 'both'], default: 'drive' }], async (a) => {
      if (!S.view.text().trim()) throw new Error('There is no text: new_text first');
      if (!/^(installed|update)$/.test(await S.save.status())) throw new Error(`The voice model is not on this device yet: ask the person to press "Save as audio" once to download it (${window.SlopAIModels.formatSize(window.SlopAIModels.downloadBytes(M.MODEL))}, Apache-2.0)`);
      const r = await S.save.make();
      if (!r) throw new Error('The audio file was not made (cancelled or refused)');
      const out = [];
      if (a.to !== 'download') { const d = await S.save.toDrive(); out.push(`Saved ${d.name} to Slop Drive (id ${d.id})`); }
      if (a.to !== 'drive') out.push(`downloaded ${await S.save.download()}`);
      return out.join(' and ') + ` (${Math.round(r.secs)} s).`;
    }, { description: 'Makes the text into speech with the English voice model on this device (English text only) and saves it.' }),   // i18n-ignore: written for the assistant (API)
  ]);
  C.provide({ state: () => {
    const s = S.settings.get(), made = S.save.result();
    return { app: 'Slop Speak', state: A.state(), name: A.fileName(), words: S.voices.words(S.view.text()), sentences: A.pieces().length,
      sentence: A.state() === 'idle' ? null : A.reader().index + 1, voice: voiceName(), rate: s.rate, pitch: s.pitch,
      audio: { voice: s.mvoice, format: s.format, model: S.save.model(), making: S.save.state() !== 'idle', file: made ? { name: made.name, seconds: Math.round(made.secs) } : null },
      start: S.view.text().slice(0, 300) };
  }, checkpoint: () => () => true });
})();
