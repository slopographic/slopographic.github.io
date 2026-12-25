/* Slop Text: keyword density. Pure; reads the words of core/count.js (count.words: [{ w, i }]) and the common words of
 * core/stopwords.js.
 *   norm(word, { locale, lang }) → the word as it is counted: lower case, curly apostrophes straight, French l' and d'
 *                                  taken off (l'homme counts as homme)
 *   density(words, text, { n, common, locale, lang, top }) → { total, unique, lang, rows: [{ term, count, pct }] }
 *     n        1 for words, 2 or 3 for phrases of that many words in a row (never across a full stop, a line break or
 *              brackets: those end a phrase)
 *     common   true leaves out the common words of the text's language (a phrase that starts or ends with one)
 *     lang     the language of those words; detected from the text when not given (stopwords.detect)
 *     total    every word of the text (the share is count / total, as keyword tools give it)
 *     unique   the different words (numbers left out); rows: the most frequent first, ties by the term, at most top
 *     Numbers on their own are not keywords. A phrase is listed when it is used at least twice. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else (root.SlopText = root.SlopText || {}).keywords = factory(root.SlopText.stopwords, root.Intl);
})(typeof window !== 'undefined' ? window : globalThis, function (SW, I) {
  'use strict';
  const NUMBER = /^[\p{N}.,:\-\u2010\u2011]+$/u;
  const ELISION = /^(?:l|d|qu|n|s|j|c|m|t|jusqu|lorsqu|puisqu)'(?=\p{L})/u;
  const BREAK = /[.!?;:。！？؟।()[\]{}"“”«»\n]/;
  function norm(w, { locale, lang } = {}) {
    let s;
    try { s = String(w).toLocaleLowerCase(locale || undefined); } catch (e) { s = String(w).toLowerCase(); }
    s = s.replace(/[’ʼ]/g, '\'');
    return lang === 'fr' ? s.replace(ELISION, '') : s;
  }
  let coll = null, collLoc = null;
  function compare(locale) {
    if (!coll || collLoc !== locale) { try { coll = new I.Collator(locale || undefined, { numeric: true }); } catch (e) { coll = new I.Collator(undefined, { numeric: true }); } collLoc = locale; }
    return coll.compare;
  }

  function density(words, text, { n = 1, common = true, locale, lang, top = 100 } = {}) {
    const total = words.length, src = String(text || '');
    const low = words.map((x) => norm(x.w, { locale }));
    const language = lang === undefined ? (SW ? SW.detect(low) : null) : lang;
    const terms = language === 'fr' ? words.map((x) => norm(x.w, { locale, lang: 'fr' })) : low;
    const stop = common && SW && language ? SW.list(language) : null;
    const isStop = (w) => !!stop && stop.has(w);
    const counts = new Map(), seen = new Set();
    for (const w of terms) if (!NUMBER.test(w)) seen.add(w);
    // the start of each run of words with no phrase break between them
    const brk = words.map((x, k) => k === 0 || BREAK.test(src.slice(words[k - 1].i + words[k - 1].w.length, x.i)));
    for (let k = 0; k + n <= total; k++) {
      let ok = true;
      for (let j = 1; j < n && ok; j++) if (brk[k + j]) ok = false;
      if (!ok) continue;
      const part = terms.slice(k, k + n);
      if (part.some((w) => !w || NUMBER.test(w))) continue;
      if (isStop(part[0]) || isStop(part[n - 1])) continue;
      const term = part.join(' ');
      counts.set(term, (counts.get(term) || 0) + 1);
    }
    const cmp = compare(locale);
    const rows = [...counts].filter(([, c]) => n === 1 || c >= 2)
      .sort((a, b) => b[1] - a[1] || cmp(a[0], b[0]))
      .slice(0, top)
      .map(([term, count]) => ({ term, count, pct: total ? (100 * count) / total : 0 }));
    return { total, unique: seen.size, lang: language || null, rows };
  }
  return { norm, density };
});
