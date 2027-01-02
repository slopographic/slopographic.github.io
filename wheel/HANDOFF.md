# Slop Wheel (wheel/)

A spinning wheel and random picker: names or options on a wheel, teams from the same list, coin flips, dice and random
numbers. Everything runs in the page; nothing is uploaded. Registry id `wheel` (shared/apps.js), group business, a tool.

## Layout

The suite's View · Panel (shared/frame, SlopFrame; no list column). The view: the tools as tabs (shared/ui/tabs.js:
Wheel, Teams, Coin, Dice, Number; the tab is `?tool=` in the address and Back walks the tabs), the stage of the one on
show, and the History card under it. The panel: for the wheel and teams the List (title, entries, Examples, Shuffle,
Sort A to Z, Clear, the count and any problem in plain words) and Share (Copy link to this list, Download list); the
wheel's Spin (time, Remove the winner after each spin, Tick sound); the other tools their own numbers. Its foot: the tool's
main button (Spin the wheel, Make teams, Flip, Roll, Pick) with Remove winner or Copy result. Phones (≤ 860 px): the
panel is a bottom sheet whose foot always shows, with Edit list to open it; the empty wheel's Type a list opens it too.

## The list (js/core/entries.js)

One entry per line. `Anna *3` (or `×3`, or a number in a second column pasted from a sheet) is a weight: three times the
chance of a plain line; `*0` keeps the line but leaves it off the wheel. More pasted columns join into one label. At most
1,000 entries, labels of 100 characters, weights up to 1,000. Each entry keeps the line it came from, so Remove takes out
that very line (`removeLine`), and every other line stays as typed. Files (.txt, .csv/.tsv, .json) come in through the
shared intake (spec `wheel`, js/io.js); the list they replace comes back with Undo.

## Fairness and the spin (js/core/random.js, js/core/spin.js, js/wheel-ui.js)

Every draw uses `crypto.getRandomValues` words with rejection sampling (no modulo bias); whole-number weights are drawn
exactly (`int(sum)`), others as a 53-bit float times the sum. The winner is drawn first; the spin then plans a turn that
ends inside the winner's slice, kept off its edges (`plan`), with about 1.2 turns a second and an easeOutQuart finish.
The slices and names are baked into one picture (js/draw.js) that each frame only rotates. A tick (Web Audio, started
inside the click or key so browsers allow it) plays at each slice edge passed (`crossed`). With
`prefers-reduced-motion: reduce` the wheel does not turn, the pop does not bounce and no confetti falls. Teams are a
shuffle dealt round-robin (sizes within one); dice and coins use `int`; numbers with No repeats use a partial
Fisher–Yates over the range (or a set for ranges over 200,000).

## Colours

The slices come from the theme's accent (`--sl-accent`): eight hues 135° apart from it, lightness alternating, each with
black or white ink at 4.5:1 or more (js/core/palette.js); the rest of the page uses the `--sl-*` tokens only. The wheel
is drawn again on a theme change (`slop-theme`).

## State, undo, history, the link

`WH.state` (localStorage `slop-wheel`) holds the list, the title, the tool and every setting; `edit(what, patch)` is a
change the person can undo (Ctrl+Z outside text fields, the toast's Undo, Put it back). The history (localStorage
`slop-wheel.history`, 100 results) has Copy, Download CSV and Clear (undoable). Copy link writes `?list=…&title=…`
through shared/urlstate only when asked (shared/urlstate/HANDOFF.md keeps content out of the address otherwise), at most
6,000 characters; the next change takes the list out of the address again. A link's list replaces this browser's (Undo
brings it back).

## Commands and the assistant

Ctrl+Enter (⌘↩) runs the tool on show, also while typing in the list; Ctrl+K has Spin, Remove the last winner, the list's
actions, the examples, Go to each tool and the history's. The assistant's commands (js/ai-commands.js, loaded by
`SlopCmd.prepare`): new_wheel, add_entries, remove_entry, set_weight, set_wheel, sort_entries, spin_wheel, make_teams,
flip_coin, roll_dice, pick_number, export_list, list_history; `state` is the list, settings and the last results.

## Languages

English and Swedish (`i18n/en`, `i18n/sv`); the other languages read English until their tables are written. The shared
tables the app adds to: `seo.app/landing/reg/task.wheel.*` (shared/seo/i18n), `ui.appdesc.wheel`
(shared/i18n/ui/<code>/shell2.js), `prompts.wheel.*` (shared/ai/i18n/<code>/creative2.js) and `app.wheel` in
shared/i18n/sv-apps.js. After the other languages' SEO words are in, run `node tools/seo/write.mjs` again.

## Tests

`tests/node/wheel-core.test.mjs` (the list, fair draws, teams, dice, numbers, the spin's geometry, the colours) and
`tests/wheel/wheel.test.html` (the page at 1280 and 390 px, a spin by Space with the winner under the pointer, weights,
Remove and Undo, reduced motion, Ctrl+Enter, teams, coin, dice, numbers, the shared link, the assistant, Swedish);
`tests/a11y/sweep-47.test.html` sweeps its contrast in every theme.
