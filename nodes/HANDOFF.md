
## Assistant commands (`js/commands.js`, `js/ai-commands.js`)
The page now starts SlopCmd (`js/commands.js`); the assistant's `nodes.ai.*` commands load on demand. Each change goes through
`SlopNodesApp.edit` / `replace` (one undo step; a refused change leaves the graph as it was): `new_graph`, `build_graph`
(`nodes: [{ name, type, expr, inputs }]`), `add_node`, `connect`, `disconnect`, `set_node`, `delete_node` (destructive),
`save_project` (projects.js), `export_graph` (JSON, or CSV of the results, to Slop Drive and/or a download), `undo`.
Test: `tests/nodes/ai-commands.test.html`.

## Context menus (`js/app.js` menuFor, `js/view.js`)
SlopUI.menu, bound with SlopCtx (shared/ctxmenu.js): a right-click or a long press at the pointer, the Menu key or Shift+F10
for the focused node, and the node's ⋯ button. Arrows, submenus, Escape and the focus going back come from SlopUI. A node's
menu has Connect output to ▸ (the other nodes) and Disconnect input ▸, so wires can be made and taken off without a pointer.
Test: `tests/nodes/nodes.test.html`.

## Selection (`js/view.js`, `js/group.js`)
One node, one wire, or several nodes. Shift, Ctrl or Cmd + click adds a node to the selection or takes it off; Shift + drag
on the empty canvas draws a box that adds the nodes it touches (a plain drag still pans, two fingers pan on touch); Ctrl+A
selects every node. Dragging a selected node moves the whole group (one undo step), and Copy, Paste, Duplicate and Delete
(one question) act on the group, from the keys, the Edit menu and a node's context menu. A copy keeps the wires between the
copied nodes and those into them, and the copies get free names (`price` → `price2`) that their formulas use
(`SlopNodesModel.copy` / `paste`). Tests: `tests/nodes/select.test.html`, `tests/node/nodes-model.test.mjs`.
