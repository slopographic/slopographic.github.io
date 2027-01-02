# Slop Calendar Maker: handoff

Designs calendars to print: month grids, a list calendar (a line a day with columns, the family calendar), year, planner
(months in columns), wall planner (months in rows), week and perpetual birthday pages, A6 to A1, with public holidays, faith calendars, drawn artwork or the person's photos, their own dates and a watermark.
Out: vector PDF (bleed, crop marks), PNG, print, .ics and a `.calendar.json` design file. Registry id `calendar-maker`.

## Files
- `js/core/design.js` (`CalDesign`): every setting, its default and limits. Everything goes through `normalize`.
- `js/core/own.js` (`CalOwn`): the person's own dates: repeats, several days, a pasted list, an .ics rule. `js/core/ics-events.js` writes them out.
- `js/core/marks.js` (`CalMarks`): what each day carries, named in the right language. `js/core/presets.js`: the ready looks.
- `js/layouts/common.js` (themes, header pieces, mini month), `names.js` (names that shrink, wrap, and are counted when they do not fit), `month.js`, `list.js`, `year.js`, `planner.js`, `week.js`,
  `birthday.js`, `build.js`.
  Pure: a design and its days become pages of shapes in millimetres (`shared/pagedraw`), so Node tests draw them all.
- `js/app/*.js`: state (the design, pictures and watermark, undo and redo over all three), keep (autosave, and following another tab),
  photos (a slot a month, which part shows), dates and date-dialogs, share, data (days, picture crops), preview, panel and its parts,
  export and export-files (.ics, the saved design: .json, or .zip with its pictures), main. `js/commands.js`, `js/ai-commands.js` (also the WebMCP and MCP bridge tools).

## Shared pieces it added
- `shared/holidays/`: see its HANDOFF. Data in `vendor/holidays/` (generated, MIT).
- `shared/pagedraw/`: see its HANDOFF. One page description drawn as SVG, PNG and PDF, plus the artwork.
- `shared/calendar/grid.js` (`SlopDates`): month grids, week numbers, week start per country.

## Links
`?layout=year&year=2028&paper=A3&country=SE,GB-SCT&style=sea` opens that design.

## Dates, and how they are checked
- `tests/node/calendar-dates.test.mjs` compares weekdays (1900 to 2100), both Easters, moon phases, seasons, Jewish,
  Umm al-Qura, Persian and Chinese dates and the clock changes with other libraries (`tools/holidays/oracle.py`).
- `tests/node/calendar-placement.test.mjs` reads every date back off the drawn pages, 2024 to 2040, and checks its weekday.
- `tests/node/holidays.test.mjs` pins official lists: GOV.UK, Japan's Cabinet Office, France, Hong Kong, Hebcal.

## Known gaps
- The app's own words are English and Swedish; other languages read English.
- Holiday tables cover 2024 to 2040; some countries end earlier (Sri Lanka 2027, India 2035). The page names the country and its years.
- Carlito in bold italic loses letters in a PDF read back with pdf.js: no layout combines the two.
- Hebrew, Arabic, CJK and other scripts need their Noto font: the PDF export asks before downloading it once.
- No name days (namnsdagar): no freely licensed list was found to ship.
- The week layout gives 52 or 53 pages: every week that has a day of the year.

## Tests
`node --test tests/node/calendar-*.test.mjs tests/node/holidays.test.mjs tests/node/pagedraw.test.mjs`;
`node tests/run.mjs calendar-maker` and `node tests/run.mjs i18n/calendar-maker-sv`.
