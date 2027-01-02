# Slop Translate (translate/)

A private translator for text, Markdown and subtitles. Nothing is uploaded: the words go to the browser's own
translator (the Translator and LanguageDetector APIs, Chrome 138+ on a computer) or to an AI model that runs on this
device's graphics card (shared/ai: WebLLM on WebGPU), downloaded once after the shared notice. Registry id `translate`.

## Layout (shared/frame, the suite's View · Panel)

- Header: SlopAppBar with Open; its menu has From Slop Drive… and Clear. The shared header buttons come from shell.js.
- View: the language bar (From with Detect, ⇄, To) and two boxes, Original and Translation, side by side (stacked at
  ≤ 900 px), with the counts, the Detected chip, the file chip, the state line, the progress bar and the error line. The
  empty page has three examples (`js/samples.js`, each in two languages so it is never already in the To language).
  Line by line (`js/lines.js`) puts each line or cue beside its translation, editable, with a Check mark where the
  engine lost a tag, link or term (put back at the end of the line) and a right-click menu (SlopCtx).
- Panel: Engine (status line, Translate with: best / browser / model, the model with its size, licence, Download,
  progress and Cancel: `js/engine-ui.js`), Glossary, View. Foot: Translate (Stop while it runs), Copy, Download, More
  (Download with the original, Open in…, Save to Slop Drive through SlopOuttake). On a phone the sheet's foot keeps
  Translate and Settings.

## Files

| File | What |
|---|---|
| `js/core/langs.js` | The 55 languages, codes normalised (zh-TW → zh-Hant, iw → he), names from Intl.DisplayNames. |
| `js/core/detect.js` | Language detection without a model: the script, then common words and letters. |
| `js/core/subs.js` | SRT and WebVTT read into cues and written back with numbers, times, settings, BOM and line ends kept. |
| `js/core/units.js` | A document cut into units (text and Markdown by line, subtitles by cue; a dialogue cue by line) and rebuilt in the same shape; the Lines rows; counts. |
| `js/core/glossary.js` | "term" (kept) and "term = translation" lines; whole-word, longest-first matching. |
| `js/core/protect.js` | Tags, links, `code`, {placeholders} and glossary terms masked as ⟦n⟧ and put back. |
| `js/core/prompt.js` | The model's numbered prompt and the reading of its answer. |
| `js/core/run.js` | One run with any engine: batches, an LRU cache (typing only sends changed lines), long lines in pieces, Stop. |
| `js/engines/builtin.js`, `model.js`, `engines.js` | The browser's translator, the on-device model, and the one place that picks (`plan`). |
| `js/translate.js` | Translate: detect, plan, the first Translate fetches the browser's pack or the model, the run, errors in plain words. |
| `js/files.js` | SlopIntake spec `translate` (.txt .md .srt .vtt, UTF-8 or Windows-1252), Copy, Download (`Film.sv.srt`), both languages, SlopOuttake. |
| `js/main.js`, `panel.js`, `view.js`, `state.js`, `util.js`, `commands.js` | Boot, the panel, the view, the state and settings (`slop-translate.settings`), SlopCmd commands. |

Keys: Ctrl+Enter translates (also in a box), Ctrl+Shift+S swaps; the rest are in Ctrl+K. Undo (SlopUndo): Clear, Swap,
an opened file or example that replaced text, and Translate over a hand-edited translation; Ctrl+Z outside the boxes,
or the toast's Undo. Settings kept: the languages, the engine choice, Translate as I type, the view and the glossary.
`?from=` and `?to=` set the languages.

## Engines

- `engines.plan(from, to, pref)` → `{ kind, state, why }`; `state` is ready, download (the browser's pack, fetched on the
  first Translate, which needs a click), downloading, need-model (the first Translate shows the notice and downloads)
  or none (why: pair, no-api, no-gpu, pair-no-gpu, same). Typing and opening a file translate only with a ready engine.
- The model (`model.js`) loads shared/ai/slopai.js on first need, offers the multilingual catalog models (Qwen2.5 1.5B
  first), asks with `K.picker.consent`, loads with `K.WebLLMEngine` and shares it with other tabs (`SlopAI.use`). A model
  already loaded in Slop AI's tab is used through the bridge. Six lines per request, numbered; one by one when the
  numbers do not come back.
- Tests swap in their own engine: `SlopTranslate.engines.use(engine)`.

## Tests

`tests/node/translate-core.test.mjs` and `tests/node/translate-subs.test.mjs` (the pure parts);
`tests/translate/app.test.html` (the real page with a fake engine: typing, the glossary, an SRT file, Download, both
languages, Line by line, Swap and undo, Clear and its toast, errors, an example, 390 px); the contrast sweep
`tests/a11y/sweep-61.test.html`.

## Not done

- An ONNX translation model (Marian/NLLB through vendor/onnxruntime-web) as a third engine for browsers with neither the
  Translator API nor WebGPU: it needs a SentencePiece tokenizer and a decoder loop in JS.
- Documents other than plain text (DOCX, PDF): open them in Slop Docs or Slop PDF and copy the text.
