/* Slop Wheel for the assistant (the AI panel, Ctrl+K forms, macros and WebMCP): SlopCmd commands with argument schemas,
 * loaded on demand by SlopCmd.prepare() (commands.js). Each one is the page's own work (WH.state, WH.wheel, WH.tools…), so
 * the person sees every change, every draw is the page's secure generator, and "Undo all AI changes" is the state
 * snapshot (commands.js checkpoint).
 *   new_wheel        title, entries[]                 a new list (replaces the one on the page)
 *   add_entries      entries[], weight                entries added at the end
 *   remove_entry     name | index (1 = first)         one entry taken out
 *   set_weight       name, weight                     an entry's chance (0 leaves it out)
 *   set_wheel        title?, seconds?, remove_winner?, sound?   the wheel's name and the spin's settings
 *   sort_entries     order: sort | shuffle
 *   spin_wheel       remove_winner?                   spins (the person sees it turn) and returns the winner
 *   make_teams       teams | people_per_team          the list dealt into teams
 *   flip_coin        count;  roll_dice  count, sides, plus;  pick_number  min, max, count, unique, sorted
 *   export_list      to: download | drive | link      the list as a .txt, in Slop Drive, or the share link
 *   list_history     read-only: the latest results */
(function (g) {
  'use strict';
  const C = g.SlopCmd, WH = g.WH, E = g.SlopWheel.entries;
  if (!C || C.get('wheel.ai.new-wheel')) return;
  const ENTRIES = { name: 'entries', type: 'array', items: { type: 'string' }, maxItems: 1000, description: 'one name or option each; "Name *3" gives it three times the chance' };
  const add = (tool, title, args, run, extra) => Object.assign({ id: 'wheel.ai.' + tool.replace(/_/g, '-'), tool, title, group: 'AI', hidden: true, destructive: false, args,
    run: (a) => run(a || g.SlopCmdArgs.defaults(args)) }, extra);
  const S = WH.state;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);   // the words the person reads (the undo toast); the rest is API text
  const said = () => { const p = S.parsed(); return `The list has ${p.entries.length} entr${p.entries.length === 1 ? 'y' : 'ies'}${p.off.length ? ` (${p.off.length} left out)` : ''}: ${p.entries.slice(0, 40).map(E.format).join(', ') || 'none'}${p.entries.length > 40 ? '…' : ''}.`; };
  const lines = (list) => (list || []).map((x) => String(x).replace(/[\r\n]+/g, ' ').trim()).filter(Boolean);
  const onTool = (tool) => { if (S.get().tool !== tool) WH.main.go(tool); };
  function find(a) {
    const p = S.parsed(), all = [...p.entries, ...p.off];
    if (a.index) { const e = p.entries[a.index - 1]; if (!e) throw new Error(`The list has ${p.entries.length} entries`); return e; }
    const key = String(a.name || '').trim().toLowerCase(), e = all.find((x) => x.label.toLowerCase() === key) || all.find((x) => x.label.toLowerCase().includes(key));
    if (!key || !e) throw new Error(`No entry called “${a.name}”. ` + said());
    return e;
  }
  C.register([
    add('new_wheel', 'New wheel', [{ name: 'title', type: 'string', maxLength: 80, default: '' }, ENTRIES], (a) => {
      onTool('wheel');
      S.edit(t('wheel.app.new_list'), { text: lines(a.entries).join('\n'), title: a.title || '' }, { toast: false });
      return said();
    }, { destructive: true, description: 'Start a new list on the wheel (the one on the page is replaced), with a title and entries.' }),
    add('add_entries', 'Add entries', [Object.assign({ required: true }, ENTRIES), { name: 'weight', type: 'number', min: 0, max: 1000, description: 'the chance of each new entry (1 = normal)' }], (a) => {
      const extra = lines(a.entries).map((x) => (a.weight != null && a.weight !== 1 && !/\*\s*[\d.,]+\s*$/.test(x) ? `${x} *${a.weight}` : x));
      const s = S.get().text.replace(/\s+$/, '');
      S.set({ text: (s ? s + '\n' : '') + extra.join('\n') });
      return said();
    }),
    add('remove_entry', 'Remove an entry', [{ name: 'name', type: 'string', maxLength: 100 }, { name: 'index', type: 'number', integer: true, min: 1, max: 1000, description: '1 is the first entry' }], (a) => {
      const e = find(a);
      S.edit(t('wheel.wheel.removed', { name: e.label }), { text: E.removeLine(S.get().text, e.line) }, { toast: false });
      return said();
    }),
    add('set_weight', 'Set an entry\'s chance', [{ name: 'name', type: 'string', required: true, maxLength: 100 }, { name: 'weight', type: 'number', required: true, min: 0, max: 1000, description: '1 = normal, 2 = twice the chance, 0 = left out' }], (a) => {
      const e = find(a);
      S.set({ text: E.setWeight(S.get().text, e.line, a.weight) });
      return said();
    }),
    add('set_wheel', 'Set the wheel', [{ name: 'title', type: 'string', maxLength: 80 }, { name: 'seconds', type: 'number', integer: true, min: 1, max: 20, description: 'how long a spin turns' },
      { name: 'remove_winner', type: 'boolean', description: 'take the winner off after each spin' }, { name: 'sound', type: 'boolean' }], (a) => {
      const p = {};
      if (a.title != null) p.title = a.title;
      if (a.seconds != null) p.seconds = a.seconds;
      if (a.remove_winner != null) p.removeWinner = a.remove_winner;
      if (a.sound != null) p.sound = a.sound;
      S.set(p);
      const s = S.get();
      return { title: s.title, seconds: s.seconds, removeWinner: s.removeWinner, sound: s.sound };
    }),
    add('sort_entries', 'Sort or shuffle the list', [{ name: 'order', type: 'enum', values: ['sort', 'shuffle'], default: 'sort' }], (a) => {
      const s = S.get().text;
      S.set({ text: a.order === 'shuffle' ? E.shuffleText(s, (l) => WH.rng().shuffle(l)) : E.sortText(s, g.SlopI18n && g.SlopI18n.get()) });
      return said();
    }),
    add('spin_wheel', 'Spin the wheel', [{ name: 'remove_winner', type: 'boolean', description: 'take the winner off the list afterwards' }], async (a) => {
      onTool('wheel');
      if (!S.parsed().entries.length) throw new Error('The wheel is empty: add entries first (add_entries).');
      if (a.remove_winner != null) S.set({ removeWinner: a.remove_winner });
      const e = await WH.wheel.spin({ quiet: true });
      if (!e) throw new Error('The wheel did not spin.');
      return { winner: e.label, weight: e.weight, removed: S.get().removeWinner, left: S.parsed().entries.length };
    }, { description: 'Spin the wheel on the page (the person sees it turn) and return the winner, drawn fairly from the weights.' }),
    add('make_teams', 'Make teams', [{ name: 'teams', type: 'number', integer: true, min: 2, max: 50 }, { name: 'people_per_team', type: 'number', integer: true, min: 1, max: 100 }], (a) => {
      S.set(a.people_per_team ? { teamMode: 'size', size: a.people_per_team } : { teamMode: 'teams', teams: a.teams || S.get().teams });
      onTool('teams');
      WH.teams.make();
      return WH.teams.made().map((m, i) => ({ team: i + 1, members: m }));
    }, { description: 'Shuffle the list and deal it into teams (a number of teams, or of people per team); sizes differ by one at most.' }),
    add('flip_coin', 'Flip a coin', [{ name: 'count', type: 'number', integer: true, min: 1, max: 10, default: 1 }], (a) => {
      S.set({ coins: a.count || 1 }); onTool('coin');
      return WH.tools.coin();
    }),
    add('roll_dice', 'Roll dice', [{ name: 'count', type: 'number', integer: true, min: 1, max: 20, default: 1 }, { name: 'sides', type: 'number', integer: true, min: 2, max: 1000, default: 6 },
      { name: 'plus', type: 'number', integer: true, min: -100, max: 100, default: 0, description: 'added to the total' }], (a) => {
      S.set({ dice: { count: a.count, sides: a.sides, plus: a.plus || 0 } }); onTool('dice');
      return WH.tools.dice();
    }),
    add('pick_number', 'Pick a random number', [{ name: 'min', type: 'number', integer: true, default: 1 }, { name: 'max', type: 'number', integer: true, default: 100 },
      { name: 'count', type: 'number', integer: true, min: 1, max: 500, default: 1 }, { name: 'unique', type: 'boolean', default: true }, { name: 'sorted', type: 'boolean', default: false }], (a) => {
      S.set({ range: { min: a.min, max: a.max, count: a.count, unique: a.unique, sorted: a.sorted } }); onTool('number');
      return WH.tools.number();
    }),
    add('export_list', 'Export the list', [{ name: 'to', type: 'enum', values: ['download', 'drive', 'link'], default: 'download' }], async (a) => {
      if (a.to === 'drive') { const r = await WH.io.saveToDrive(); return `Saved ${r.name} to Slop Drive.`; }
      if (a.to === 'link') return { link: WH.io.link(), note: 'Anyone with this link sees the list.' };
      const name = WH.io.downloadList();
      if (!name) throw new Error('The list is empty.');
      return `Downloaded ${name}.`;
    }),
    add('list_history', 'Read the history', [{ name: 'count', type: 'number', integer: true, min: 1, max: 100, default: 20 }], (a) => WH.history.list().slice(0, a.count).map((x) => ({ tool: x.tool, result: x.text, title: x.title, at: new Date(x.at).toISOString() })), { readOnly: true }),
  ]);
})(window);
