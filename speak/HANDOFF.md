# Slop Speak (speak/)

Text to speech on the device. Paste or type text, or open a text, Markdown, SRT or WebVTT subtitle, web page, Word or PDF
file; pick a voice, a speed and a pitch; Read aloud reads it sentence by sentence with the sentence (and, where the voice
tells it, the word) marked, Pause and Resume, a click on any sentence reads from there. Save as audio makes a WAV or MP3
with an on-device voice model (English only), after the person agrees to download it once. Nothing is uploaded.

## Two engines

| | Read aloud | Save as audio |
|---|---|---|
| Engine | the browser's `speechSynthesis` (`js/read.js`) | Kokoro-82M v1.0, 8-bit ONNX, in workers (`js/tts/`) |
| Languages | every language the browser has voices for | English (American and British voices) |
| Download | none | 103 MB once (the model 92 MB, six voices, the misaki dictionaries 12 MB) |
| Privacy | voices "on this device" keep the text here; an online voice (Chrome's Google voices, Edge's Online (Natural)) sends it to its maker: listed apart and marked, never chosen by itself | all on the device |

**Read aloud.** One utterance per piece (`js/core/sentences.js`: a line, or a sentence of it, cut again at a comma when it
is longer than 220 characters), so the page always knows the sentence and Chrome's ~15 s cut-off never hits. Pause is
`cancel()` plus the last word boundary; Resume speaks the sentence from that word (`pause()` does nothing on Android and
loses its place with some voices). A speed, pitch or voice change while reading restarts the sentence from the word.

**Save as audio.** The model is an entry of the site's model index (`js/tts/models.js` adds itself to
`aitools/model-registry.js` like `aitools/ocr-models.js`): licence Apache-2.0, every file pinned to a Hugging Face revision
with its size and SHA-256. The one installer (`aitools/models.js`, SlopAIManager) downloads it only after the dialog that
names the model, maker, size and licence (`js/save.js` consent), checks every file and keeps it in IndexedDB
`slop-aitools` (Settings › Storage counts and clears it). `js/tts/engine.js` reads it once and starts one worker on a
phone, two or three on a computer (`size()`), each speaking the next sentence; ONNX Runtime Web runs single-threaded
(no COOP/COEP) and is patched to a plain memory where WebKit refuses its 4 GB shared one (`shared/cutout/memory.js`);
iOS before 17 is refused at once with a plain message. Sentences are joined with 0.08 s, 0.3 s (line) or 0.6 s
(paragraph) of silence; WAV and MP3 come from File convert's encoders (`convert/js/core/audio.js`, lamejs for MP3).
Checked once with the real model in Chromium (the CI image, 4 CPUs on a busy machine): installed from Hugging Face through the installer in 8 s; 7.8 s of speech (three sentences, three workers) in 30 s, the first phrase of each worker including its model start; the page's whole Save as audio made a 4.4 s WAV. One worker is about 1.5–2× slower than real time.

**Pronunciation** (`js/g2p/`, pure, Node-tested): `normalize.js` (numbers, money, %, ordinals, years, times, symbols,
abbreviations, web addresses in words), `lexicon.js` (misaki's own lookup: gold then silver dictionary, capitals, -s/-ed/
-ing stems, heteronyms by the word before, "the/a/to" by the next sound, words in capitals spelled), `rules.js` (spelling
rules for words no dictionary has), `phonemize.js` (Kokoro's vocabulary from its tokenizer.json, 510-token chunks).
No espeak-ng (GPL): misaki's dictionaries are the phonemes Kokoro v1.0 was trained on. A round trip Kokoro → Whisper
base.en (the site's own speech engine) gave back every word of four test sentences, numbers and money included.

## Files

| File | What |
|---|---|
| `js/core/sentences.js`, `textfile.js`, `voices.js` | pieces with their places, file text (Markdown, SRT/VTT, HTML, DOCX XML, PDF lines), voices and reading numbers. Pure |
| `js/read.js` | the reader on speechSynthesis (injectable synth: `reader.use(synth, Utterance)` for tests) |
| `js/view.js` | the text box (undo through the browser's own stack: insertText), the reader, the highlight, stats, right-click menu |
| `js/settings.js` | voices by language, speed, pitch, text size, word highlight, the file's voice and format (`slop.speak.settings`) |
| `js/files.js` | reading a file that came in through shared/intake (spec `speak`) |
| `js/save.js` | the audio file: consent, download progress, the English check, progress with time left, result, Drive, Open in… |
| `js/tts/models.js`, `engine.js`, `worker.js` | the model's index entry, the worker pool, ORT and the model in a worker |
| `js/main.js`, `commands.js`, `ai-commands.js` | boot (SlopAppBar, SlopFrame, intake), Ctrl+K commands (Ctrl+Enter, Ctrl+Shift+Enter, Alt+↑/↓), the assistant's tools |

## Tests

`tests/node/speak-core.test.mjs` (sentences, file text, voices, the model's index entry), `tests/node/speak-g2p.test.mjs`
(normalize, lexicon with real misaki entries, rules, phonemes and chunks), `tests/speak/speak.test.html` (a fake
speechSynthesis: reading, highlight, pause and resume, the reader's keys and menu, files through the intake, Undo, 390 px),
`tests/speak/audio.test.html` (a fake engine: the licence dialog, progress, WAV and MP3, Drive, Open in, the English check,
Cancel; the real worker's pronunciation with fixture dictionaries; the assistant), `tests/i18n/speak-sv.test.html`,
`tests/a11y/sweep-53.test.html`. The real model is never downloaded in CI.
