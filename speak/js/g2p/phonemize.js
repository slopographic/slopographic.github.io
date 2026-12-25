/* Slop Speak: English text to the voice model's input. The text is made speakable (normalize.js), split into words and
 * punctuation, each word read from the dictionaries (lexicon.js, right to left so "the" knows whether a vowel follows) or
 * guessed (rules.js), and the phonemes become the model's token ids (Kokoro's vocabulary, its tokenizer.json). The model
 * reads at most 510 tokens at a time, so a longer phrase is cut at a pause. Pure, Node-tested (tests/node/speak-g2p.test.mjs).
 * Classic script (SlopSpeakG2P.phonemize; load normalize.js, lexicon.js and rules.js first); also a CommonJS module.
 *   create({ gold, silver, british }) → { phonemes(text), ids(phonemes), chunks(text) → [{ phonemes, ids }], coverage(text) }
 *   VOCAB, MAX */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const G = root.SlopSpeakG2P || {};
  const api = factory(G.normalize || (node && require('./normalize.js')), G.lexicon || (node && require('./lexicon.js')), G.rules || (node && require('./rules.js')));
  if (node) module.exports = api;
  else (root.SlopSpeakG2P = root.SlopSpeakG2P || {}).phonemize = api;
})(typeof self !== 'undefined' ? self : globalThis, function (N, L, R) {
  'use strict';
  /** Kokoro-82M v1.0's symbols and their ids (onnx-community/Kokoro-82M-v1.0-ONNX, tokenizer.json). 0 ($) pads both ends. */
  const VOCAB = {"$":0,";":1,":":2,",":3,".":4,"!":5,"?":6,"—":9,"…":10,"\"":11,"(":12,")":13,"“":14,"”":15," ":16,"̃":17,"ʣ":18,"ʥ":19,"ʦ":20,"ʨ":21,"ᵝ":22,"ꭧ":23,"A":24,"I":25,"O":31,"Q":33,"S":35,"T":36,"W":39,"Y":41,"ᵊ":42,"a":43,"b":44,"c":45,"d":46,"e":47,"f":48,"h":50,"i":51,"j":52,"k":53,"l":54,"m":55,"n":56,"o":57,"p":58,"q":59,"r":60,"s":61,"t":62,"u":63,"v":64,"w":65,"x":66,"y":67,"z":68,"ɑ":69,"ɐ":70,"ɒ":71,"æ":72,"β":75,"ɔ":76,"ɕ":77,"ç":78,"ɖ":80,"ð":81,"ʤ":82,"ə":83,"ɚ":85,"ɛ":86,"ɜ":87,"ɟ":90,"ɡ":92,"ɥ":99,"ɨ":101,"ɪ":102,"ʝ":103,"ɯ":110,"ɰ":111,"ŋ":112,"ɳ":113,"ɲ":114,"ɴ":115,"ø":116,"ɸ":118,"θ":119,"œ":120,"ɹ":123,"ɾ":125,"ɻ":126,"ʁ":128,"ɽ":129,"ʂ":130,"ʃ":131,"ʈ":132,"ʧ":133,"ʊ":135,"ʋ":136,"ʌ":138,"ɣ":139,"ɤ":140,"χ":142,"ʎ":143,"ʒ":147,"ʔ":148,"ˈ":156,"ˌ":157,"ː":158,"ʰ":162,"ʲ":164,"↓":169,"→":171,"↗":172,"↘":173,"ᵻ":177};   // i18n-ignore: phoneme symbols
  const MAX = 510;
  const CLOSE = '.,!?;:…)”"', OPEN = '(“';
  const PUNCT = { '–': '—', '―': '—', '[': '(', ']': ')', '{': '(', '}': ')', '«': '“', '»': '”', '„': '“', '‟': '“' };
  // a word (letters, inner apostrophes and hyphens), a mark the model knows, a dash between spaces, or anything else
  const TOKEN = /[A-Za-zÀ-ɏ]+(?:['’][A-Za-zÀ-ɏ]+)*(?:-[A-Za-zÀ-ɏ]+(?:['’][A-Za-zÀ-ɏ]+)*)*|[.,!?;:…—–―()[\]{}"“”«»„‟]|\s-+\s|\s+|./gu;
  const plain = (w) => w.normalize('NFD').replace(/[̀-ͯ]/g, '');

  function create(o) {
    const lex = L.create(o), british = !!o.british;
    /** A word's phonemes and whether a dictionary had it. */
    function read(w, ctx) {
      let ps = lex.word(w, ctx);
      if (!ps && plain(w) !== w) ps = lex.word(plain(w), ctx);
      if (ps) return { ps, known: true };
      if (w.includes('-')) {   // a compound nobody listed: its parts
        const parts = w.split('-').filter(Boolean).map((p) => read(p, { prev: '', end: false, nextVowel: false }));
        return { ps: parts.map((p) => p.ps).join(' '), known: parts.every((p) => p.known) };
      }
      return { ps: R.guess(plain(w), { british }), known: false };
    }
    /** [{ word } | { mark } | { space }] for a text already in words (normalize.expand). */
    function tokens(text) {
      const out = [];
      for (const m of String(text).matchAll(TOKEN)) {
        const s = m[0];
        if (/^\s+$/.test(s)) out.push({ space: true });
        else if (/^\s-+\s$/.test(s)) out.push({ mark: '—' });
        else if (/^[A-Za-zÀ-ɏ]/.test(s)) out.push({ word: s.replace(/’/g, "'") });
        else if (s.length === 1 && (PUNCT[s] || VOCAB[s] !== undefined) && s !== ' ') out.push({ mark: PUNCT[s] || s });
        else if (s === '-' || s === '\n') out.push({ space: true });
      }
      return out;
    }
    function analyse(text) {
      const toks = tokens(N.expand(text)), words = [];
      toks.forEach((tk, i) => { if (tk.word) words.push(i); });
      let known = 0;
      for (let k = words.length - 1; k >= 0; k--) {
        const i = words[k], w = toks[i].word;
        let j = i + 1;
        while (j < toks.length && toks[j].space) j++;
        const next = toks[j], end = !next || !!(next.mark && CLOSE.includes(next.mark));
        let p = i - 1;
        while (p >= 0 && toks[p].space) p--;
        const prev = p >= 0 && toks[p].word ? toks[p].word.toLowerCase() : '';
        const first = p < 0 || (toks[p].mark && '.!?'.includes(toks[p].mark));
        const nextWord = next && next.word ? next : null;
        const ctx = { prev, end: end || !nextWord, nextVowel: nextWord ? L.startsVowel(nextWord.ps) : null, article: w === 'A' && first && !!nextWord && /^[a-z]/.test(nextWord.word) };
        const r = read(w, ctx);
        toks[i].ps = r.ps;
        if (r.known) known++;
      }
      return { toks, words: words.length, known };
    }
    function phonemes(text) {
      let out = '';
      for (const tk of analyse(text).toks) {
        if (tk.space) { if (out && !out.endsWith(' ')) out += ' '; }
        else if (tk.word) out += tk.ps;
        else if (CLOSE.includes(tk.mark)) out = out.replace(/ $/, '') + tk.mark;
        else if (OPEN.includes(tk.mark)) out += (out && !out.endsWith(' ') ? ' ' : '') + tk.mark;
        else out = out.replace(/ $/, '') + ' ' + tk.mark + ' ';
      }
      return [...out.replace(/\s+/g, ' ').trim()].filter((c) => VOCAB[c] !== undefined).join('');
    }
    const ids = (ps) => [...ps].map((c) => VOCAB[c]).filter((n) => n !== undefined);
    /** The phrase in pieces of at most MAX tokens, cut after a mark or between words. */
    function chunks(text) {
      const out = [];
      let rest = phonemes(text);
      while ([...rest].length > MAX) {
        const chars = [...rest], head = chars.slice(0, MAX).join('');
        let cut = Math.max(...['.', '!', '?', ';', ':', ',', '—'].map((m) => head.lastIndexOf(m)));
        if (cut < MAX / 3) cut = head.lastIndexOf(' ');
        if (cut < 1) cut = MAX - 1;
        out.push(head.slice(0, cut + 1).trim());
        rest = chars.join('').slice(cut + 1).trim();
      }
      if (rest) out.push(rest);
      return out.map((ps) => ({ phonemes: ps, ids: ids(ps) }));
    }
    /** How much of a text the dictionaries know: { words, known } (a text in another language knows few). */
    function coverage(text) { const a = analyse(text); return { words: a.words, known: a.known }; }
    return { phonemes, ids, chunks, coverage };
  }

  return { create, VOCAB, MAX };
});
