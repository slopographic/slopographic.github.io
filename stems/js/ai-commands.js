/* Slop Stems for the assistant: SlopCmd commands with argument schemas (the AI panel, Ctrl+K, macros and WebMCP), loaded by
 * SlopCmd.prepare() (commands.js). The work is the page's own (SlopStems.app), so the assistant and the buttons do the same.
 *   new_split          close the song and choose how the next one is split (instant karaoke or AI stems, and the karaoke settings)
 *   add_song           a song from Slop Drive (name or id), or the sample song; its tempo and key are found, the karaoke made
 *   split_song         split the open song: instant karaoke (strength, cut-offs) or the four AI stems (the model must be on
 *                      this device: downloading it needs the person's own press on Get the model)
 *   set_stem           solo, mute or the volume of one stem
 *   get_tempo_and_key  the tempo (BPM), the key and the Camelot code found
 *   export_stems       what you hear, each stem or one stem, as WAV or MP3: downloaded or saved to Slop Drive */
(function () {
  'use strict';
  const C = window.SlopCmd, S = window.SlopStems;
  if (!C || !S || C.get('stems.ai.new-split')) return;
  const add = C.aiAdder('stems');   // shared/commands/commands.js
  const A = S.app, st = () => A.state();
  const KAR = [
    { name: 'strength', type: 'number', min: 0, max: 100, integer: true, description: 'how much of the middle is taken out, %' },   // i18n-ignore: for the assistant (English: API)
    { name: 'keep_bass_below', type: 'number', min: 0, max: 400, integer: true, description: 'Hz; below it nothing is taken (bass and kick drum stay); 0: off' },   // i18n-ignore: for the assistant (English: API)
    { name: 'keep_top_above', type: 'number', min: 4, max: 20, integer: true, description: 'kHz; above it nothing is taken; 20: off' },   // i18n-ignore: for the assistant (English: API)
  ];
  const optsOf = (a) => {
    const o = {};
    if (a.strength != null && a.strength !== '') o.strength = a.strength / 100;
    if (a.keep_bass_below != null && a.keep_bass_below !== '') o.low = a.keep_bass_below;
    if (a.keep_top_above != null && a.keep_top_above !== '') o.high = a.keep_top_above >= 20 ? 20000 : a.keep_top_above * 1000;
    return o;
  };
  const stems = () => (st().split ? st().split.stems.map((s, i) => ({ stem: s.id, solo: !!st().mix[i].solo, mute: !!st().mix[i].mute, volume: Math.round(st().mix[i].gain * 100) })) : []);
  const facts = () => {
    const f = st().facts;
    if (!f) return 'The tempo and key are not found yet.';
    return [f.tempo ? `${f.tempo.bpm} BPM (half ${f.tempo.half}, double ${f.tempo.double})` : 'no clear tempo', f.key ? `${f.key.note} ${f.key.mode} (Camelot ${f.key.camelot}; relative ${f.key.relative.note} ${f.key.relative.mode})` : 'no clear key'].join('; ');   // i18n-ignore: for the assistant (English: API)
  };
  const need = () => { if (!st().song) throw new Error('No song is open: add_song first'); };   // i18n-ignore: for the assistant (English: API)
  /** Waits for the job in hand (the tempo and key, then the instant karaoke) to end. */
  const settle = async () => { for (let i = 0; i < 600 && (S.split.job() || (st().mode === 'instant' && (!st().split || st().split.mode !== 'instant'))); i++) await new Promise((r) => setTimeout(r, 100)); };

  C.register([
    add('new_split', 'Start again with a new song', [{ name: 'mode', type: 'enum', values: ['instant', 'ai'], description: 'instant: karaoke by taking out the middle of the stereo mix; ai: vocals, drums, bass and other with the on-device model' }, ...KAR], (a) => {   // i18n-ignore: for the assistant (English: API)
      S.split.cancel(); S.player.reset();
      if (a.mode) A.setMode(a.mode);
      A.setOpts(optsOf(a));
      return `Ready for a song (${st().mode === 'ai' ? 'AI stems' : 'instant karaoke'}). Use add_song, or ask the person to open one.`;   // i18n-ignore: for the assistant (English: API)
    }, { destructive: true, description: 'Sets how the next song is split. The open song stays until another is added.' }),   // i18n-ignore: for the assistant (English: API)
    add('add_song', 'Open a song', [{ name: 'file', type: 'string', maxLength: 300, description: 'Slop Drive name or id of an audio or video file' },   // i18n-ignore: for the assistant (English: API)
      { name: 'sample', type: 'boolean', description: 'the sample song instead (16 seconds, 120 BPM, A minor)' }], async (a) => {   // i18n-ignore: for the assistant (English: API)
      const file = a.sample || !a.file ? S.audio.sample() : await window.SlopCmdSources.driveAsFile(a.file);
      const r = await window.SlopIntake.take([file], { to: 'stems' });
      if (r && r.skipped && r.skipped.length) throw new Error(r.skipped[0].reason);
      await settle();
      return `Opened ${st().song.name} (${S.mixer.clock(st().song.seconds)}). ${facts()}. Stems: ${stems().map((s) => s.stem).join(', ')}.`;
    }),
    add('split_song', 'Split the song', [{ name: 'mode', type: 'enum', values: ['instant', 'ai'], required: true }, ...KAR], async (a) => {
      need();
      if (a.mode === 'ai' && (await S.model.status()) !== 'installed') throw new Error('The AI stem model is not on this device. Ask the person to press "Get the model…" in the panel (it shows the licence and the 75 MB download), then try again.');   // i18n-ignore: for the assistant (English: API)
      A.setMode(a.mode);
      if (a.mode === 'instant') { A.setOpts(optsOf(a)); await new Promise((r) => setTimeout(r, 260)); await settle(); }
      else if (!st().split || st().split.mode !== 'ai') await A.ai();
      return `Split (${st().split.mode}): ${stems().map((s) => `${s.stem}${s.mute ? ' (muted)' : ''}`).join(', ')}.`;
    }),
    add('set_stem', 'Set a stem', [{ name: 'stem', type: 'enum', values: ['original', 'vocals', 'instrumental', 'drums', 'bass', 'other'], required: true },   // i18n-ignore: for the assistant (English: API)
      { name: 'solo', type: 'boolean' }, { name: 'mute', type: 'boolean' }, { name: 'volume', type: 'number', min: 0, max: 150, integer: true, description: '%' }], (a) => {
      need();
      const i = st().split.stems.findIndex((s) => s.id === a.stem);
      if (i < 0) throw new Error(`There is no ${a.stem} stem now: the stems are ${stems().map((s) => s.stem).join(', ')}`);   // i18n-ignore: for the assistant (English: API)
      const patch = {};
      if (a.solo != null) patch.solo = !!a.solo;
      if (a.mute != null) patch.mute = !!a.mute;
      if (a.volume != null && a.volume !== '') patch.gain = a.volume / 100;
      A.change(i, patch, null);
      return 'Mixer: ' + stems().map((s) => `${s.stem} ${s.mute ? 'muted' : s.volume + '%'}${s.solo ? ' solo' : ''}`).join(', ') + '.';   // i18n-ignore: for the assistant (English: API)
    }),
    add('get_tempo_and_key', 'The tempo and key', [], async () => { need(); await settle(); return facts() + '.'; }, { readOnly: true }),
    add('export_stems', 'Export', [{ name: 'what', type: 'enum', values: ['mix', 'each', 'vocals', 'instrumental', 'drums', 'bass', 'other'], default: 'mix', description: 'mix: what the mixer plays; each: every stem as its own file; or one stem' },   // i18n-ignore: for the assistant (English: API)
      { name: 'format', type: 'enum', values: ['wav', 'mp3'], default: 'wav' }, { name: 'kbps', type: 'enum', values: ['128', '192', '320'], default: '192' },
      { name: 'to', type: 'enum', values: ['download', 'drive'], default: 'download' }], async (a) => {
      need();
      const o = { what: a.what === 'each' ? 'each' : 'mix', format: a.format || 'wav', kbps: Number(a.kbps) || 192 };
      if (!['mix', 'each'].includes(a.what || 'mix')) {
        o.only = st().split.stems.findIndex((s) => s.id === a.what);
        if (o.only < 0) throw new Error(`There is no ${a.what} stem now: the stems are ${stems().map((s) => s.stem).join(', ')}`);   // i18n-ignore: for the assistant (English: API)
      }
      if (a.to === 'drive') { const r = await A.toDrive(o); return `Saved to Slop Drive: ${r.names.join(', ')}.`; }
      return `Downloaded ${await A.download(o)}.`;
    }),
  ]);
  C.provide({ state: () => ({
    app: 'Slop Stems', song: st().song ? { name: st().song.name, seconds: Math.round(st().song.seconds) } : null,
    tempo: st().facts && st().facts.tempo ? { bpm: st().facts.tempo.bpm, half: st().facts.tempo.half, double: st().facts.tempo.double } : null,
    key: st().facts && st().facts.key ? { key: `${st().facts.key.note} ${st().facts.key.mode}`, camelot: st().facts.key.camelot } : null,
    mode: st().mode, split: st().split ? st().split.mode : null, stems: stems(), export: Object.assign({}, st().out), job: S.split.job() ? S.split.job().kind : null,
  }), checkpoint: () => () => true });
})();
