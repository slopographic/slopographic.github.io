/* Slop Slides: tables. Insert table… (a rows × columns grid to click, or the two numbers), a cell's text edited in the
   text editor over that cell (a double-click on the cell, or Enter; Tab and Shift+Tab move between cells, Tab in the
   last cell adds a row), and the rows and columns in the right-click menu (insert above, below, left or right, delete).
   Each change is one undo step (A.change). Exposes window.SS.tables. */
(function () {
  'use strict';
  var SS = window.SS, A = SS.app, O = SS.objects, U = SS.util, SU = SS.util;
  var TB = SS.tables = {};
  var GRID_R = 8, GRID_C = 8, MAX_R = 30, MAX_C = 12;
  var clamp = function (n, lo, hi) { n = Math.round(Number(n)); return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; };
  var blank = function () { return { text: O.defaultText('') }; };

  /** Adds an empty rows × cols table, centred and selected. Returns it. */
  TB.insert = function (rows, cols) {
    rows = clamp(rows, 1, MAX_R); cols = clamp(cols, 1, MAX_C);
    var cells = [];
    for (var r = 0; r < rows; r++) { var row = []; for (var c = 0; c < cols; c++) row.push(blank()); cells.push(row); }
    var cw = Math.min(160, (A.deck.size.w * 0.85) / cols), rh = Math.min(44, (A.deck.size.h * 0.8) / rows);
    return SS.ops.add('table', { w: cw * cols, h: rh * rows, cells: cells, name: 'Table' }, SU.t('slides.op.insert_table')); // i18n-ignore (the object's name)
  };

  /** Insert table…: a grid of cells to click (the size shows as the pointer moves), and Rows and Columns fields. */
  TB.dialog = function () {
    var D = SS.dom, size = D.el('p', { class: 'sl-tgrid-size', 'aria-live': 'polite' }), btns = [];
    var rows = SlopUI.number(3, 1, MAX_R), cols = SlopUI.number(3, 1, MAX_C), dlg = null;
    var show = function (r, c) {
      size.textContent = SU.t('slides.table.size', { rows: r, cols: c });
      btns.forEach(function (b) { b.classList.toggle('on', +b.dataset.r <= r && +b.dataset.c <= c); });
    };
    for (var r = 1; r <= GRID_R; r++) for (var c = 1; c <= GRID_C; c++) {
      (function (r, c) {
        btns.push(D.el('button', { type: 'button', class: 'sl-tgrid-cell', 'data-r': r, 'data-c': c, 'aria-label': SU.t('slides.table.size', { rows: r, cols: c }),
          onpointerenter: function () { show(r, c); }, onfocus: function () { show(r, c); },
          onclick: function () { dlg.close(true); TB.insert(r, c); } }));
      })(r, c);
    }
    var grid = D.el('div', { class: 'sl-tgrid', style: 'display:grid;grid-template-columns:repeat(' + GRID_C + ',22px);gap:3px;margin-bottom:8px' }, btns);
    var body = D.el('div', null, grid, size, SlopUI.field(SU.t('slides.table.rows'), rows), SlopUI.field(SU.t('slides.table.cols'), cols));
    show(3, 3);
    dlg = SlopUI.dialog({ title: SU.t('slides.table.insert_title'), body: body, buttons: [{ label: SU.t('menu.cancel') },
      { label: SU.t('slides.table.insert'), primary: true, act: function () { TB.insert(rows.value, cols.value); } }] });
    return dlg;
  };

  /** The cell { r, c } of table o under slide point p, or null. */
  TB.cellAt = function (o, p) {
    if (!o || o.type !== 'table') return null;
    var q = U.mat.apply(U.mat.invert(U.mat.forObject(o)), p.x, p.y), hit = null;
    SS.tableScene.cells(o).forEach(function (k) { if (!hit && q[0] >= k.x && q[0] <= k.x + k.w && q[1] >= k.y && q[1] <= k.y + k.h) hit = { r: k.r, c: k.c }; });
    return hit;
  };
  /** Opens the text editor on cell { r, c } of table o. */
  TB.edit = function (o, cell) { SS.textEdit.open(o, cell || { r: 0, c: 0 }); };
  /** Tab (back: Shift+Tab) in the cell editor: the next cell, or a new row after the last one. */
  TB.tab = function (back) {
    var o = O.find(A.slide(), SS.textEdit.editing), at = SS.textEdit.cell;
    if (!o || !at) return;
    var nc = o.cells[0].length, i = at.r * nc + at.c + (back ? -1 : 1);
    if (i < 0) return;
    SS.textEdit.commit();
    o = O.find(A.slide(), o.id);
    if (i >= o.cells.length * nc) TB.rows(o, o.cells.length, 1);
    o = O.find(A.slide(), o.id);
    TB.edit(o, { r: Math.floor(i / nc), c: i % nc });
  };

  /** Inserts n (1) rows before row `at`; the table grows by the new rows' height. */
  TB.rows = function (o, at, n) {
    A.change(SU.t('slides.op.table_row'), function () {
      O.fixTable(o);
      var h = o.rowH[Math.max(0, Math.min(at, o.rowH.length) - 1)] || 40, nc = o.cells[0].length;
      for (var k = 0; k < (n || 1); k++) {
        o.cells.splice(at, 0, Array.from({ length: nc }, blank));
        o.rowH.splice(at, 0, h); o.h += h;
      }
    });
  };
  /** Inserts a column before column `at`; the table grows by the new column's width. */
  TB.col = function (o, at) {
    A.change(SU.t('slides.op.table_col'), function () {
      O.fixTable(o);
      var w = o.colW[Math.max(0, Math.min(at, o.colW.length) - 1)] || 100;
      o.cells.forEach(function (row) { row.splice(at, 0, blank()); });
      o.colW.splice(at, 0, w); o.w += w;
    });
  };
  /** Deletes row (kind 'row') or column ('col') i; the last one left deletes the table. */
  TB.remove = function (o, kind, i) {
    var rowsLeft = o.cells.length, colsLeft = o.cells[0].length;
    if ((kind === 'row' && rowsLeft < 2) || (kind === 'col' && colsLeft < 2)) { SS.ops.deleteSel(); return; }
    A.change(SU.t(kind === 'row' ? 'slides.op.table_del_row' : 'slides.op.table_del_col'), function () {
      O.fixTable(o);
      if (kind === 'row') { o.h -= o.rowH[i]; o.cells.splice(i, 1); o.rowH.splice(i, 1); }
      else { o.w -= o.colW[i]; o.cells.forEach(function (row) { row.splice(i, 1); }); o.colW.splice(i, 1); }
    });
  };

  /** The right-click items for a table, at slide point p (the cell under it, else the first). */
  TB.menuItems = function (o, p) {
    var at = (p && TB.cellAt(o, p)) || { r: 0, c: 0 };
    return [
      { label: SU.t('slides.ctx.edit_cell'), act: function () { TB.edit(o, at); } },
      { label: SU.t('slides.ctx.table_rows'), sub: [
        { label: SU.t('slides.ctx.row_above'), act: function () { TB.rows(o, at.r, 1); } },
        { label: SU.t('slides.ctx.row_below'), act: function () { TB.rows(o, at.r + 1, 1); } },
        { label: SU.t('slides.ctx.col_left'), act: function () { TB.col(o, at.c); } },
        { label: SU.t('slides.ctx.col_right'), act: function () { TB.col(o, at.c + 1); } },
        '-',
        { label: SU.t('slides.ctx.del_row'), act: function () { TB.remove(o, 'row', at.r); } },
        { label: SU.t('slides.ctx.del_col'), act: function () { TB.remove(o, 'col', at.c); } }
      ] },
      '-'
    ];
  };
})();
