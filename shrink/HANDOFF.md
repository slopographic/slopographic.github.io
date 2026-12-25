# Slop Shrink (shrink/): a video compressor to a target size

Shrink a video to fit a size limit: 8 MB, 10 MB (Discord without Nitro), 25 MB (Gmail), 50 MB (Discord Nitro Basic) or
any size. Everything runs on the device; nothing is uploaded. Registry id `shrink`, folder `shrink/`.

## Layout

The suite's List · View · Panel (`shared/frame`, `js/app/layout.js`): the videos on the left (two or more), the video in
the middle (Original and Shrunk to compare, what the video is, the progress with the time left, the result card), and on
the right the settings (Size goal, Picture, Sound, File), the Plan, the Result's actions and Shrink at the panel's foot
(Cancel while it runs; Download and Save to Slop Drive once this video is done). Phones (≤900 px): the panel is a bottom
sheet whose closed state shows the foot. The header is SlopAppBar with Open video… and From Slop Drive…. The empty page is
the shared drop zone with three goal cards (Discord, Email, Any size: a click sets the goal and opens the picker) and a
sample (`js/app/sample.js`: a night drive with film grain, made by WebCodecs, about 15 MB). `?goal=8|10|25|50` presets the
goal (the task pages use it).

## The plan (js/core/plan.js, pure)

- Sizes are decimal MB (10 MB = 10 000 000 bytes), so a file made for "10 MB" fits whether a site counts 10 000 000 or
  10 485 760 bytes.
- The room: the goal × 0.965 (encoders overshoot; a second pass corrects the rest) less the container's bytes (24 KB and
  about 12 bytes a frame, 500 bytes a second of sound). Sound Auto: 128, 96, 64, 48 or 32 kbps by the total bitrate;
  the picture gets the rest. Below 60 kbps of picture the plan is `too_small` and names the least goal that works.
- Picture Auto: the largest of the video's own size, 2160, 1440, 1080, 720, 540, 480, 360 and 240 (the short side) that
  still gets 0.04 bits a pixel a frame (×0.7 for WebM); never larger than the video. Frame rate Auto: 30 at most when the
  picture would get under 4 Mbps from a 60 fps video. The look (great, good, fair, low) is the bits a pixel.
- Another pass (`retry`): the bitrate scaled by room / made × 0.97, at most twice the last.

## The engines (js/engine)

`run.js` picks: the browser's own codecs (`browser.js`) when `codecs.js` finds a decoder for the video's frames and an
encoder for the output at the planned size (and sound, unless No sound), else the video engine (`ffmpeg.js`). Engine
in the panel can force either. A file nothing could read the length of (an AVI) is first read by `ffmpeg -i`.

- **Browser** (WebCodecs): the frames come from the demuxers (`js/media/source.js`): MP4/MOV through SlopCut's
  `slopcut/js/media/demux.js` (loaded on the page after `source.js`, which makes `window.SE`; it now reads the track's
  rotation and the AAC AudioSpecificConfig from esds), WebM/MKV through `js/media/webm.js` (unknown sizes, block groups,
  the three lacings). The sound goes first (`audio.js`: AudioDecoder, or the player's decodeAudioData; mixed down and
  resampled by `js/core/mix.js`; AudioEncoder AAC, else Opus), so its real size is known; then the picture (`video.js`:
  VideoDecoder, frames dropped to the frame rate, a canvas when the size changes or a WebM must be turned upright, an MP4
  keeps the phone's rotation in its header; VideoEncoder H.264 or VP9/VP8, a key frame every 4 s); then the file
  (vendor/mp4-muxer, vendor/webm-muxer). A file over the goal is made again (3 passes at most); with Two passes on, one
  under 85 % of the goal too, while more bits still make a bigger file. The largest file that fits is kept. When the
  browser's codecs fail mid-way (Auto), the video engine makes it and the result says so.
- **Video engine** (ffmpeg.wasm through `convert/js/core/ffmpeg-engine.js`'s `runSteps`: one input, several runs, the
  first pass's log kept between them): MP4 is x264 `-preset veryfast` in two passes (the first `-f null /dev/null`),
  AAC sound; WebM is VP8 (libvpx, realtime) with ffmpeg's own Opus encoder (libopus stops the page in this build), one
  pass. Over the goal: once more at a scaled bitrate. If the two-pass run fails, one pass.

## Undo, commands, the assistant

Removing a video and every change of a setting is one Undo step (Ctrl+Z when not typing in a field, the toast's Undo).
Commands (`js/commands.js`): Ctrl+Enter shrinks, Escape stops, Ctrl+O opens, the goals, Download, Save, Remove, Reset.
The assistant (`js/ai-commands.js`): new_shrink, add_video, set_goal, shrink_video, remove_video, export_video, and the
state. Quick prompts: `shared/ai/quick/apps/shrink.js`.

## Languages

English and Swedish (`i18n/en`, `i18n/sv`). The other languages' tables (the app's own, and its lines in the shared
tables: `ui.appdesc.shrink`, `prompts.shrink.*`, `seo.app.shrink.*`, `seo.landing.shrink.*`, `seo.reg.shrink.*`,
`seo.task.shrink.*`) are written separately.

## Tests

`tests/node/shrink-plan.test.mjs` (the plan, the engine's arguments, ffmpeg's log), `tests/node/shrink-media.test.mjs`
(the WebM demuxer on webm-muxer files and a hand-written live recording, SlopCut's demuxer's rotation and esds, the mix),
`tests/shrink/shrink.test.html` (the page at 1280 and 390 px, goals and Undo, the plan, two videos, WebM and MP4 shrinks
that fit, Cancel, two x264 passes, commands and the assistant), `tests/i18n/shrink-sv.test.html`, `tests/a11y/sweep-57.test.html`.
