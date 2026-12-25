/* Slop Text for the assistant (the AI panel, Ctrl+K forms, macros and WebMCP): SlopCmd commands with argument schemas,
 * loaded on demand by SlopCmd.prepare() (commands.js). Each one is the page's own work (TX.editor, TX.tools, TX.find…), so
 * the person sees every change and each is one step of the page's Undo; "Undo all AI changes" is commands.js checkpoint.
 *   new_text       text, name?              the whole text replaced
 *   add_text       text, at end | start | cursor
 *   change_case    case                     on the selection, else the whole text (core/case.js)
 *   edit_lines     tool                     sort, sort_desc, reverse, shuffle, dedupe, number, trim, empty, join, spaces
 *   find_replace   find, replace, regex?, match_case?, whole_word?   every match in the whole text; the number replaced
 *   compare_with   text                     the other text of Compare: the lines changed, added and removed
 *   get_counts     read-only: words, characters, sentences, paragraphs, lines, reading and speaking time
 *   get_keywords   read-only: words (1, 2 or 3), common?, top?   the keyword density list
 *   export_text    to drive | download | both, name? */
(function (g) {
  'use strict';
  const C = g.SlopCmd, TX = g.TX, X = g.SlopText;
  if (!C || !TX || C.get('text.ai.new-text')) return;
  const add = C.aiAdder('text');   // shared/commands/commands.js
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const TOOLS = X.lines.TOOLS.map((id) => TX.tools.key(id));   // sort_desc, the way the tools' keys write it
  const TEXT = { name: 'text', type: 'string', required: true, maxLength: 2000000 };
  const said = () => { const s = TX.stats.last().stats; return `${s.words} words, ${s.chars} characters, ${s.lines} lines.`; }; // i18n-ignore: the assistant's commands, their docs and replies are API
  const counts = () => { const s = TX.stats.last().stats; return Object.assign({}, s, { readTime: TX.stats.time(s.readSec), speakTime: TX.stats.time(s.speakSec) }); };
  C.register([
    add('new_text', 'New text', [Object.assign({}, TEXT, { description: 'the whole text; it replaces what is in the box' }), // i18n-ignore: the assistant's commands, their docs and replies are API
      { name: 'name', type: 'string', maxLength: 200, description: 'a file name for Download and Slop Drive' }], (a) => { // i18n-ignore: the assistant's commands, their docs and replies are API
      TX.editor.set(a.text, t('text.app.ai_step'));
      if (a.name != null) TX.state.setName(a.name);
      TX.stats.paint();
      return 'The text is in the box: ' + said(); // i18n-ignore: the assistant's commands, their docs and replies are API
    }, { description: 'Put a new text in the box, replacing the one there (one undo step).' }), // i18n-ignore: the assistant's commands, their docs and replies are API
    add('add_text', 'Add text', [Object.assign({}, TEXT, { description: 'the text to put in' }), // i18n-ignore: the assistant's commands, their docs and replies are API
      { name: 'at', type: 'enum', values: ['end', 'start', 'cursor'], default: 'end' }], (a) => {
      const E = TX.editor, v = E.get(), at = a.at === 'start' ? 0 : a.at === 'cursor' ? E.selection().end : v.length;
      const str = a.at === 'end' && v && !/\n$/.test(v) ? '\n' + a.text : a.text;
      E.write(at, at, str, t('text.app.ai_step'), { select: true });
      TX.stats.paint();
      return 'Added. ' + said(); // i18n-ignore: the assistant's commands, their docs and replies are API
    }, { description: 'Put text in at the end (on a new line), at the start, or at the cursor.' }), // i18n-ignore: the assistant's commands, their docs and replies are API
    add('change_case', 'Change case', [{ name: 'case', type: 'enum', values: X.cases.CASES, required: true, // i18n-ignore: the assistant's commands, their docs and replies are API
      description: 'upper, lower, title (Each Word), sentence, camel (fooBar), pascal (FooBar), snake (foo_bar), kebab (foo-bar), constant (FOO_BAR)' }], (a) => { // i18n-ignore: the assistant's commands, their docs and replies are API
      const r = TX.tools.caseTo(a.case, { quiet: true });
      return r.message + '.';
    }, { description: 'Change the case of the selected text, or of all of it when nothing is selected.' }), // i18n-ignore: the assistant's commands, their docs and replies are API
    add('edit_lines', 'Edit the lines', [{ name: 'tool', type: 'enum', values: TOOLS, required: true, // i18n-ignore: the assistant's commands, their docs and replies are API
      description: 'sort (A to Z), sort_desc, reverse, shuffle, dedupe (remove duplicate lines), number, trim, empty (remove empty lines), join (remove line breaks inside paragraphs), spaces (remove extra spaces)' }], (a) => { // i18n-ignore: the assistant's commands, their docs and replies are API
      const id = X.lines.TOOLS[TOOLS.indexOf(a.tool)];
      const r = TX.tools.line(id, { quiet: true });
      return r.message + '.';
    }, { description: 'One line tool on the selected lines, or on every line when nothing is selected.' }), // i18n-ignore: the assistant's commands, their docs and replies are API
    add('find_replace', 'Find and replace', [{ name: 'find', type: 'string', required: true, maxLength: 2000 }, { name: 'replace', type: 'string', maxLength: 20000, default: '' }, // i18n-ignore: the assistant's commands, their docs and replies are API
      { name: 'regex', type: 'boolean', default: false, description: 'find is a JavaScript regular expression; replace may use $1 and \\n' }, // i18n-ignore: the assistant's commands, their docs and replies are API
      { name: 'match_case', type: 'boolean', default: false }, { name: 'whole_word', type: 'boolean', default: false }], async (a) => {
      const opts = { regex: !!a.regex, matchCase: !!a.match_case, wholeWord: !!a.whole_word };
      const r = await TX.findRun.ask({ op: 'replace', text: TX.editor.get(), query: a.find, opts, by: a.replace || '' });
      if (r.error) throw new Error(r.error === 'slow' ? 'The pattern took too long on this text: make it simpler' : `The pattern is not valid (${r.detail || r.error})`); // i18n-ignore: the assistant's commands, their docs and replies are API
      if (!r.n) return 'No matches: nothing was replaced.'; // i18n-ignore: the assistant's commands, their docs and replies are API
      TX.editor.set(r.text, t('text.find.replaced', { n: r.n, count: String(r.n) }));
      return `Replaced ${r.n} match${r.n === 1 ? '' : 'es'}. ` + said(); // i18n-ignore: the assistant's commands, their docs and replies are API
    }, { description: 'Replace every match in the whole text, as one undo step.' }), // i18n-ignore: the assistant's commands, their docs and replies are API
    add('compare_with', 'Compare with another text', [Object.assign({}, TEXT, { description: 'the other version; the text in the box is the original' })], async (a) => { // i18n-ignore: the assistant's commands, their docs and replies are API
      const r = await TX.compare.setOther(a.text);
      if (!r) throw new Error('Could not compare the texts'); // i18n-ignore: the assistant's commands, their docs and replies are API
      return r.summary;
    }, { description: 'Show the differences between the text in the box and another text, line by line.' }), // i18n-ignore: the assistant's commands, their docs and replies are API
    add('get_counts', 'Counts', [], () => counts(), { readOnly: true, description: 'Words, characters (with and without spaces), sentences, paragraphs, lines, reading and speaking time.' }), // i18n-ignore: the assistant's commands, their docs and replies are API
    add('get_keywords', 'Keyword density', [{ name: 'words', type: 'enum', values: ['1', '2', '3'], default: '1', description: 'single words, or phrases of 2 or 3 words' }, // i18n-ignore: the assistant's commands, their docs and replies are API
      { name: 'common', type: 'boolean', default: true, description: 'leave out common words (the, and…)' }, { name: 'top', type: 'number', min: 1, max: 100, default: 20, integer: true }], (a) => { // i18n-ignore: the assistant's commands, their docs and replies are API
      const an = TX.stats.last();
      const r = X.keywords.density(an.list, an.text, { n: Number(a.words) || 1, common: a.common !== false, locale: TX.state.locale(), top: a.top || 20 });
      return { total: r.total, unique: r.unique, language: r.lang, rows: r.rows.map((x) => ({ term: x.term, count: x.count, pct: Math.round(x.pct * 100) / 100 })) };
    }, { readOnly: true, description: 'The words or phrases used most, with how often and their share of all the words.' }), // i18n-ignore: the assistant's commands, their docs and replies are API
    add('export_text', 'Save the text', [{ name: 'to', type: 'enum', values: ['drive', 'download', 'both'], default: 'drive' }, // i18n-ignore: the assistant's commands, their docs and replies are API
      { name: 'name', type: 'string', maxLength: 200, description: 'the file name (default: the open file\'s, or Text.txt)' }], async (a) => { // i18n-ignore: the assistant's commands, their docs and replies are API
      if (!TX.editor.get()) throw new Error('There is no text to save'); // i18n-ignore: the assistant's commands, their docs and replies are API
      if (a.name) TX.state.setName(a.name);
      const out = [];
      if (a.to !== 'download') { const r = await TX.io.saveToDrive(); if (!r) throw new Error('Could not save to Slop Drive'); out.push(`saved ${r.name} to Slop Drive (id ${r.id})`); } // i18n-ignore: the assistant's commands, their docs and replies are API
      if (a.to !== 'drive') out.push(`downloaded ${TX.io.download()}`); // i18n-ignore: the assistant's commands, their docs and replies are API
      return out.join(' and ') + '.';
    }),
  ]);
})(window);
