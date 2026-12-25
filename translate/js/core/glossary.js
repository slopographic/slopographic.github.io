/* Slop Translate: the glossary, the terms a translation must keep. One term per line: "Slopographic" stays as it is,
 * "invoice = faktura" (also "=>", "->", "→" or a tab) is always translated that way. Lines starting with # are notes.
 * Pure, Node-tested (tests/node/translate-core.test.mjs). Classic script: SlopTranslate.glossary; also a CommonJS module.
 *   parse(text)        [{ from, to }]  (to is null for a term kept as it is); the same term twice keeps the last line
 *   format(list)       the text again, one term per line
 *   find(text, list)   [{ at, end, text, term }] every place a term stands as a whole word (not inside another word;
 *                      a term in a script without spaces, such as Chinese or Japanese, matches anywhere), longest first,
 *                      case-insensitive, never overlapping
 *   output(term, seen) what goes into the translation: the source's own spelling for a kept term, else term.to, with a
 *                      capital first letter when the source had one and the glossary did not */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTranslate = root.SlopTranslate || {}).glossary = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const SEP = /\s*(?:=>|->|→|=|\t)\s*/;
  const MAX = 500;
  function parse(text) {
    const byKey = new Map();
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const m = SEP.exec(line);
      const from = (m ? line.slice(0, m.index) : line).trim(), to = m ? line.slice(m.index + m[0].length).trim() : '';
      if (!from || from.length > 120) continue;
      byKey.delete(from.toLowerCase());
      byKey.set(from.toLowerCase(), { from, to: to || null });
      if (byKey.size >= MAX) break;
    }
    return [...byKey.values()];
  }
  const format = (list) => (list || []).map((g) => (g.to ? `${g.from} = ${g.to}` : g.from)).join('\n');
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const spaced = (s) => /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Armenian}\p{Script=Georgian}\p{Script=Devanagari}]/u.test(s) && !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(s);
  const WORD = /[\p{L}\p{N}_]/u;

  function find(text, list) {
    const s = String(text || ''), out = [];
    if (!list || !list.length || !s) return out;
    const terms = list.slice().sort((a, b) => b.from.length - a.from.length);
    const low = s.toLocaleLowerCase();
    const taken = new Uint8Array(s.length);
    for (const term of terms) {
      const re = new RegExp(esc(term.from.toLocaleLowerCase()), 'gu');
      const bounded = spaced(term.from);
      let m;
      while ((m = re.exec(low))) {
        const at = m.index, end = at + m[0].length;
        if (!m[0].length) { re.lastIndex++; continue; }
        if (low.length !== s.length) break;   // a lower-case form of another length (rare letters): no safe positions
        if (bounded && ((at > 0 && WORD.test(s[at - 1])) || (end < s.length && WORD.test(s[end])))) continue;
        let free = true;
        for (let i = at; i < end; i++) if (taken[i]) { free = false; break; }
        if (!free) continue;
        taken.fill(1, at, end);
        out.push({ at, end, text: s.slice(at, end), term });
      }
    }
    return out.sort((a, b) => a.at - b.at);
  }
  function output(term, seen) {
    if (!term.to) return seen;
    const up = (c) => c && c.toLocaleUpperCase() === c && c.toLocaleLowerCase() !== c;
    if (up(seen.charAt(0)) && !up(term.from.charAt(0)) && !up(term.to.charAt(0))) return term.to.charAt(0).toLocaleUpperCase() + term.to.slice(1);
    return term.to;
  }
  return { parse, format, find, output, MAX };
});
