/* Slop Text: find and replace. Pure, and self-contained, so the same code also runs in a worker (js/find-run.js turns the
 * factory below into one: a pattern that takes too long can be stopped there, never the page).
 *   compile(query, { regex, matchCase, wholeWord }) → { re } | { empty: true } | { error: code, detail }
 *     plain text is matched as typed; a regular expression is JavaScript's, with ^ and $ at each line (the m flag) and
 *     Unicode on (\p{L} works; a pattern only the older syntax reads is taken without it). wholeWord: not inside a
 *     longer word in any script. error codes: 'group', 'class', 'repeat', 'escape', 'range', 'name', 'other'
 *   scan(text, re, cap) → { n, spans: [[start, end]], capped }   every match (an empty one moves on by a character)
 *   replace(text, re, by, { regex }) → { text, n }   plain: by is put in as typed; regex: $1, $<name>, $& and \n, \t
 *   one(text, re, by, at, { regex }) → { start, end, out }   the first match from at, and its replacement (Replace)
 *   run(msg) → the answer to one { op: 'scan' | 'replace' | 'one', text, query, opts, by, cap, at } (the worker's job) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else { const T = (root.SlopText = root.SlopText || {}); T.find = factory(); T.findFactory = factory; }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  /** The kind of mistake in a pattern, from the engine's message (V8, SpiderMonkey and JavaScriptCore word them apart). */
  function kind(msg) {
    const m = String(msg || '').split(': ').pop().toLowerCase();   // V8 puts the pattern first: "…: /(a/: Unterminated group"
    if (/unterminated group|unmatched '?\)|missing \)|unterminated parenthetical|parenthes/.test(m)) return 'group';
    if (/character class|missing \]|unterminated character/.test(m)) return 'class';
    if (/nothing to repeat|nothing to quantify|repeat|quantifier/.test(m) && !/out of order|range/.test(m)) return 'repeat';
    if (/out of order|range/.test(m)) return 'range';
    if (/group name|capture group|named|duplicate/.test(m)) return 'name';
    if (/escape|\\ at end|trailing \\/.test(m)) return 'escape';
    return 'other';
  }
  function compile(query, { regex = false, matchCase = false, wholeWord = false } = {}) {
    const q = String(query == null ? '' : query);
    if (!q) return { empty: true };
    const flags = 'gm' + (matchCase ? '' : 'i');
    const body = regex ? q : esc(q);
    const wrap = (src, u) => (!wholeWord ? src : u ? `(?<![\\p{L}\\p{M}\\p{N}_])(?:${src})(?![\\p{L}\\p{M}\\p{N}_])` : `\\b(?:${src})\\b`);
    let first = null;
    for (const u of [true, false]) {
      try { return { re: new RegExp(wrap(body, u), flags + (u ? 'u' : '')) }; } catch (e) { if (!first) first = e; }
      if (!regex) break;
    }
    return { error: kind(first && first.message), detail: String(first && first.message || '') };
  }
  function scan(text, re, cap = 20000) {
    const s = String(text), spans = [];
    let n = 0, capped = false;
    re.lastIndex = 0;
    for (let m = re.exec(s); m; m = re.exec(s)) {
      if (n >= cap) { capped = true; break; }
      spans.push([m.index, m.index + m[0].length]);
      n++;
      if (!m[0].length) re.lastIndex = m.index + (s.codePointAt(m.index) > 0xffff ? 2 : 1);
      if (re.lastIndex > s.length) break;
    }
    re.lastIndex = 0;
    return { n, spans, capped };
  }
  /** A regular expression's replacement with \n and \t read as a line break and a tab ($ signs stay JavaScript's). */
  const unescape = (by) => String(by).replace(/\\(\\|n|t|r)/g, (m, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c === 'r' ? '\r' : '\\'));
  function replace(text, re, by, { regex = false } = {}) {
    let n = 0;
    const s = String(text), lit = String(by == null ? '' : by);
    re.lastIndex = 0;
    const out = regex ? s.replace(re, (...a) => { n++; return expand(unescape(lit), a); }) : s.replace(re, () => { n++; return lit; });
    re.lastIndex = 0;
    return { text: out, n };
  }
  /** $& $1 … $99 $<name> $$ in a replacement, as String.prototype.replace reads them, for one match (args of the callback). */
  function expand(by, a) {
    const named = typeof a[a.length - 1] === 'object' && a[a.length - 1] ? a[a.length - 1] : null;
    const groups = a.slice(1, named ? -3 : -2);
    return by.replace(/\$(\$|&|<([^>]*)>|\d{1,2})/g, (m, c, name) => {
      if (c === '$') return '$';
      if (c === '&') return a[0];
      if (name !== undefined) return named && named[name] != null ? named[name] : '';
      const i = Number(c);
      if (i >= 1 && i <= groups.length) return groups[i - 1] == null ? '' : groups[i - 1];
      if (c.length === 2 && Number(c[0]) >= 1 && Number(c[0]) <= groups.length) return (groups[Number(c[0]) - 1] || '') + c[1];
      return m;
    });
  }
  /** The first match at or after at, and what it becomes: { start, end, out } or { start: -1 }. */
  function one(text, re, by, at, { regex = false } = {}) {
    const s = String(text);
    re.lastIndex = Math.max(0, at || 0);
    const m = re.exec(s);
    re.lastIndex = 0;
    if (!m) return { start: -1 };
    const lit = String(by == null ? '' : by);
    const out = regex ? expand(unescape(lit), [m[0], ...m.slice(1), m.index, s].concat(m.groups ? [m.groups] : [])) : lit;
    return { start: m.index, end: m.index + m[0].length, out };
  }
  function run(msg) {
    const c = compile(msg.query, msg.opts || {});
    if (!c.re) return c;
    if (msg.op === 'replace') return replace(msg.text, c.re, msg.by, msg.opts || {});
    if (msg.op === 'one') return one(msg.text, c.re, msg.by, msg.at, msg.opts || {});
    return scan(msg.text, c.re, msg.cap);
  }
  return { compile, scan, replace, one, run, kind };
});
