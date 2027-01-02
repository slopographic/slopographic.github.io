# Slop To-do: handoff

Tasks with due dates, lists, tags, subtasks, repeats, reminders and completion. The Calendar shows tasks with a due time as a
read-only layer (toggle on the calendar page), and completing a task in either app updates both, through the shared store.

## Files
- `index.html`, `css/todo.css`: the page. Views on the left, the list on the right. At 390 px the views become a row of buttons.
- `js/ui/app.js` (`SlopTodo.app`): views (Today, Upcoming, All, one per list), quick add (Enter), show done, search, New list,
  and `?task=id` (the Calendar's link) that opens that task's editor. Quick add in Upcoming makes the task due tomorrow.
  A redraw gives the keyboard focus back to the same view button or row (the next row when the task left the view).
- `js/ui/list.js`: rows, subtasks indented under their parent, due text ("Overdue", "Today · 15:00"), facts line.
- `js/ui/editor.js`: the task dialog. Subtasks are added (the Add button or Enter in their field) and ticked inside it and
  saved at once. A tap beside the dialog does not close it, so typed text is not lost (Cancel, × or Escape do).
- `js/ui/actions.js` (`SlopTodo.actions`): complete or reopen, move to a list, set or clear the due date, delete (with
  subtasks), for one task or several. Each is one transaction and one undo step (SlopUndo): the toast says what was done
  ("Water plants is next due Mon 12 Oct") with Undo, and Ctrl+Z undoes too. Undo after a tick puts back due, done and
  doneAt, so a repeating task ticked by mistake goes back to its date; Undo after a delete puts every record back.
- `js/ui/select.js` (`SlopTodo.select`): Select (or Ctrl/Cmd+click on a title) shows a box per row, Shift+click ticks a
  range, and the bar over the list (`#tBulk`) completes, moves, dates or deletes the picked tasks. The row menu (SlopCtx:
  right-click, the Menu key or Shift+F10): Complete or Reopen, Edit, Move to list ▸, Due today, Due tomorrow, No due date,
  Delete; on a picked row it acts on every picked task.
- `js/ui/commands.js` (SlopCmd), `js/config.js` (config kind `todo`).
- Shared: `shared/tasks/logic.js` (SlopTasks: due moment, buckets, complete, sort, lists; no storage) and
  `shared/tasks/store.js` (SlopTaskStore: form to record, save, patch, complete, reopen, remove with subtasks).

## Rules
- Due moment: a due date with a due time is that wall time in the task's zone (`tz`). A due date without a time is 09:00 for
  reminders. Only a due time puts a task on the Calendar.
- Today: open tasks due today or earlier. Upcoming: open tasks due later. All: every top-level task. A list: the tasks in it.
  Subtasks sit under their parent. Done tasks show only with Show done (and in Today, only when done today).
- Find: a task shows when its title or notes match, or when one of its shown subtasks matches (then under its parent).
- Complete: a one-off task is marked done. A repeating task moves its due date to the next occurrence and stays open. The
  repeat stops after its end day. Reopen clears done.
- Sort: due date, then due time, then priority (high first), then title. Lists: Inbox first, then alphabetical.

## Data (shared store `tasks`)
- Fields: title, notes, due, dueTime, tz, priority, list, tags, parentId, done, doneAt, freq, until, remind, customerId.
  A list is a name on a task; a list with no tasks does not persist (New list opens the editor with the name).

## CRM and Calendar
- Customer link: a task can name a customer. The CRM Follow-ups tab lists open linked tasks.
- Calendar: due-time tasks appear as chips. The checkbox on a chip completes the task (the same change as here).

## Config kind `todo`
- `tasks`: a list, with subtasks nested under each parent. Import validates (a due time needs a due date, a repeat needs a due
  date, zones must be real), then adds in one transaction.
- Config menu: works. The registry entry is in shared/apps.js (id `todo`), so the config format accepts the kind.
- The editor's inputs use ids `teTitle` and `teList`. `tTitle` and `tList` are the page's own elements, so the ids must not repeat.

## Keys (SlopCmd)
- `t` Today, `u` Upcoming, `a` All, `n` new task, `f` find, `h` show done. Palette commands go to the Calendar and Reminders too.

## Tests
- `node tests/run.mjs todo`: `tests/node/todo-logic.test.mjs` (due moments, buckets, repeating completion, views, sort,
  progress, lists, and reminder due times with snooze and dismiss on fixed dates), and `tests/todo/todo.test.html` (a task with
  a due time shows in the Calendar's week view, completing it in To-do removes the block, reopening it brings it back), and `tests/todo/editor.test.html` (Enter adds a subtask, a tap beside the editor keeps it
  open, quick add in Upcoming, focus kept after a redraw).
- `tests/todo/undo.test.html`: Undo after ticking a weekly task, Ctrl+Z after a tick, the row menu, a Shift range picked
  and deleted with its subtask, and Undo bringing them back.

## Not done or not checked
- No drag to reschedule a task (use the editor). Tags are not filtered in the sidebar.
- Subtasks are one level deep.
