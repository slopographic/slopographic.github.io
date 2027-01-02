/* Slop Translate for the assistant: SlopCmd commands with arguments (shared/commands/args.js), loaded on demand by
 * SlopCmd.prepare() (js/commands.js). They work through the page's own parts: the boxes and the state (state.js), the
 * files (files.js: open, the downloads, the file name), the run (translate.js), Line by line (lines.js) and the panel.
 * Tool names and descriptions are API, written for agents (not translated). The checkpoint is the state's snapshot. */
(function (g) {
  'use strict';
  const C = g.SlopCmd, T = g.SlopTranslate;
  if (!C || !T || T.ai) return;
  const S = T.state, $ = T.util.$;
  const list = [], add = C.aiAdder('translate', list);
  const LANG = (what) => ({ type: 'string', maxLength: 12, description: what + ': a language code such as en, sv, de, zh, zh-Hant' });
  function lang(code, name, auto) {
    if (code == null || code === '') return null;
    if (auto && code === 'auto') return 'auto';
    const c = T.langs.norm(code);
    if (!T.langs.known(c)) throw new Error(`${name} "${code}" is not one of the languages: ${T.langs.LIST.join(', ')}`);
    return c;
  }
  function setLangs(a) {
    const from = lang(a.from, 'from', true), to = lang(a.to, 'to');
    if (from) { S.from = from; if (from !== 'auto') S.detected = null; }
    if (to) S.to = to;
    S.save(); T.view.paint(); T.panel.paint(); T.engineUi.refresh();
  }
  /** What a finished run left: the languages, how many lines, the first of them, and what went wrong if anything did. */
  function summary() {
    const err = $('tl-err').hidden ? '' : $('tl-err').textContent;
    if (err) throw new Error(err);
    const rows = S.model ? T.units.pairs(S.model, S.outs) : [];
    return { from: S.from === 'auto' ? (S.detected ? S.detected.lang : null) : S.from, to: S.to, kind: S.kind, lines: rows.length,
      translated: rows.filter((r) => r.out != null).length, check: Object.keys(S.flags).map((i) => +i + 1), status: $('tl-state').textContent,
      first: rows.slice(0, 8).map((r) => ({ src: r.src, out: r.out })) };
  }
  async function run() { await T.go.translate(); await T.go.idle(); return summary(); }

  add('new_translation', 'Translate a new text', [   // i18n-ignore: API for agents
    { name: 'text', type: 'string', required: true, maxLength: 2000000, description: 'the text, Markdown or the whole .srt / .vtt file' },   // i18n-ignore: API for agents
    { name: 'name', type: 'string', maxLength: 200, description: 'a file name such as film.srt or notes.md: sets the kind and the download name' },   // i18n-ignore: API for agents
    Object.assign({ name: 'from' }, LANG('the language of the text, or auto to detect it')), Object.assign({ name: 'to' }, LANG('the language to translate into')),   // i18n-ignore: API for agents
  ], async (a) => {
    setLangs(a);
    await T.files.open(a.text, { name: a.name || '', live: false });
    await T.go.idle();
    return summary();
  }, { destructive: true, description: 'Replace the Original box with a text (or a subtitle file\'s text) and translate it. Subtitles keep every number and time.' });   // i18n-ignore: API for agents

  add('add_glossary_terms', 'Add glossary terms', [{ name: 'terms', type: 'array', maxItems: 200, items: { type: 'string' }, required: true,   // i18n-ignore: API for agents
    description: 'one per item: "Name" keeps the word as it is; "term = translation" always translates it that way' }],
  (a) => {
    const have = T.glossary.parse(S.gloss), more = T.glossary.parse((a.terms || []).join('\n'));
    const merged = T.glossary.parse(T.glossary.format(have.concat(more)));
    S.gloss = T.glossary.format(merged); $('tl-gloss').value = S.gloss; S.save();
    if (S.model && $('tl-out').value) S.stale = true;
    T.panel.paint(); T.view.paint();
    return `The glossary has ${merged.length} terms. Run translate_text to use them.`;   // i18n-ignore: API for agents
  }, { description: 'Add names to keep and terms with a fixed translation to the glossary.' });   // i18n-ignore: API for agents

  add('set_languages', 'Set the languages', [Object.assign({ name: 'from' }, LANG('the source language, or auto')), Object.assign({ name: 'to' }, LANG('the target language'))],   // i18n-ignore: API for agents
    (a) => { setLangs(a); return `From ${S.from}, to ${S.to}.`; });   // i18n-ignore: API for agents
  add('translate_text', 'Translate the text', [], () => { if (!$('tl-src').value.trim()) throw new Error('The Original box is empty: use new_translation'); return run(); },   // i18n-ignore: API for agents
    { description: 'Translate what is in the Original box with the chosen languages and the glossary.' });   // i18n-ignore: API for agents
  add('swap_languages', 'Swap the languages', [], () => { T.app.swap(); const e = $('tl-err').hidden ? '' : $('tl-err').textContent; if (e) throw new Error(e); return `The translation is now the text: from ${S.from} to ${S.to}.`; });   // i18n-ignore: API for agents
  add('set_line', 'Change one line of the translation', [{ name: 'line', type: 'number', min: 1, max: 1000000, integer: true, required: true, description: '1 is the first line (or subtitle cue) with words, as list_lines numbers them' },   // i18n-ignore: API for agents
    { name: 'text', type: 'string', required: true, maxLength: 5000 }],
  (a) => {
    if (!S.model || S.edited) throw new Error('Translate first (the translation was changed by hand, or there is none)');
    const rows = T.units.pairs(S.model, S.outs), r = rows[a.line - 1];
    if (!r) throw new Error(`There are ${rows.length} lines`);
    T.lines.edit(r.i, a.text);
    return `Line ${a.line} now reads: ${a.text}`;   // i18n-ignore: API for agents
  });
  add('set_options', 'Change the settings', [{ name: 'view', type: 'enum', values: ['boxes', 'lines'] }, { name: 'live', type: 'boolean', description: 'translate as the text is typed' },   // i18n-ignore: API for agents
    { name: 'engine', type: 'enum', values: T.engines.PREFS, description: 'auto: the best on this device; builtin: the browser\'s translator; model: an AI model on this device' }],
  (a) => {
    if (a.view) S.view = a.view;
    if (a.live != null) { S.live = !!a.live; $('tl-live').checked = S.live; }
    if (a.engine) { S.pref = a.engine; $('tl-pref').value = a.engine; }
    S.save(); if (T.lines) T.lines.reset(); T.view.paint(); T.panel.paint(); T.engineUi.refresh();
    return `View ${S.view}, translate as you type ${S.live ? 'on' : 'off'}, engine ${S.pref}.`;   // i18n-ignore: API for agents
  });
  add('list_lines', 'List the lines', [{ name: 'from', type: 'number', min: 1, max: 1000000, integer: true, default: 1 }, { name: 'limit', type: 'number', min: 1, max: 200, integer: true, default: 40 }],   // i18n-ignore: API for agents
    (a) => { if (!S.model) throw new Error('Nothing is translated yet'); const rows = T.units.pairs(S.model, S.outs); return { total: rows.length, lines: rows.slice(a.from - 1, a.from - 1 + a.limit).map((r, k) => ({ line: a.from + k, at: r.label, src: r.src, out: r.out, check: !!S.flags[r.i] })) }; },
    { readOnly: true });
  add('export_translation', 'Save or download the translation', [{ name: 'with_original', type: 'boolean', default: false, description: 'both languages in one file' },   // i18n-ignore: API for agents
    { name: 'to', type: 'enum', values: ['drive', 'download', 'both'], default: 'drive' }],
  async (a) => {
    const text = a.with_original ? T.files.bothText() : $('tl-out').value;
    if (!text) throw new Error(a.with_original ? 'Translate again first: the lines no longer match the original' : 'There is no translation yet');   // i18n-ignore: API for agents
    const kind = S.model ? S.model.kind : S.kind, from = S.from === 'auto' ? (S.detected ? S.detected.lang : '') : S.from;
    const name = T.files.outName(a.with_original ? from + '+' + S.to : S.to);
    const blob = new Blob([text], { type: (kind === 'srt' ? 'application/x-subrip' : kind === 'vtt' ? 'text/vtt' : kind === 'md' ? 'text/markdown' : 'text/plain') + ';charset=utf-8' });
    const out = [];
    if (a.to !== 'download') { await C.sources(); out.push(`saved ${name} to Slop Drive (id ${await g.SlopCmdSources.put(blob, name, 'translate')})`); }   // i18n-ignore: API for agents
    if (a.to !== 'drive') { g.SlopUI.download(blob, name); out.push(`downloaded ${name}`); }
    return out.join(' and ') + '.';
  }, { description: 'Save the translation (the same kind of file as the original) to Slop Drive or download it; with_original puts both languages in one file.' });   // i18n-ignore: API for agents

  C.register(list);
  C.provide({
    state: () => ({ app: 'Slop Translate', from: S.from, detected: S.detected, to: S.to, kind: S.kind, file: S.file ? S.file.name : null, engine: S.pref,   // i18n-ignore: API for agents
      plan: T.engineUi.plan, glossary: T.glossary.parse(S.gloss), busy: S.busy, stale: S.stale, edited: S.edited,
      original: $('tl-src').value.slice(0, 4000), translation: $('tl-out').value.slice(0, 4000), languages: T.langs.LIST }),
    checkpoint: () => { const snap = S.snapshot(); return () => { S.restore(snap); T.view.paint(); T.panel.paint(); return true; }; },
  });
  T.ai = { list };
})(window);
