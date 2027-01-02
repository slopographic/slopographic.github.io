# Slop Stems (stems/)

A vocal remover and stem splitter with a BPM and key finder, all on the device. A song comes in (MP3, WAV, FLAC, OGG, M4A,
AIFF, Opus, or the sound of an MP4, WebM, MOV or MKV video), is decoded at 44.1 kHz in stereo, and at once:

- **Tempo and key** are found by pure signal processing (no model): the BPM from an onset envelope and its
  autocorrelation, refined over the whole song; the key from a chromagram against the Krumhansl–Kessler profiles, with its
  Camelot code and relative key.
- **Instant karaoke** takes out what sits in the middle of the stereo mix (centre-channel cancellation in the STFT domain,
  per bin), keeping the bass and kick below a cut-off and the top above another. Two stems: Vocals (what was taken, muted at
  the start) and Instrumental; they add up to the song exactly.
- **AI: 4 stems** (optional, after the person agrees in Get more): Deezer's Spleeter 4 stems (vocals, drums, bass, other) in
  ONNX Runtime Web in a worker, WebGPU when there is a real GPU, else WebAssembly. The four stems add up to the song.

The mixer plays the stems (Web Audio) with Solo, Mute and a volume per stem, a beat click on the beats found, and exports
**what you hear** (one file) or **each stem** (a ZIP to download, one file each to Slop Drive) as WAV or MP3 (lamejs).
Nothing is uploaded. In through shared/intake (spec `stems`: Open song…, the drop zone with "Try a sample song", a drop, a
paste, `?drive=`); out through SlopUI.download, Slop Drive and SlopOuttake (Open in…).

## Layout (shared/frame/HANDOFF.md)

