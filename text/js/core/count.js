/* Slop Text: the counts. Pure. Script-aware: with Intl.Segmenter (Chrome, Edge, Safari, Firefox 125+) characters are what a
 * person sees (an emoji with a skin tone, é written as e and an accent: one each), words come from the browser's own
 * dictionaries (Chinese and Japanese, written without spaces, and Thai), and sentences end where each script ends them
 * (. ! ? 。 ！ ？ ؟ ।). Without it a fallback does the same by regular expressions: each Chinese or Japanese character is
 * a word, as word processors count them.
 *   stats(text, { locale, read, speak, list }) → { chars, charsNoSpace, words, sentences, paragraphs, lines, readSec, speakSec }
 *     read and speak are words per minute (READ_WPM, SPEAK_WPM by default); list: the text's words(), when already made
 *   graphemes(text, locale)              the characters a person sees
 *   words(text, locale) → [{ w, i }]     each word and where it starts; hyphenated words (well-known) are one word
 *   sentences(text, locale), paragraphs(text), lines(text)
 *   duration(sec) → { m, s }             whole minutes and seconds, rounded to the second
 * Paragraphs: blocks between empty lines; a text with no empty line counts each line that holds text (a paste from a word
 * processor puts one line break between paragraphs). Lines: every line, a last line break not counted (as wc -l counts).
 * In Node the factory takes Intl (a test passes one without Segmenter to check the fallback); a page passes its own. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else (root.SlopText = root.SlopText || {}).count = factory(root.Intl);
})(typeof window !== 'undefined' ? window : globalThis, function (I) {
  'use strict';
  const READ_WPM = 238, SPEAK_WPM = 150;   // silent reading (Brysbaert 2019) and a talk's pace
  const segs = new Map();
  /** A cached Intl.Segmenter of one kind, or null where the browser has none. */
  function segmenter(kind, locale) {
    if (!I || typeof I.Segmenter !== 'function') return null;   // compat-ok: Firefox before 125 has no Segmenter; the callers fall back to regular expressions
    const key = kind + '|' + (locale || '');
    if (!segs.has(key)) { try { segs.set(key, new I.Segmenter(locale || undefined, { granularity: kind })); } catch (e) { segs.set(key, new I.Segmenter(undefined, { granularity: kind })); } }
    return segs.get(key);
  }
  // Chinese characters, kana and the marks written with them: one word each in the fallback
  const CJ = '\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}\\u30FC\\u3005\\u3006';
  const L = `(?:(?![${CJ}])[\\p{L}\\p{M}\\p{N}_])`;
  const WORD_RE = new RegExp(`\\p{N}+(?:[.,:]\\p{N}+)+|[${CJ}]|${L}+(?:['’.\\-\u2010\u2011]${L}+)*`, 'gu');
  const HAS_WORD = /[\p{L}\p{N}]/u;
  const JOIN = /^[-\u2010\u2011]$/;   // a hyphen with a word right before and after it joins them

  function graphemes(text, locale) {
    const s = String(text || '');
    if (!s) return 0;
    const g = segmenter('grapheme', locale);
    if (g) { let n = 0; for (const seg of g.segment(s)) if (seg) n++; return n; }
    // the fallback: code points, less the marks, variation selectors and joined emoji that ride on the one before
    return Array.from(s.replace(/\r\n/g, '\n').replace(/\u200d\P{M}|[\p{M}\p{Emoji_Modifier}\ufe00-\ufe0f]/gu, '')).length;
  }

  function words(text, locale) {
    const s = String(text || ''), out = [];
    const g = segmenter('word', locale);
    if (!g) { for (const m of s.matchAll(WORD_RE)) out.push({ w: m[0], i: m.index }); return out; }
    let hyphen = '';   // a hyphen right after the last word: the next word joins it
    for (const x of g.segment(s)) {
      const last = out[out.length - 1];
      if (x.isWordLike) {
        if (hyphen && last) last.w += hyphen + x.segment; else out.push({ w: x.segment, i: x.index });
        hyphen = '';
      } else hyphen = JOIN.test(x.segment) && last && last.i + last.w.length === x.index ? x.segment : '';
    }
    return out;
  }

  // a full stop after these ends no sentence (Mr. Smith, t.ex. here)
  const ABBR = /(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|e\.g|i\.e|cf|approx|[Ff]ig|t\.ex|bl\.a|d\.v\.s|m\.m|z\.B|bzw|ggf|usw|Mme|Sra?|Dra?|p\.ej)\.\s*$/;
  // the fallback's sentences: up to a stop that a space, a line break or the end follows (e.g. and 3.5 go on)
  const END_RE = /(?:[^.!?。！？؟।…‽\n]|[.!?…‽](?=[^\s"'”’»)\]]))+(?:[.!?。！？؟।…‽]+["'”’»)\]]*|\n|$)/gu;
  function sentences(text, locale) {
    const s = String(text || '');
    const g = segmenter('sentence', locale), parts = [];
    if (g) for (const x of g.segment(s)) parts.push(x.segment);
    else for (const m of s.matchAll(END_RE)) parts.push(m[0]);
    let n = 0, carry = '';
    for (let i = 0; i < parts.length; i++) {
      const p = carry + parts[i];
      if (ABBR.test(p) && i < parts.length - 1 && !/\n\s*$/.test(p)) { carry = p; continue; }
      carry = '';
      if (HAS_WORD.test(p)) n++;
    }
    if (carry && HAS_WORD.test(carry)) n++;
    return n;
  }

  const BLANK = /\n[ \t\u00a0\u3000]*\n/;
  function paragraphs(text) {
    const s = String(text || '').replace(/\r\n?/g, '\n');
    if (!s.trim()) return 0;
    const parts = BLANK.test(s) ? s.split(/\n(?:[ \t\u00a0\u3000]*\n)+/) : s.split('\n');
    return parts.filter((p) => p.trim()).length;
  }

  function lines(text) {
    const s = String(text || '');
    if (!s) return 0;
    const n = s.split(/\r\n|\r|\n|\u2028|\u2029/).length;
    return /(?:\r\n|\r|\n|\u2028|\u2029)$/.test(s) ? n - 1 : n;
  }

  /** The whitespace a person sees as characters: spaces, tabs and line breaks (a \r\n is one). */
  const spaces = (s) => (s.match(/\r\n|\s/gu) || []).length;

  function duration(sec) {
    const t = Math.max(0, Math.round(sec || 0));
    return { m: Math.floor(t / 60), s: t % 60 };
  }

  function stats(text, { locale, read = READ_WPM, speak = SPEAK_WPM, list = null } = {}) {
    const s = String(text || '');
    const chars = graphemes(s, locale), w = (list || words(s, locale)).length;
    const per = (wpm) => (w && wpm > 0 ? (w / wpm) * 60 : 0);
    return { chars, charsNoSpace: Math.max(0, chars - spaces(s)), words: w, sentences: sentences(s, locale), paragraphs: paragraphs(s),
      lines: lines(s), readSec: per(read), speakSec: per(speak) };
  }

  return { READ_WPM, SPEAK_WPM, segmenter, graphemes, words, sentences, paragraphs, lines, duration, stats, WORD_RE };
});
