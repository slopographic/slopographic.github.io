# Slop Diagram (diagram/)

A diagram and flowchart editor with a Mermaid text mode, all in the browser: nothing is uploaded, and the page works
offline once loaded (the service worker precaches it like every app page).

## What it does

- **Shapes:** box, rounded box (a start or an end), diamond (a decision), circle, cylinder (a database), note. The bar
  over the canvas adds one (a click: beside the selected box and linked from it; a drag: where it is dropped), a double
  click on the canvas adds a box there, Alt + an arrow key adds a linked box that way.
- **Links** stay attached: they belong to their two boxes and are routed again whenever a box moves. Three paths:
  around (orthogonal runs that go around every box in the way), straight and curved; solid, dashed or thick; an arrow
  at the end, at both ends or none; a text and a colour. Drag a box's connection point to another box to link them
  (onto one of its points pins both sides), onto the canvas for a new linked box; drag a selected link's end to another
  box to move it.
- **Selecting:** click, Shift/Ctrl/⌘-click adds and removes, a drag on the canvas draws a box selection, Ctrl+A.
- **Arranging:** drag to move (snapped to the grid unless Alt is held), corner handles resize (Shift keeps the
  proportions), the arrow keys nudge, align left/centre/right/top/middle/bottom, spread out across or down, to the front
  and back, Tidy up (a layered layout in the chosen direction).
- **Undo and redo** of every change (Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y, the bar's buttons); typing a text or nudging is
  one step.
- **Zoom and pan:** Ctrl + wheel or a pinch zooms at the pointer, the wheel or two fingers pan, Space + drag, the middle
  button or one finger on the canvas pans, Fit and 100 % in the bar, Shift+1 and Shift+0.
- **Text mode:** Diagram, Split (text beside the canvas; above it on a phone) or Text. The Mermaid flowchart text is
  written from the diagram, and typing redraws the diagram a moment after the last key (Ctrl+Enter at once), keeping
  the boxes already drawn where they are. A mistake is listed under the text with its line in plain words; the drawing
  keeps the last text that worked.
- **Files:** Download SVG, PNG (1×, 2×, 3×; white or transparent), the diagram's own .json or the Mermaid text (.mmd);
  Save to Slop Drive…, Copy Mermaid text, Open in…. The SVG (in `<metadata>`) and the PNG (an iTXt chunk) carry the
  diagram, so they open here again as a diagram. Open takes .json, .svg and .png made here, .mmd/.mermaid/.txt Mermaid
  text and the first ```mermaid block of a .md file; with a diagram open it asks whether to add the file's boxes beside
  it or open it on its own. The diagram is kept in this browser (localStorage `slop-diagram`).

## Files

| File | What |
|---|---|
| `js/core/model.js` | the document, its checks and its .json file (codes for errors: the page words them, `diagram.err.*`) |
| `js/core/geom.js` | ports on each shape's outline, align, spread out, nearest box, hit-test maths |
| `js/core/route.js` | orthogonal routes around boxes: A* on the grid of the nearby boxes' edges, a cost per bend |
| `js/core/connect.js` | every link's geometry: sides, ports spread along a side, routes (cached), arrows, label place |
| `js/core/text.js` | the words in a box: widths, wrapping, the size of a new box |
| `js/core/layout.js` | the layered layout (Tidy up, a new diagram from text) and spots for new boxes |
| `js/core/mermaid-lex.js`, `mermaid-parse.js`, `mermaid-write.js` | Mermaid flowchart text in and out (written for this app) |
| `js/core/sync.js` | text to a diagram that keeps its boxes; Tidy up |
| `js/core/history.js` | undo and redo (whole copies; merged steps by tag) |
| `js/core/svg.js`, `pngmeta.js` | the SVG export and the PNG chunk that carry the diagram |
| `js/state.js`, `view.js`, `render.js` | the state and its events; zoom and pan; drawing on the page (the same outlines as the export) |
| `js/pointer.js`, `keys.js`, `edit.js`, `menu.js` | pointer, keyboard, the text typed in place, right-click menus |
| `js/ops.js` | every change as one undo step (the bar, the panel, the menus, Ctrl+K and the assistant call these) |
| `js/toolbar.js`, `panel.js`, `panel-sel.js`, `textmode.js` | the bar and the empty card; the right panel; the text mode |
| `js/io.js`, `out.js` | files in (SlopIntake spec `diagram`) and out (download, Slop Drive, SlopOuttake) |
| `js/commands.js`, `ai-commands.js` | Ctrl+K and the assistant's commands with arguments |

## Tests

- Node: `tests/node/diagram-core.test.mjs`, `tests/node/diagram-mermaid.test.mjs` (the pure core).
- Browser: `tests/diagram/app.test.html` (the canvas), `tests/diagram/files.test.html` (the text mode, files, commands),
  `tests/diagram/phone.test.html` (390 px and a finger), `tests/i18n/diagram-sv.test.html` (Swedish),
  `tests/a11y/sweep-43.test.html` (readable text in every theme).

## Notes

- Subgraphs are read as their boxes (a warning says so); the group itself is not drawn or written back.
- Mermaid's other shapes map to the nearest one (stadium → rounded, hexagon → diamond, parallelograms → box); a note is
  written as Mermaid's flag shape `A>text]`.
- Translations: English and Swedish are written with the app; the other languages come from the translation step.
