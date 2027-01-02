/* Slop Audio for the assistant: SlopCmd commands with argument schemas (the AI panel, Ctrl+K, macros and WebMCP), loaded
 * by SlopCmd.prepare() (commands.js). The work is the page's own (SlopAudio.edit, fx, out), so the assistant and the buttons
 * do the same thing, each change one Undo step. Times are in seconds.
 *   new_audio        open a Slop Drive file as the document (or start with seconds of silence)
 *   add_audio        join a Slop Drive file to the open one (at the end or the playhead, a gap or a crossfade between)
 *   insert_silence   seconds of silence at the playhead
 *   select_range     the part to work on (empty: nothing selected, the whole file); ringtone: a ringtone-long part
 *   edit_selection   cut, copy, paste, delete, trim (keep only it), silence, reverse
 *   fade, change_volume, change_speed, equalise, reduce_noise   the effects, on the selection or the whole file
 *   move_file        a joined file earlier or later
 *   export_audio     MP3, WAV, M4A or M4R, the whole file or the selection, to Slop Drive and/or a download
 *   undo, redo */
(function () {
  'use strict';
  const C = window.SlopCmd, A = window.SlopAudio;
  if (!C || C.get('audio.ai.new-audio')) return;
  const S = A.state, E = A.edit, T = A.time;
  const add = C.aiAdder('audio');   // shared/commands/commands.js
  const need = () => { if (!S.doc || !S.doc.len) throw new Error('No audio is open: use new_audio first'); };
  const secs = (f) => Math.round(S.secs(f) * 1000) / 1000;
  const sel = () => (S.sel ? `${secs(S.sel.a)} s to ${secs(S.sel.b)} s` : 'the whole file');
  const done = (what, r) => `${what} (${r ? secs(r.b - r.a) + ' s' : 'done'}); the file is now ${secs(S.doc.len)} s long.`;
  const driveFile = async (q) => { const r = await window.SlopCmdSources.driveFile(q); return new File([r.blob], r.name, { type: r.type || r.blob.type || '' }); };
  const ok = (s) => { if (!s || (s.skipped && s.skipped.length && !s.added.length)) throw new Error((s && s.skipped[0] && s.skipped[0].reason) || 'The file could not be read'); };
  const WHERE = { name: 'where', type: 'enum', values: ['end', 'cursor'], default: 'end', description: 'where joined files go: the end, or the playhead' };   // i18n-ignore: API text for the assistant
  const BETWEEN = { name: 'between', type: 'enum', values: ['none', 'gap1', 'gap2', 'xfade1', 'xfade3'], default: 'none', description: 'between the files: nothing, 1 or 2 s of silence, a 1 or 3 s crossfade' };   // i18n-ignore: API text for the assistant

  C.register([
    add('new_audio', 'Open audio', [{ name: 'file', type: 'string', maxLength: 300, description: 'Slop Drive name or id of an audio or video file' },   // i18n-ignore: API text for the assistant
      { name: 'seconds', type: 'number', min: 0.1, max: 3600, description: 'without a file: a new document of this much silence' }], async (a) => {   // i18n-ignore: API text for the assistant
      if (A.job.busy()) throw new Error('Wait for ' + A.job.label() + ' to finish');
      if (a.file) { ok(await A.app.open([await driveFile(a.file)], 'new')); }
      else {
        const rate = 44100, n = Math.round((a.seconds || 10) * rate), src = A.doc.source([new Float32Array(n)]);
        S.load(A.doc.whole(src, rate, 'Silence.wav'), 'Silence'); A.wave.fit();
      }
      return `Opened ${S.name}: ${secs(S.doc.len)} s, ${S.doc.ch === 2 ? 'stereo' : 'mono'}, ${S.doc.rate} Hz.`;
    }, { destructive: true, description: 'Open a Slop Drive file as the audio to edit (any audio, or the sound of a video), or start with silence. What was open is closed.' }),   // i18n-ignore: API text for the assistant
    add('add_audio', 'Join a file', [{ name: 'file', type: 'string', required: true, maxLength: 300, description: 'Slop Drive name or id' }, WHERE, BETWEEN], async (a) => {   // i18n-ignore: API text for the assistant
      need();
      A.panel.setSave({ where: a.where, between: a.between });
      ok(await A.app.open([await driveFile(a.file)], 'add'));
      return done('Joined ' + a.file, S.sel);
    }),
    add('insert_silence', 'Insert silence', [{ name: 'seconds', type: 'number', min: 0.01, max: 600, default: 1 }], (a) => { need(); E.insertSilence(a.seconds); return done('Inserted silence at the playhead', S.sel); }),
    add('select_range', 'Select a part', [{ name: 'start', type: 'number', min: 0, max: 36000, description: 'seconds from the start' },   // i18n-ignore: API text for the assistant
      { name: 'end', type: 'number', min: 0, max: 36000, description: 'seconds from the start (empty: to the end)' },   // i18n-ignore: API text for the assistant
      { name: 'ringtone', type: 'number', min: 5, max: 40, description: 'instead of end: a part this many seconds long from start (a ringtone)' },   // i18n-ignore: API text for the assistant
      { name: 'none', type: 'boolean', description: 'true: select nothing (edits then work on the whole file)' }], (a) => {   // i18n-ignore: API text for the assistant
      need();
      if (a.none) { S.setSel(null); return 'Nothing selected: edits work on the whole file.'; }
      const dur = S.duration();
      if (a.ringtone) { S.setCursor(S.frames(a.start || 0)); S.setSel(null); E.ringtone(a.ringtone); }
      else {
        if (a.end != null && a.end <= (a.start || 0)) throw new Error('The end must come after the start');
        const [x, y] = T.range(a.start || 0, a.end == null ? dur : a.end, dur);
        if (y <= x) throw new Error(`The file is ${secs(S.doc.len)} s long: start inside it`);
        S.setSel(S.frames(x), S.frames(y)); S.setCursor(S.frames(x));
      }
      A.wave.zoomTo(S.sel.a, S.sel.b);
      return 'Selected ' + sel() + '.';
    }),
    add('edit_selection', 'Edit the selection', [{ name: 'action', type: 'enum', required: true, values: ['cut', 'copy', 'paste', 'delete', 'trim', 'silence', 'reverse'],
      description: 'trim keeps only the selection; paste puts what was cut or copied at the playhead (or over the selection)' }], async (a) => {   // i18n-ignore: API text for the assistant
      need();
      const map = { cut: E.cut, copy: E.copy, paste: E.paste, delete: E.del, trim: E.trim, silence: E.silence, reverse: E.reverse };
      await map[a.action]();
      return done(a.action[0].toUpperCase() + a.action.slice(1) + ' done', S.sel);
    }, { destructive: true }),
    add('fade', 'Fade in or out', [{ name: 'direction', type: 'enum', values: ['in', 'out'], required: true },
      { name: 'seconds', type: 'number', min: 0.1, max: 600, default: 3, description: 'without a selection: the first or last this many seconds' },   // i18n-ignore: API text for the assistant
      { name: 'curve', type: 'enum', values: ['smooth', 'linear', 'slow'], default: 'smooth' }], async (a) => {
      need();
      return done('Faded ' + a.direction, await E.fade(a.direction, { len: a.seconds, curve: a.curve }));
    }),
    add('change_volume', 'Change the volume', [{ name: 'db', type: 'number', min: -24, max: 24, description: 'louder (+) or softer (-) in dB' },   // i18n-ignore: API text for the assistant
      { name: 'normalise', type: 'boolean', description: 'true: bring the loudest peak to peakDb instead' }, { name: 'peakDb', type: 'number', min: -12, max: 0, default: -1 }], async (a) => {   // i18n-ignore: API text for the assistant
      need();
      if (a.normalise) return done(`Normalised ${sel()} to ${a.peakDb} dB`, await E.normalise(a.peakDb));
      if (!a.db) throw new Error('Give db (not 0) or normalise: true');
      return done(`Changed ${sel()} by ${a.db} dB`, await E.gain(a.db));
    }),
    add('change_speed', 'Change speed or pitch', [{ name: 'speed', type: 'number', min: 0.5, max: 2, default: 1, description: '1.25: a quarter faster' },   // i18n-ignore: API text for the assistant
      { name: 'keepPitch', type: 'boolean', default: true }, { name: 'semitones', type: 'number', min: -12, max: 12, default: 0, description: 'pitch up (+) or down (-)' }], async (a) => {   // i18n-ignore: API text for the assistant
      need();
      return done(`Speed ${a.speed}×, pitch ${a.semitones} semitones on ${sel()}`, await E.speed(a));
    }),
    add('equalise', 'Equalise', [{ name: 'preset', type: 'enum', values: Object.keys(A.eq.PRESETS), description: 'a ready setting; or give the bands' },   // i18n-ignore: API text for the assistant
      { name: 'bass', type: 'number', min: -12, max: 12 }, { name: 'mid', type: 'number', min: -12, max: 12 }, { name: 'treble', type: 'number', min: -12, max: 12 },
      { name: 'lowcut', type: 'boolean', description: 'cut rumble below 80 Hz' }], async (a) => {   // i18n-ignore: API text for the assistant
      need();
      const o = Object.assign({}, A.eq.DEFAULTS, a.preset ? A.eq.PRESETS[a.preset] : {}, ...['bass', 'mid', 'treble', 'lowcut'].filter((k) => a[k] != null).map((k) => ({ [k]: a[k] })));
      A.fx.set('eq', o);
      return done('Equalised ' + sel(), await E.eq(o));
    }),
    add('reduce_noise', 'Reduce noise', [{ name: 'amount', type: 'number', min: 3, max: 36, default: 12, description: 'dB to take the noise down' },   // i18n-ignore: API text for the assistant
      { name: 'sensitivity', type: 'number', min: 1, max: 4, default: 2 },
      { name: 'noiseStart', type: 'number', min: 0, max: 36000, description: 'seconds: a stretch with only the noise, to learn it from (with noiseEnd)' },   // i18n-ignore: API text for the assistant
      { name: 'noiseEnd', type: 'number', min: 0, max: 36000 }], async (a) => {
      need();
      if (a.noiseStart != null && a.noiseEnd > a.noiseStart) {
        const keep = S.sel;
        S.setSel(S.frames(a.noiseStart), S.frames(a.noiseEnd));
        await E.learnNoise();
        S.setSel(keep ? keep.a : null, keep ? keep.b : null);
      }
      return done(`Reduced noise on ${sel()}${S.noise ? ' with the learned noise' : ''}`, await E.denoise(a));
    }),
    add('move_file', 'Move a joined file', [{ name: 'index', type: 'number', min: 0, max: 999, integer: true, required: true, description: 'the file, counted from 0 (app_state lists them)' },   // i18n-ignore: API text for the assistant
      { name: 'direction', type: 'enum', values: ['earlier', 'later'], required: true }], (a) => {
      need();
      E.movePart(a.index, a.direction === 'earlier' ? -1 : 1);
      return 'Moved. The files are now: ' + A.doc.parts(S.doc).map((p) => p.tag).join(', ') + '.';
    }),
    add('export_audio', 'Save the audio', [{ name: 'format', type: 'enum', values: A.out.FORMATS, default: 'mp3' },
      { name: 'kbps', type: 'enum', values: A.mp3.KBPS.map(String), description: 'MP3 quality' }, { name: 'part', type: 'enum', values: ['all', 'sel'], default: 'all' },   // i18n-ignore: API text for the assistant
      { name: 'name', type: 'string', maxLength: 120, description: 'the file name, without the extension' },   // i18n-ignore: API text for the assistant
      { name: 'to', type: 'enum', values: ['drive', 'download', 'both'], default: 'drive' }], async (a) => {
      need();
      const o = A.panel.setSave({ format: a.format, kbps: a.kbps, part: a.part, name: a.name });
      const out = [];
      if (a.to !== 'download') { const r = await A.out.toDrive(o); if (r) out.push(`Saved ${r.name} to Slop Drive (id ${r.id})`); }
      if (a.to !== 'drive') { const r = await A.out.download(o); if (r) out.push(`downloaded ${r.name}`); }
      if (!out.length) throw new Error('Cancelled');
      return out.join(' and ') + '.';
    }, { description: 'The audio (or the selection) as MP3, WAV, M4A or an iPhone ringtone (M4R, at most 40 s), to Slop Drive and/or a download. M4A and M4R use the video engine (a one-time download).' }),   // i18n-ignore: API text for the assistant
    add('undo', 'Undo', [], () => { const l = S.undo(); if (!l) throw new Error('Nothing to undo'); return 'Undid ' + l + '.'; }),
    add('redo', 'Redo', [], () => { const l = S.redo(); if (!l) throw new Error('Nothing to redo'); return 'Redid ' + l + '.'; }),
  ]);
  C.provide({ state: () => ({
    app: 'Slop Audio', open: !!S.doc, name: S.name, seconds: S.doc ? secs(S.doc.len) : 0, rate: S.doc ? S.doc.rate : null, channels: S.doc ? S.doc.ch : null,
    selection: S.sel ? { start: secs(S.sel.a), end: secs(S.sel.b) } : null, playhead: secs(S.cursor), noiseLearned: !!S.noise,
    files: S.doc ? A.doc.parts(S.doc).map((p, i) => ({ index: i, name: p.tag, start: secs(p.a), seconds: secs(p.b - p.a) })) : [],
    undo: S.undoLabel || null, redo: S.redoLabel || null, saveAs: A.panel.saveSettings(),
  }), checkpoint: () => {
    const mark = { doc: S.doc, sel: S.sel, cursor: S.cursor };
    return () => { if (mark.doc && S.doc !== mark.doc) S.commit(mark, 'Undo the assistant\'s changes'); return true; };   // i18n-ignore: API text
  } });
})();
