# Slop Audio (audio/)

An audio editor and MP3 cutter: a wave with zoom (and the whole file above it), a selection to work on, cut, copy, paste,
delete, trim and silence, fades, volume and normalise, speed and pitch (WSOLA, the pitch kept or not), a three-band
equaliser with a low cut, reverse, noise reduction that learns the noise from a selection, files joined in order (a gap or a
crossfade between, moved and removed in the panel's Files list), Undo and Redo, and MP3 (lamejs), WAV (16, 24 or 32-bit
float), M4A and M4R (AAC through the video engine) out, the whole file or the selection, with a ringtone length preset.
Web Audio plays it (segment by segment) and decodes it (decodeAudioData in an OfflineAudioContext); the equaliser renders
in an OfflineAudioContext; the rest is plain code in `js/core/`, Node-tested. Nothing is uploaded.
In through shared/intake (spec `audio`: Open audio…, a drop anywhere, a paste, Slop Drive, ?drive=, the two samples);
out through SlopOuttake (Download, Save to Slop Drive, Open in… Slop Transcribe, Slop Music, SlopCut…).

## The document (js/core/doc.js)

A document is a frozen list of segments, each a run of frames of a source (a decoded file, a pasted piece, an effect's
result); sources never change. Cut, delete, paste, trim and moving a file make a new list over the same sources: no
sound is copied, and Undo (`js/core/history.js`) keeps old lists for the price of the lists. An effect reads its range,
makes one new source and puts it over the range (`replace`, any length: a speed change). Each segment carries the name of
the file it came from, so the joins survive edits (drawn on the wave, listed under Files). The history drops its oldest
steps past 100, or when the sound they keep alive passes a budget (96 MB per GB of `navigator.deviceMemory`, 192 to 768 MB).
The first file sets the sample rate (read from its header, `js/core/wav.js` sniff: WAV, FLAC, MP3, Ogg, AIFF; else
44.1 kHz); files joined later are decoded at that rate. Six channels are mixed down to stereo.

## Files

| File | What |
|---|---|
| `js/core/doc.js`, `history.js`, `time.js`, `peaks.js` | the document, Undo/Redo with a memory budget, times typed and shown, the wave's columns (block summaries per source) |
| `js/core/dsp.js`, `eq.js`, `stretch.js`, `fft.js`, `denoise.js` | volume, fades, reverse, crossfade, a cubic resampler with an anti-alias filter; the equaliser's bands and curve (RBJ, as Web Audio computes them); WSOLA speed and pitch; the FFT; spectral noise reduction |
| `js/core/wav.js`, `mp3.js`, `pace.js` | WAV out and sample rates in; MP3 through lamejs; long work in slices (progress, Cancel) |
| `js/state.js`, `jobs.js` | what is open and selected, the clipboard, the learned noise; one long job at a time with its line under the wave |
| `js/render.js`, `player.js` | decoding (the video engine for kinds a browser lacks, after its notice), the equaliser offline, playback by segments with a gapless loop |
| `js/wave-draw.js`, `wave.js` | drawing in the theme's colours (the accent darkened or lightened to 3:1 on the panel); pointer, pinch, wheel and keys |
| `js/edit.js`, `export.js`, `io.js` | the edits (each one Undo step), the file to save, files in |
| `js/panel.js`, `fx-panel.js`, `toolbar.js`, `main.js` | the right panel (Selection, Effect, Files, Save as; Download at its foot), the tools under the wave, boot |
| `js/commands.js`, `ai-commands.js` | Ctrl+K and the keys (Space, Ctrl+Z/Shift+Z, Ctrl+X/C/V, Delete, T, L, + − 0 Z, Ctrl+Enter, Ctrl+O), the assistant's tools |

## Notes

- No worker: the effects and the MP3 encoder run on the page in slices of ~24 ms (`pace.js`), so the page answers, shows
  progress and can be cancelled (the Cancel button or Escape), and nothing more has to be fetched to work offline.
- Playback schedules one AudioBufferSourceNode per segment at the exact time its frames are due; each source has its own
  AudioBuffer (the decoded one for a file, so a file is in memory once for its samples and once to play).
- Noise reduction: frames of ~46 ms, half overlap, square-root Hann windows; gains from power subtraction with a floor
  (`amount` dB), the power smoothed over 5 frequencies and the frame before, the gains over 3 frequencies and time.
  Stereo goes through one complex transform (left + i·right) with one gain, so the stereo picture stays. Without a learned
  sample the noise is the quietest tenth of the frames.
- M4A and M4R go through `convert/js/core/ffmpeg-engine.js` (its first-use notice; about 32 MB once). An M4R longer than
  40 s is warned about in Save as (iPhone's limit). The ringtone preset selects 15, 20, 30 or 40 s from the playhead,
  moved back to fit, and sets Save as to the selection with soft ends (0.3 s).
- The other 15 languages read English until their tables are written (`audio/i18n/<code>/`, the shared tables' new keys).

## Tests

`tests/node/audio-doc.test.mjs` (document, history, time, peaks), `tests/node/audio-dsp.test.mjs` (effects, equaliser,
stretch, FFT, noise reduction, pacing), `tests/node/audio-files.test.mjs` (WAV, sniffing, MP3 with the real lamejs),
`tests/audio/app.test.html` (the real page: open, select by dragging, edits with Undo/Redo, effects, joining, saving,
ringtone, keys, the assistant's tools, refusals, 390 px), `tests/i18n/audio-sv.test.html`, `tests/a11y/sweep-43.test.html`.
