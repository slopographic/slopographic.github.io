# Slop Trace (trace/): pictures to SVG

A tool app on the suite's layout (shared/frame): the picture and its trace in the view, the settings on the right with
Download SVG at the panel's foot (a bottom sheet on phones whose foot always shows). The tracing is shared/trace
(`SlopTrace`, see shared/trace/HANDOFF.md), run in a worker; this folder is only the app around it.

## Files

| File | What |
|---|---|
| `index.html` | the page: the header host, the view (empty state, toolbar, the stage with two panes, the status line), the panel host |
| `css/trace.css` | the page, header and the panel's controls (the colours found); `css/stage.css` the view and the stage |
| `js/state.js` | `SlopTraceApp.state`: the picture, the settings (shared/trace options), the preset or `'custom'`, the result, undo and redo of the settings (a slider drag is one step), the settings remembered in localStorage |
| `js/io.js` | in: the intake spec `trace` (picker, drop, paste, Slop Drive, ?drive=, sample; HEIC by the shared decoder; over 4096 px scaled down); out: Download SVG, Copy SVG, Open in SlopVector (`SlopOuttake.send('vector')`), Open in… (`SlopOuttake.items`), Save to Slop Drive, Download PNG (2×) |
| `js/run.js` | traces again a moment after each change (`SlopTrace.worker()`; a newer run stops the one going); `now()` resolves the trace of the current settings |
| `js/zoom.js` | zoom and pan, the same for both panes (drag, pinch, Ctrl + wheel, double click to fit; + − 0 1 and the arrows on the focused stage) |
| `js/view.js` | the empty state, side by side / result / original, Outlines, the status line (colours, nodes, size, or the failure in plain words) |
| `js/panel.js`, `js/palette.js` | the right panel: Start from (4 presets), Trace (black and white: threshold, light parts, fill; colour: how many, background, the colours found as toggles), Shape (detail, smoothing, corner threshold, speckles, Reset), Output (file name, precision); the foot |
| `js/sample.js` | the samples drawn in the page: a colour logo and a pen drawing with dust |
| `js/main.js` | boot: SlopAppBar (Open picture…), SlopFrame, the drop zone; `colourful(img)` picks colour or line art for a new picture when the settings are a preset's |
| `js/commands.js`, `js/ai-commands.js` | Ctrl+K commands (Ctrl+Enter downloads, Ctrl+Z / Ctrl+Shift+Z undo and redo a setting, B and C the mode, O the outlines) and the assistant's `new_trace`, `add_picture`, `set_trace_settings`, `export_svg` with its state |
| `i18n/` | English and Swedish tables (`trace.*`); the other languages read English until translated |

## Behaviour worth knowing

- A new picture keeps the settings when they are the person's own (`custom`); when they are a preset's, a colourful
  picture gets Logo (colour) and a grey one Line art, as one undo step (`state.setPicture(pic, preset)`).
- Leaving a colour out (the palette's toggles) makes its pixels clear; Background: Remove clears only the background that
  reaches the picture's edge, so the same colour inside a shape stays (it goes on top of the stack).
- The settings are remembered for the next visit; the colours left out are not (they belong to one picture).
- The result shown is the SVG that is saved (parsed and put in the page as it is).

## Tests

`tests/trace/trace.test.html` (the whole flow at 1280 px: samples, colour and black and white, palette, background,
undo, zoom, downloads, SlopVector, clipboard, the assistant), `tests/trace/touch.test.html` (390 px by touch),
`tests/a11y/sweep-49.test.html` (contrast in every theme); the tracing itself in `tests/node/trace-*.test.mjs`.
