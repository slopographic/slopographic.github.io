/* Slop Translate: the parts of a text a translation must leave alone, swapped for numbered marks (⟦0⟧, ⟦1⟧…) before the
 * text goes to the engine and put back after: formatting tags (<i>, {\an8}, <00:01.000>), links and email addresses,
 * `code`, {placeholders} and %s, and the glossary's terms. Pure, Node-tested (tests/node/translate-core.test.mjs).
 * Classic script: SlopTranslate.protect; also a CommonJS module. Needs glossary.js (window or require).
 *   mask(text, glossary) → { text, slots: [{ kind: 'tag' | 'open' | 'close' | 'keep' | 'term', orig, out }] }
 *   unmask(text, slots)  → { text, lost }   every mark found is replaced (spaces inside a mark are forgiven); a mark the
 *                          engine dropped is put back: an opening tag at the start, a closing one at the end, anything
 *                          else after the text; lost counts them, so the line can be marked "check this line"
 *   onlyMarks(text)      true when nothing is left to translate (only marks, numbers, punctuation and spaces) */
(function (root, factory) {
  const G = typeof module === 'object' && module.exports ? require('./glossary.js') : (root.SlopTranslate || {}).glossary;
  const api = factory(G);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTranslate = root.SlopTranslate || {}).protect = api;
})(typeof window !== 'undefined' ? window : globalThis, function (G) {
  'use strict';
  // the patterns, in the order they are taken: tags first, so a link inside a tag stays part of the tag
  const RULES = [
    ['tag', /<\/?[A-Za-z][^<>]{0,200}>|<\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}>|\{\\[^{}]{1,80}\}/g],
    ['keep', /`[^`\n]{1,200}`/g],
    ['keep', /\b(?:https?:\/\/|www\.)[^\s<>"'⟦⟧]+[^\s<>"'⟦⟧.,;:!?)\]]|[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+/g],
    ['keep', /\{\{?[\w.-]{1,40}\}?\}|%(?:\d+\$)?[sdif@]|\$\{[\w.]{1,40}\}/g],
  ];
  const MARK = (n) => '⟦' + n + '⟧';
  function tagKind(s) {
    if (/^<\//.test(s)) return 'close';
    if (/^<\d/.test(s) || /\/>$/.test(s) || /^\{\\/.test(s) || /^<br\b/i.test(s)) return 'tag';
    return 'open';
  }
  function mask(text, glossary) {
    let s = String(text == null ? '' : text);
    const slots = [];
    const put = (kind, orig, out) => { slots.push({ kind, orig, out: out == null ? orig : out }); return MARK(slots.length - 1); };
    // a mark already in the text (rare) is kept as text: it is masked first, so it cannot be mistaken for one of ours
    s = s.replace(/⟦\s*\d+\s*⟧/g, (m) => put('keep', m));
    for (const [kind, re] of RULES) s = s.replace(re, (m) => put(kind === 'tag' ? tagKind(m) : kind, m));
    if (glossary && glossary.length && G) {
      const hits = G.find(s, glossary);
      let out = '', at = 0;
      for (const h of hits) { out += s.slice(at, h.at) + put(h.term.to ? 'term' : 'keep', h.text, G.output(h.term, h.text)); at = h.end; }
      s = out + s.slice(at);
    }
    return { text: s, slots };
  }
  function unmask(text, slots) {
    let s = String(text == null ? '' : text);
    if (!slots || !slots.length) return { text: s, lost: 0 };
    const used = new Set();
    // ⟦3⟧, also with spaces inside, or with one bracket turned into a plain one by the engine (⟦3] or [3⟧)
    s = s.replace(/⟦\s*(\d+)\s*[⟧\]］]|[[［]\s*(\d+)\s*⟧/g, (m, a, b) => {
      const i = +(a || b), slot = slots[i];
      if (!slot || used.has(i)) return m;
      used.add(i);
      return slot.out;
    });
    let lost = 0, head = '', tail = '';
    slots.forEach((slot, i) => {
      if (used.has(i)) return;
      lost++;
      if (slot.kind === 'open') head += slot.orig;
      else if (slot.kind === 'close') tail += slot.orig;
      else tail += (tail || /\s$/.test(s) || !s ? '' : ' ') + slot.out;
    });
    return { text: head + s + tail, lost };
  }
  const onlyMarks = (text) => !/\p{L}/u.test(String(text || '').replace(/⟦\s*\d+\s*⟧/g, ''));
  return { mask, unmask, onlyMarks, MARK };
});
