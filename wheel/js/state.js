/* Slop Wheel: the page's one state, kept in this browser (localStorage 'slop-wheel'; a private window simply starts with
 * the defaults). Every part of the page reads it and changes it through here, and redraws on change.
 *   text            the entries as typed (one per line, "Name *3" for a weight: core/entries.js)
 *   title           the wheel's name, shown above it, in the winner pop and in a shared link ('' for none)
 *   tool            the tool on show: wheel | teams | coin | dice | number
 *   seconds, removeWinner, sound    the spin: its length (1–20 s), take the winner off after each spin, the tick sound
 *   teamMode, teams, size           teams: 'teams' (how many teams) or 'size' (people per team), and those numbers
 *   coins           coins per flip (1–10); dice: { count 1–20, sides 2–1000, plus −100…100 }
 *   range           { min, max, count 1–500, unique, sorted }: random numbers
 * WH.state.get(), set(patch), on(fn) → off, parsed() (the entries, parsed once per text), edit(what, patch) (a change
 * the person can undo: Ctrl+Z or the toast's Undo; WH.undo is the history), snapshot() / restore(s), DEFAULTS, TOOLS. */
(function (g) {
  'use strict';
  const KEY = 'slop-wheel';
  const TOOLS = ['wheel', 'teams', 'coin', 'dice', 'number'];
  const DEFAULTS = Object.freeze({ text: '', title: '', tool: 'wheel', seconds: 5, removeWinner: false, sound: true,
    teamMode: 'teams', teams: 2, size: 3, coins: 1, dice: { count: 2, sides: 6, plus: 0 },
    range: { min: 1, max: 100, count: 1, unique: true, sorted: false } });
  const E = () => g.SlopWheel.entries;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const fns = new Set();
  let s = clone(DEFAULTS), cache = { text: null, value: null };

  const int = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };
  const BIG = 1e12;
  /** Checks a patch: known tools, numbers in range, text capped (a pasted book stays usable). */
  function clean(p) {
    const out = {};
    if (p.text != null) out.text = String(p.text).slice(0, 100000);
    if (p.title != null) out.title = String(p.title).replace(/\s+/g, ' ').slice(0, 80);
    if (p.tool != null) out.tool = TOOLS.includes(p.tool) ? p.tool : s.tool;
    if (p.seconds != null) out.seconds = int(p.seconds, 1, 20, DEFAULTS.seconds);
    for (const k of ['removeWinner', 'sound']) if (p[k] != null) out[k] = !!p[k];
    if (p.teamMode != null) out.teamMode = p.teamMode === 'size' ? 'size' : 'teams';
    if (p.teams != null) out.teams = int(p.teams, 2, 50, DEFAULTS.teams);
    if (p.size != null) out.size = int(p.size, 1, 100, DEFAULTS.size);
    if (p.coins != null) out.coins = int(p.coins, 1, 10, DEFAULTS.coins);
    if (p.dice) {
      const d = Object.assign({}, s.dice, p.dice);
      out.dice = { count: int(d.count, 1, 20, 2), sides: int(d.sides, 2, 1000, 6), plus: int(d.plus, -100, 100, 0) };
    }
    if (p.range) {
      const r = Object.assign({}, s.range, p.range);
      out.range = { min: int(r.min, -BIG, BIG, 1), max: int(r.max, -BIG, BIG, 100), count: int(r.count, 1, 500, 1), unique: !!r.unique, sorted: !!r.sorted };
    }
    return out;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') s = Object.assign(s, clean(saved));
  } catch (e) { /* no storage: start fresh */ }

  function save() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* not kept */ } }
  function set(patch) {
    Object.assign(s, clean(patch || {}));
    save();
    for (const fn of [...fns]) { try { fn(s); } catch (e) { console.error(e); } }
    return s;
  }
  const get = () => s;
  const on = (fn) => { fns.add(fn); return () => fns.delete(fn); };
  /** The entries of the current text (parsed again only when the text changed). */
  function parsed() {
    if (cache.text !== s.text) cache = { text: s.text, value: E().parse(s.text) };
    return cache.value;
  }
  const snapshot = () => clone(s);
  const restore = (x) => set(clone(x));
  /** A change the person can take back: what it was is kept, the toast says what happened, with Undo. */
  function edit(what, patch, { toast = true } = {}) {
    const before = {};
    for (const k of Object.keys(patch)) before[k] = clone(s[k]);
    set(patch);
    const undo = () => { set(before); return { ok: true }; };
    if (g.WH.undo) g.WH.undo.push(what, undo);
    if (toast && g.SlopUndo) g.SlopUndo.toast(what, () => g.WH.undoLast());
    return s;
  }
  g.WH = g.WH || {};
  let rng = null;
  /** The one generator every tool draws from (core/random.js); a test may give its own (seeded) with setRng. */
  g.WH.rng = () => rng || (rng = g.SlopWheel.random.create());
  g.WH.setRng = (r) => { rng = r; };
  g.WH.undo = g.SlopUndo ? g.SlopUndo.create({ limit: 50 }) : null;
  /** Ctrl+Z, the toast's Undo and the command: the newest step back, said in a toast. */
  g.WH.undoLast = async () => {
    if (!g.WH.undo) return;
    const r = await g.WH.undo.undo();
    if (g.SlopUI) g.SlopUI.toast(r.ok ? t('wheel.app.undone', { what: r.label }) : r.message);
  };
  g.WH.state = { get, set, on, parsed, edit, snapshot, restore, clean, DEFAULTS, TOOLS, KEY };
})(window);
