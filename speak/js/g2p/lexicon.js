/* Slop Speak: English words to the phonemes the voice model was trained on, from the misaki pronunciation dictionaries
 * (hexgrad/misaki on Hugging Face, Apache-2.0: us_gold/us_silver for American voices, gb_gold/gb_silver for British ones),
 * downloaded with the model (aitools/tts-models.js). The lookup follows misaki's own (misaki/en.py): the gold dictionary,
 * then the silver one, a word's capitalised or lower-case form, -s, -ed and -ing on a known stem, the article and "the"
 * before a vowel, a word in capitals spelled letter by letter; what no dictionary has goes to the letter rules (rules.js).
 * Pure, Node-tested (tests/node/speak-g2p.test.mjs). Classic script (SlopSpeakG2P.lexicon); also a CommonJS module.
 *   create({ gold, silver, british }) → { word(w, ctx) → phonemes | null, known(w) }
 *     ctx: { prev (the word before, lower case), end (no word follows in this phrase), nextVowel (the next word starts
 *     with a vowel sound), article (a capital A that starts a sentence: the article, not the letter) } */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopSpeakG2P = root.SlopSpeakG2P || {}).lexicon = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const PRIMARY = 'ˈ', SECONDARY = 'ˌ', STRESSES = PRIMARY + SECONDARY;
  const VOWELS = 'AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ';
  const US_TAUS = 'AIOWYiuæɑəɛɪɹʊʌ';
  // the word before, when it tells which reading of a heteronym is meant ("I have read", "to record", "the record")
  const AFTER_HAVE = /^(has|have|had|having|was|were|been|be|being|is|are|i've|you've|we've|they've|he's|she's|it's|got|get|gets)$/;
  const AFTER_TO = /^(to|will|would|can|could|should|shall|might|may|must|i'll|you'll|we'll|they'll|he'll|she'll|don't|doesn't|didn't|won't|can't|let's|please)$/;
  const AFTER_THE = /^(a|an|the|this|that|these|those|my|your|his|her|its|our|their|every|each|no|some|any)$/;

  const capitalise = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  const isVowel = (c) => VOWELS.includes(c);
  /** The first sound of a pronunciation, stress marks skipped: is it a vowel? */
  const startsVowel = (ps) => { for (const c of ps || '') { if (STRESSES.includes(c)) continue; return isVowel(c); } return false; };

  /** misaki's apply_stress for the cases used here: -1 makes the primary stress secondary, 0 adds a secondary stress to an
   *  unstressed word, 2 makes it primary. */
  function stress(ps, level) {
    if (ps == null) return ps;
    const has = [...STRESSES].some((s) => ps.includes(s));
    if (level === -1 || (level === 0 && ps.includes(PRIMARY))) return ps.split(SECONDARY).join('').split(PRIMARY).join(SECONDARY);
    if (level >= 1 && !ps.includes(PRIMARY) && ps.includes(SECONDARY)) return ps.split(SECONDARY).join(PRIMARY);
    if (!has && [...ps].some(isVowel)) {
      const i = [...ps].findIndex(isVowel), chars = [...ps];
      chars.splice(i, 0, level >= 1 ? PRIMARY : SECONDARY);
      return chars.join('');
    }
    return ps;
  }

  function create(o) {
    const gold = o.gold || {}, silver = o.silver || {}, british = !!o.british;
    /** An entry in one dictionary: the word, its capitalised form for a lower-case word, its lower case for a capitalised one
     *  (misaki's grow_dictionary, done at lookup time instead of copying 90 000 entries). */
    function entry(d, w) {
      if (Object.prototype.hasOwnProperty.call(d, w)) return d[w];
      if (w.length < 2) return undefined;
      const lo = w.toLowerCase();
      if (w === lo && capitalise(w) !== w && Object.prototype.hasOwnProperty.call(d, capitalise(w))) return d[capitalise(w)];
      if (w === capitalise(w) && w !== lo && Object.prototype.hasOwnProperty.call(d, lo)) return d[lo];
      return undefined;
    }
    /** One reading of an entry: a heteronym is { DEFAULT, VERB, NOUN, VBD, VBN, ..., None (the last word of a phrase) }. */
    function reading(e, ctx) {
      if (e == null || typeof e === 'string') return e;
      const prev = (ctx && ctx.prev) || '';
      if (ctx && ctx.end && e.None) return e.None;
      if (AFTER_HAVE.test(prev)) { for (const k of ['VBN', 'VBD']) if (e[k]) return e[k]; }
      if (AFTER_TO.test(prev)) return e.VERB || e.VB || e.DEFAULT;   // the base form: "to read" is not "have read"
      if (AFTER_THE.test(prev)) { for (const k of ['NOUN', 'NN', 'ADJ']) if (e[k]) return e[k]; }
      return e.DEFAULT;
    }
    function look(w, ctx) {
      let e = entry(gold, w);
      if (e === undefined) e = entry(silver, w);
      return e === undefined ? null : reading(e, ctx) || null;
    }
    const known = (w) => entry(gold, w) !== undefined || entry(silver, w) !== undefined || (w === w.toUpperCase() && entry(gold, w.toLowerCase()) !== undefined);

    /** A word in capitals (or any short word nobody has) spelled: each letter's name, the stress on the last. */
    function spell(w) {
      const ps = [...w].filter((c) => /[A-Za-z]/.test(c)).map((c) => look(c.toUpperCase()));
      if (!ps.length || ps.some((p) => !p)) return null;
      const all = stress(ps.join(''), 0), at = all.lastIndexOf(SECONDARY);
      return at < 0 ? all : all.slice(0, at) + PRIMARY + all.slice(at + 1);
    }
    const s = (st) => (!st ? null : 'ptkfθ'.includes(st.slice(-1)) ? st + 's' : 'szʃʒʧʤ'.includes(st.slice(-1)) ? st + (british ? 'ɪ' : 'ᵻ') + 'z' : st + 'z');
    function ed(st) {
      if (!st) return null;
      const last = st.slice(-1);
      if ('pkfθʃsʧ'.includes(last)) return st + 't';
      if (last === 'd') return st + (british ? 'ɪ' : 'ᵻ') + 'd';
      if (last !== 't') return st + 'd';
      if (british || st.length < 2) return st + 'ɪd';
      return US_TAUS.includes(st.slice(-2, -1)) ? st.slice(0, -1) + 'ɾᵻd' : st + 'ᵻd';
    }
    function ing(st) {
      if (!st) return null;
      if (british && 'əː'.includes(st.slice(-1))) return null;
      if (!british && st.length > 1 && st.slice(-1) === 't' && US_TAUS.includes(st.slice(-2, -1))) return st.slice(0, -1) + 'ɾɪŋ';
      return st + 'ɪŋ';
    }
    /** -s, -'s, -es, -ies, -ed, -ing on a stem the dictionaries know (misaki's stem_s, stem_ed, stem_ing). */
    function stems(w, ctx) {
      const lo = w.toLowerCase();
      if (lo.length >= 3 && lo.endsWith('s')) {
        if (!lo.endsWith('ss') && known(w.slice(0, -1))) return s(look(w.slice(0, -1), ctx));
        if ((lo.endsWith("'s") || (lo.length > 4 && lo.endsWith('es') && !lo.endsWith('ies'))) && known(w.slice(0, -2))) return s(look(w.slice(0, -2), ctx));
        if (lo.length > 4 && lo.endsWith('ies') && known(w.slice(0, -3) + 'y')) return s(look(w.slice(0, -3) + 'y', ctx));
      }
      if (lo.length >= 4 && lo.endsWith('d')) {
        if (!lo.endsWith('dd') && known(w.slice(0, -1))) return ed(look(w.slice(0, -1), ctx));
        if (lo.length > 4 && lo.endsWith('ed') && !lo.endsWith('eed') && known(w.slice(0, -2))) return ed(look(w.slice(0, -2), ctx));
      }
      if (lo.length >= 5 && lo.endsWith('ing')) {
        const base = w.slice(0, -3);
        if (lo.length > 5 && known(base)) return ing(look(base, ctx));
        if (known(base + 'e')) return ing(look(base + 'e', ctx));
        if (lo.length > 5 && /([bcdgklmnprstvxz])\1ing$|cking$/.test(lo) && known(w.slice(0, -4))) return ing(look(w.slice(0, -4), ctx));
      }
      return null;
    }
    /** The small words misaki reads by their place: the article, "the" and "to" before a vowel, "I". */
    function special(w, ctx) {
      const next = !ctx || ctx.end ? null : !!ctx.nextVowel;
      if (w === 'a' || (w === 'A' && ctx && ctx.article)) return 'ɐ';
      if (w === 'an' || w === 'An') return 'ɐn';
      if (w === 'I') return SECONDARY + 'I';
      if (w === 'the' || w === 'The') return next == null ? look('the') : next ? 'ði' : 'ðə';
      if (w === 'to' || w === 'To') return next == null ? look('to') : next ? 'tʊ' : 'tə';
      if (w === 'in' || w === 'In') return (next == null ? PRIMARY : '') + 'ɪn';
      return null;
    }

    function word(w, ctx) {
      w = String(w || '').replace(/[’‘]/g, "'");
      if (!w) return null;
      const sp = special(w, ctx);
      if (sp) return sp;
      let ps = look(w, ctx);
      if (ps) return ps;
      if (w.length > 1 && w === w.toUpperCase() && /[A-Z]/.test(w)) {   // NASA, BBC: the word if it is one, else its letters
        ps = look(w.toLowerCase(), ctx);
        if (ps && w.length > 3) return ps;
        return spell(w) || ps;
      }
      ps = stems(w, ctx);
      if (ps) return ps;
      if (/^[A-Za-z]+'[A-Za-z]+$/.test(w)) { const [a, b] = w.split("'"); const pa = look(a, ctx), pb = look("'" + b); if (pa && pb) return pa + pb; }
      return null;
    }
    return { word, known, spell, startsVowel };
  }

  return { create, stress, startsVowel, VOWELS, PRIMARY, SECONDARY };
});
