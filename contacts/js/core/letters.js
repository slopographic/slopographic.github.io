/* Slop Contacts: the letter headers of the list, in the page's language. A name goes under its first letter in any
 * script (Иван under И, 佐藤 under 佐), upper-cased the way the language does it. An accent is dropped only where the
 * language reads the letter as the plain one (Émile under E in English); where it is a letter of its own it keeps its
 * header (Åsa under Å in Swedish, after Z). The headers are sorted the way the language sorts, with # (no letter) last.
 * Classic script, no DOM. Adds SlopContacts.letters. */
(function () {
  'use strict';
  const SC = (window.SlopContacts = window.SlopContacts || {});
  const collators = new Map();
  /** A base-letter collator for lang (é = e), and the full one used to sort the headers; English when lang is unknown. */
  function collator(lang, base) {
    const k = lang + (base ? ':base' : '');
    if (!collators.has(k)) {
      let c;
      try { c = new Intl.Collator(lang, base ? { sensitivity: 'base' } : undefined); } catch (e) { c = new Intl.Collator('en', base ? { sensitivity: 'base' } : undefined); }
      collators.set(k, c);
    }
    return collators.get(k);
  }
  /** The first grapheme of s: a letter with its combining marks, or one emoji. */
  function firstGrapheme(s) {
    if (typeof Intl.Segmenter === 'function') {   // compat-ok: feature-detected, the code point below is the fallback
      for (const part of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)) return part.segment;
      return '';
    }
    const m = /^.[̀-ͯ]*/su.exec(s);
    return m ? m[0] : '';
  }
  const upper = (s, lang) => { try { return s.toLocaleUpperCase(lang); } catch (e) { return s.toUpperCase(); } };

  /** The heading of a name in lang: its first letter, upper-cased, or # when the name does not start with a letter. */
  function letterOf(name, lang = 'en') {
    const g = firstGrapheme(String(name || '').trim().normalize('NFC'));
    if (!/^\p{L}/u.test(g)) return '#';
    const ch = upper(g, lang);
    const plain = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
    return plain && plain !== ch && collator(lang, true).compare(plain, ch) === 0 ? plain : ch;
  }
  /** The contacts in letter sections ([header, contacts] pairs; each keeps the list's order), sorted in lang, # last. */
  function sectionsOf(list, lang = 'en', nameOf = (c) => c.fn) {
    const map = new Map();
    for (const c of list) { const k = letterOf(nameOf(c), lang); if (!map.has(k)) map.set(k, []); map.get(k).push(c); }
    const cmp = collator(lang, false).compare;
    return [...map.entries()].sort(([a], [b]) => (a === b ? 0 : a === '#' ? 1 : b === '#' ? -1 : cmp(a, b)));
  }

  SC.letters = { letterOf, sectionsOf };
})();
