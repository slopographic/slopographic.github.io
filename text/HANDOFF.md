# Slop Text (text/)

A word counter and text tools in one page: live counts (words, characters with and without spaces, sentences, paragraphs,
lines, reading and speaking time), keyword density, a case converter, line tools, a space clean-up, find and replace with
regular expressions, and a comparison with a second text. Everything runs in the browser; nothing is uploaded.

## Files

| File | What |
|---|---|
| `js/core/count.js` | the counts. Intl.Segmenter where the browser has it (graphemes, words from the browser's dictionaries for Chinese, Japanese and Thai, sentences in every script), else regular expressions (each Chinese or Japanese character a word, as word processors count them). Hyphenated words are one word; Mr. and e.g. end no sentence |
| `js/core/stopwords.js`, `keywords.js` | the common words of English, Swedish, German, French and Spanish, which one a text is in, and the keyword density of words and 2- or 3-word phrases (never across a full stop or a line break) |
| `js/core/case.js` | UPPER, lower, Title (English small words stay small), Sentence (English "i" made "I"), camel, Pascal, snake, kebab and CONSTANT case; the locale's own rules (Turkish İ, German SS) |
| `js/core/lines.js` | sort (Intl.Collator, numbers in order), reverse, shuffle, dedupe, number, trim, empty lines, join broken lines, extra spaces; the text's own line breaks kept |
| `js/core/find.js` | find and replace: plain, whole words in any script, JavaScript regular expressions (m and u flags), the kinds of mistake a pattern can have |
| `js/find-run.js` | runs core/find.js in a worker made from its own source (a Blob: nothing more to download, works offline), stopped after 2.5 s, so a pattern like `^(a+)+$` never freezes the page; the page itself runs it where a worker cannot start |
| `js/state.js` | the settings and the draft, kept by shared/session (SlopSession) |
| `js/editor.js` | the text box: every change goes through `write()` (the browser's insertText, so the box's own Ctrl+Z works; one SlopUndo step; the focus kept), `scope()` (the selection, or all of it) |
| `js/stats.js`, `keywords-ui.js` | the tiles, the selection's counts, Copy counts; the keyword table |
| `js/tools.js`, `panel.js`, `find-ui.js` | the tools as functions (buttons, commands and the assistant call the same), the right panel, Find and replace |
| `js/compare.js` | Compare: Slop Compare's own diff (diff/js/core/text.js, imported on first use), drawn here |
| `js/io.js` | in: spec `text` (UTF-8, UTF-16, Windows-1252; binary refused; add at the end or replace); out: Copy text, Download, Save to Slop Drive…, Open in… |
| `js/main.js`, `commands.js`, `ai-commands.js` | boot; SlopCmd commands and shortcuts; the assistant's commands |

## Rules kept

- Layout: SlopFrame view + panel (shared/frame/HANDOFF.md audit row): the tools in the panel, Copy text at its foot (Ctrl+Enter),
  a bottom sheet on phones whose foot always shows. The header keeps only Open….
- One way in (spec `text`, also with `data: { side: 'other' }` for Compare's second box), one way out (SlopOuttake). In STRICT.
- Undo: each tool, file and assistant change is one step (toast Undo, Ctrl+Z outside the box, the ⋯ menu, Ctrl+K); the box's own
  Ctrl+Z also takes a tool back. Typing over a step ends it (the box's own undo still has it).
- Keyboard: Ctrl+Enter copies, Ctrl+F finds, F3 / Shift+F3 next and previous, Ctrl+Alt+Enter replaces all; every tool is in Ctrl+K.

## Limits

- Paragraphs: blocks between empty lines; a text without empty lines counts each line that holds text.
- Reading time uses the words counted; for Chinese and Japanese in a browser without Intl.Segmenter each character is a word.
- Files up to 20 MB. Word, PDF and other documents are not read: open them in their own app or File convert first.
- Common-word lists for five languages only; another language lists every word.

## Tests

`tests/node/text-core.test.mjs` (counts with and without Segmenter, case, lines), `tests/node/text-find.test.mjs` (find, replace,
pattern mistakes, the worker's source, keywords and common words); `tests/text/app.test.html` (counts, tools, Undo, find and
replace, the stopped pattern, keywords, Compare, files, commands), `tests/text/look.test.html` (1280 and 390 px, the draft, the
assistant's commands); `tests/i18n/text-sv.test.html`; contrast sweep `tests/a11y/sweep-61.test.html`.
