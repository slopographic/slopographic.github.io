/* Slop Text: the case converter. Pure; every script with capitals (Latin, Greek, Cyrillic, Armenian…), the others left as
 * they are. A locale makes the language's own rules apply (Turkish i → İ, German ß → SS).
 *   CASES                               the ids in the panel's order
 *   convert(id, text, { locale, lang }) → text
 *     upper, lower                      every letter
 *     title                             Each Word Capitalised; in English (lang 'en') the small words (a, of, the, and…)
 *                                       stay small unless they start or end a line, a sentence or a part after a colon
 *     sentence                          lower case, then a capital at the start of each sentence and line (English: I)
 *     camel, pascal, snake, kebab, constant   each line becomes one name made of its words: fooBar, FooBar, foo_bar,
 *                                       foo-bar, FOO_BAR (words are split at spaces and marks, and at fooBar humps) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopText = root.SlopText || {}).cases = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const CASES = ['upper', 'lower', 'title', 'sentence', 'camel', 'pascal', 'snake', 'kebab', 'constant'];
  const up = (s, loc) => { try { return s.toLocaleUpperCase(loc || undefined); } catch (e) { return s.toUpperCase(); } };
  const down = (s, loc) => { try { return s.toLocaleLowerCase(loc || undefined); } catch (e) { return s.toLowerCase(); } };
  /** The first letter in capitals, the rest small (a word that starts with a mark or a digit keeps it). */
  function cap(w, loc) {
    const m = /\p{L}/u.exec(w);
    if (!m) return w;
    const at = m.index, ch = String.fromCodePoint(w.codePointAt(at)), next = at + ch.length;
    return w.slice(0, at) + up(ch, loc) + down(w.slice(next), loc);
  }
  const WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu;
  const SMALL = new Set(('a an and as at but by en for from if in into nor of off on onto or per so the to up via vs yet with').split(' ')); // i18n-ignore: English small words
  const BOUND = /[.!?:;—–\n。！？؟]/;   // between two words: the second starts a part of the text, the first ends one

  function title(text, { locale, lang } = {}) {
    const s = String(text), list = [...s.matchAll(WORD)], out = [];
    let last = 0;
    list.forEach((m, k) => {
      const w = m[0], prev = list[k - 1], next = list[k + 1];
      const first = !prev || BOUND.test(s.slice(prev.index + prev[0].length, m.index));
      const end = !next || BOUND.test(s.slice(m.index + w.length, next.index));
      const small = lang === 'en' && !first && !end && SMALL.has(down(w, 'en'));
      out.push(s.slice(last, m.index), small ? down(w, locale) : cap(w, locale));
      last = m.index + w.length;
    });
    out.push(s.slice(last));
    return out.join('');
  }

  function sentence(text, { locale, lang } = {}) {
    let s = down(String(text), locale);
    // a capital at the start, after a sentence's end and at the start of each line
    s = s.replace(/(^|(?<!(?:^|[\s(])(?:e\.g|i\.e|vs|mr|mrs|ms|dr|prof|st|cf|approx|fig|t\.ex|bl\.a|d\.v\.s|z\.b|bzw|ca))[.!?。！？؟…]\s+|\n[^\S\n]*)([^\p{L}\n]*)(\p{L})/gu,
      (m, a, b, c) => a + b + up(c, locale));   // not after e.g., Mr. and the like
    // English "i" on its own (i, i'm, i've), not the i of i.e.
    if (lang === 'en') s = s.replace(/(^|[^\p{L}\p{N}'’.])i(?=$|[\s,;:!?'’)\]"”]|\.(?!\p{L}))/gu, (m, a) => a + 'I');
    return s;
  }

  /** A line's words for a code name: apostrophes inside words dropped, split at everything else and at humps. */
  const HUMP = /\p{Lu}+(?![\p{Ll}\p{M}])\p{N}*|\p{Lu}?[\p{Ll}\p{M}\p{N}]+|\p{Lu}+|\p{N}+|[\p{Lo}\p{Lm}\p{Lt}\p{M}\p{N}]+/gu;
  function parts(line) {
    const out = [];
    for (const run of line.replace(/(\p{L})['’](\p{L})/gu, '$1$2').match(/[\p{L}\p{M}\p{N}]+/gu) || []) out.push(...(run.match(HUMP) || [run]));
    return out;
  }
  function named(id, text, loc) {
    return String(text).split(/(\r\n|\r|\n)/).map((line, k) => {
      if (k % 2) return line;   // a line break, kept as it was
      const lead = (/^\s*/.exec(line) || [''])[0], w = parts(line);
      if (!w.length) return line;
      let name;
      if (id === 'camel') name = w.map((x, i) => (i ? cap(x, loc) : down(x, loc))).join('');
      else if (id === 'pascal') name = w.map((x) => cap(x, loc)).join('');
      else if (id === 'snake') name = w.map((x) => down(x, loc)).join('_');
      else if (id === 'kebab') name = w.map((x) => down(x, loc)).join('-');
      else name = w.map((x) => up(x, loc)).join('_');
      return lead + name;
    }).join('');
  }

  function convert(id, text, { locale, lang } = {}) {
    const s = String(text == null ? '' : text);
    if (id === 'upper') return up(s, locale);
    if (id === 'lower') return down(s, locale);
    if (id === 'title') return title(s, { locale, lang });
    if (id === 'sentence') return sentence(s, { locale, lang });
    if (CASES.includes(id)) return named(id, s, locale);
    throw new Error('No case called ' + id);
  }
  return { CASES, convert, parts };
});