Header: SlopAppBar with Open song… and the shell's buttons. View: the song's name and its tempo, key and length; the
waveform (a slider: drag, or Left/Right 5 s, Shift 15 s, Page Up/Down 30 s, Home, End) with the bars' lines; Play, Back to
start, Beat click; the job's progress; the mixer. Right panel (SlopFrame; a bottom sheet at 860 px and less whose foot
stays): Split (Instant karaoke or AI: 4 stems, and the model's state with Get the model… / Remove the model), Karaoke
(strength, keep the bass below, keep the top above: the song is split again when a slider is let go), Tempo and key (Copy,
Tap tempo), Export (what you hear or each stem, WAV or MP3 and its quality). At its foot: Open song… (no song), Split into 4
stems / Get the model and split (AI chosen, not split yet), Download + Save to Slop Drive + Open in… (a split), Cancel
(while a job or an export runs).

Keys: Ctrl+Enter the main button, Space (no control focused) and K play or pause, 1–4 mute a stem, Shift+1–4 solo it,
Ctrl+Z / Ctrl+Shift+Z undo and redo (the mixer, the karaoke settings and the kind of split), Escape cancels a job.
Right-click or the Menu key on a stem's row: Solo, Mute, the volume back to 100 %, download or save that stem alone.

## Files (each ≤ 300 lines)

| File | What |
|---|---|
| `js/core/fft.js`, `js/core/stft.js` | Real FFT (half-size complex, radix 2) and the STFT: periodic Hann, front-padded, exact overlap-add. Pure, Node-tested |
| `js/core/karaoke.js` | Centre extraction: c = 2·Re(L·R̄)/(\|L\|²+\|R\|²) per bin, raised to `focus`, band-limited with soft third-octave edges |
| `js/core/tempo.js`, `js/core/key.js`, `js/core/analysis.js` | BPM (spectral flux, autocorrelation with a pulse-train score and a log-normal prior around 120, whole-song comb refinement, tap tempo); key (tuning-corrected chroma, Krumhansl–Kessler, Camelot); mono at ~22 kHz |
| `js/core/spleeter.js` | The model's glue: STFT 4096/1024, 512-frame splits of 1024 bins, soft masks e²/Σe², the "average" extension above 11 kHz, the song's own phase |
| `js/core/mixer.js`, `js/core/history.js`, `js/core/wav.js`, `js/core/sample.js` | Mixer rules (solo/mute/gain, mix, fit under full scale, file names), undo/redo, WAV and MP3 writers, the 16-second sample song (120 BPM, A minor) |
| `js/engine/worker.js`, `js/engine/ort.js`, `js/engine/engine.js` | The worker (analyse, karaoke, load, separate, encode), ONNX Runtime start (WebGPU only on a real GPU; Slop Isolate's iOS plain-memory patch), the page's side (cancel ends the worker) |
| `js/model.js` | The model's entry in the site's model index (aitools/model-registry.js), Get more, status, files, remove |
| `js/audio.js`, `js/player.js`, `js/wave.js`, `js/mixer-ui.js` | Decoding, playback, the waveform slider, the mixer rows |
| `js/split.js`, `js/export.js`, `js/app.js`, `js/panel.js`, `js/main.js` | Jobs with progress, files out, the state and actions, the right panel, boot |
| `js/commands.js`, `js/ai-commands.js` | Ctrl+K commands and keys; the assistant's tools (new_split, add_song, split_song, set_stem, get_tempo_and_key, export_stems) |

## The model

| | |
|---|---|
| Model | Spleeter 4stems by Deezer (Hennequin et al., JOSS 2020): four U-Nets of 9.8 M parameters, ELU activations |
| Files | `{vocals,drums,bass,other}.fp16.onnx` of huggingface.co/Best-Practice/spleeter-4stems-onnx at revision `486643021f18a4d057d282fff1d11b89a30e9887`; 19 714 139 to 19 714 141 bytes each, 78 856 560 in all; SHA-256 in `js/model.js` |
| Licence | weights MIT (Deezer; the JOSS paper says the models are MIT), the ONNX export Apache-2.0 (derived from sherpa-onnx): declared Apache-2.0 |
| Interface | `x: float32 [2, splits, 512, 1024]` magnitudes → `y` the stem's magnitudes; the STFT, masks and iSTFT are ours (spleeter.js) |
| Checked | Node + ONNX Runtime Web (WebAssembly) on a voice over a music bed: vocals SDR 9.3 dB (from −7.5), instrumental 16.7 dB; the four stems sum to the mix at −146 dB |
| Speed | about 1.7 s per 12-second split per stem on one WebAssembly thread (a 3-minute song: about 2 minutes); several times faster on WebGPU |

Never committed: downloaded from Hugging Face only after the person presses Download in Get more (which shows the licence,
source and size), checked (length and SHA-256), kept in IndexedDB `slop-aitools`, and checked again when read. Kept on the
model list with `SlopAIModels.add` (not in the AI Tools hub's list). The sample song's lead is a synthesiser: the model hears
it as "other" (the page says so). Songs longer than 10 minutes are refused for the AI split (memory for four stems); 20
minutes for the rest.

Not used: Demucs / HTDemucs ONNX exports (165–320 MB, slow on WebAssembly), Open-Unmix (umxl weights are non-commercial),
UVR MDX-Net models (licences unclear, two stems only).

## Tests

`tests/node/stems-dsp.test.mjs` (FFT, STFT, karaoke, the model glue with a fake network), `tests/node/stems-analysis.test.mjs`
(tempo on click tracks, key on chords, the sample), `tests/node/stems-app.test.mjs` (mixer, undo, WAV/MP3, tap tempo, the model
entry), `tests/stems/stems.test.html` (the sample through the drop zone, karaoke, download WAV/MP3/ZIP, mixer and keys, undo,
the waveform slider), `tests/stems/look.test.html` (390 px, Get more before any download, plain-word errors, Ctrl+K and the
assistant), `tests/stems/ai-real.test.html` (the real model from Hugging Face, through Get more, on the sample: 75 MB or the
test runner's cache), `tests/i18n/stems-sv.test.html`, `tests/a11y/sweep-51.test.html`.

Words: English and Swedish (`stems/i18n/en|sv/`); the other languages come from the translation step.
