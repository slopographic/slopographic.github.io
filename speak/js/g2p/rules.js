/* Slop Speak: a pronunciation for an English word no dictionary has (a name, a new brand, a typo), from spelling rules:
 * letter groups to sounds (tion, igh, ough, ph, ch, the silent e of "made"), long and short vowels, the stress on the first
 * syllable and the vowels after it weakened. In the phonemes of the misaki dictionaries (lexicon.js): A I O W Y are the
 * diphthongs of "day", "my", "go", "now" and "boy". A guess, so it is the last resort; the dictionaries hold 180 000 words.
 * Pure, Node-tested (tests/node/speak-g2p.test.mjs). Classic script (SlopSpeakG2P.rules); also a CommonJS module.
 *   guess(word, { british }) → phonemes ('' when the word has no letters) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopSpeakG2P = root.SlopSpeakG2P || {}).rules = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const V = 'aeiouy';
  const isV = (c) => !!c && V.includes(c);
  const isC = (c) => !!c && /[a-z]/.test(c) && !isV(c);
  const SOFT = 'eiy';
  const VOICELESS = 'ptkfθsʃʧ';
  const SOUND_VOWELS = 'AIOWYiuæɑɒɔəɛɜɪʊʌᵻ';
  const LONG = { a: 'A', e: 'i', i: 'I', o: 'O', u: 'u', y: 'I' };
  const SHORT = { a: 'æ', e: 'ɛ', i: 'ɪ', o: 'ɑ', u: 'ʌ', y: 'ɪ' };
  // letter groups, longest first: [letters, sound, when(word, at)?]
  const GROUPS = [
    ['tion', 'ʃən'], ['sion', 'ʒən', (w, i) => isV(w[i - 1])], ['sion', 'ʃən'], ['cian', 'ʃən'], ['tial', 'ʃəl'], ['cial', 'ʃəl'],
    ['tious', 'ʃəs'], ['cious', 'ʃəs'], ['ture', 'ʧəɹ'], ['sure', 'ʒəɹ', (w, i) => isV(w[i - 1])], ['ought', 'ɔt'], ['aught', 'ɔt'],
    ['ough', 'O', (w, i) => i + 4 === w.length], ['ough', 'ʌf'], ['eigh', 'A'], ['augh', 'ɔ'], ['igh', 'I'], ['tch', 'ʧ'], ['sch', 'sk'],
    ['air', 'ɛɹ'], ['are', 'ɛɹ', (w, i) => i + 3 === w.length], ['ear', 'ɪɹ', (w, i) => i + 3 === w.length], ['ire', 'Iəɹ', (w, i) => i + 3 === w.length],
    ['ore', 'ɔɹ', (w, i) => i + 3 === w.length], ['ure', 'jʊɹ', (w, i) => i + 3 === w.length], ['eer', 'ɪɹ'], ['oor', 'ɔɹ'], ['our', 'Wəɹ'],
    ['ph', 'f'], ['gh', 'ɡ', (w, i) => i === 0], ['gh', ''], ['ch', 'ʧ'], ['ck', 'k'], ['sh', 'ʃ'], ['th', 'θ'], ['wh', 'w'],
    ['ng', 'ŋ', (w, i) => !SOFT.includes(w[i + 2] || 'x')], ['nk', 'ŋk'], ['qu', 'kw'], ['dg', 'ʤ'],
    ['ee', 'i'], ['ea', 'i'], ['ie', 'I', (w, i) => i + 2 === w.length && w.length <= 4], ['ie', 'i'], ['ei', 'A'], ['ey', 'i', (w, i) => i + 2 === w.length],
    ['ai', 'A'], ['ay', 'A'], ['oa', 'O'], ['oe', 'O', (w, i) => i + 2 === w.length], ['oo', 'u'], ['ou', 'W'],
    ['ow', 'O', (w, i) => i + 2 === w.length], ['ow', 'W'], ['oi', 'Y'], ['oy', 'Y'], ['au', 'ɔ'], ['aw', 'ɔ'], ['ew', 'u'],
    ['ue', 'u', (w, i) => i + 2 === w.length], ['ui', 'u'], ['eu', 'u'],
    ['ar', 'ɑɹ', (w, i) => !isV(w[i + 2])], ['or', 'ɔɹ', (w, i) => !isV(w[i + 2])],
    ['er', 'ɜɹ', (w, i) => !isV(w[i + 2])], ['ir', 'ɜɹ', (w, i) => !isV(w[i + 2])], ['ur', 'ɜɹ', (w, i) => !isV(w[i + 2])],
  ];
  const ONE = { b: 'b', d: 'd', f: 'f', h: 'h', j: 'ʤ', k: 'k', l: 'l', m: 'm', n: 'n', p: 'p', q: 'k', r: 'ɹ', t: 't', v: 'v', w: 'w', z: 'z' };

  /** Is the vowel at i long: the silent e of "made" (one consonant then a final e, or -es / -ed), or the end of the word. */
  function long(w, i) {
    const rest = w.slice(i + 1);
    if (!rest) return w.length <= 3 || w[i] === 'o';
    return /^[bcdfgklmnpstvz]e[sd]?$/.test(rest) && w.length > 3;
  }

  function sounds(w) {
    const out = [];
    let i = 0;
    while (i < w.length) {
      const c = w[i];
      if (c === w[i - 1] && isC(c) && c !== 'c') { i++; continue; }   // a doubled consonant is said once
      const g = GROUPS.find(([l, , when]) => w.startsWith(l, i) && (!when || when(w, i)));
      if (g) { out.push(g[1]); i += g[0].length; continue; }
      if (c === 'e' && i === w.length - 1 && i > 1 && [...w.slice(0, i)].some(isV)) { i++; continue; }   // the silent final e
      if (c === 'e' && i === w.length - 2 && w[i + 1] === 's' && i > 1) {                                  // -es: boxes, makes
        out.push(/(s|x|z|ch|sh|g|c)$/.test(w.slice(0, i)) ? 'ᵻz' : 'z'); i += 2; continue;
      }
      if (c === 'e' && i === w.length - 2 && w[i + 1] === 'd' && i > 1) {                                  // -ed: wanted, jumped, played
        const before = out.join('').slice(-1);
        out.push(/[td]$/.test(w.slice(0, i)) ? 'ᵻd' : VOICELESS.includes(before) ? 't' : 'd'); i += 2; continue;
      }
      if (c === 'l' && w[i + 1] === 'e' && i + 2 === w.length && isC(w[i - 1])) { out.push('əl'); i += 2; continue; }   // table
      if (c === 'y') {
        if (i === 0 || isV(w[i + 1])) out.push('j');
        else if (i === w.length - 1) out.push([...w.slice(0, i)].some(isV) ? 'i' : 'I');
        else out.push('ɪ');
        i++; continue;
      }
      if (isV(c)) { out.push(isC(w[i + 1]) || !w[i + 1] ? (long(w, i) ? LONG[c] : SHORT[c]) : SHORT[c]); i++; continue; }
      if (c === 'c') { out.push(SOFT.includes(w[i + 1] || 'x') ? 's' : 'k'); i += w[i + 1] === 'c' && !SOFT.includes(w[i + 2] || 'x') ? 2 : 1; continue; }
      if (c === 'g') { out.push(SOFT.includes(w[i + 1] || 'x') && i > 0 ? 'ʤ' : 'ɡ'); i++; continue; }
      if (c === 'x') { out.push(i === 0 ? 'z' : 'ks'); i++; continue; }
      if (c === 's') { out.push(isV(w[i - 1]) && isV(w[i + 1]) ? 'z' : i === w.length - 1 && i > 0 && !VOICELESS.includes(out.join('').slice(-1)) ? 'z' : 's'); i++; continue; }
      out.push(ONE[c] || ''); i++;
    }
    return out;
  }

  /** The stress before the first vowel; the short vowels after the stressed syllable weakened to a schwa. */
  function stressed(ps) {
    const chars = [...ps];
    const first = chars.findIndex((c) => SOUND_VOWELS.includes(c));
    if (first < 0) return ps;
    for (let i = first + 1; i < chars.length; i++) if ('æɛʌɑ'.includes(chars[i]) && chars[i + 1] !== 'ɹ') chars[i] = 'ə';
    chars.splice(first, 0, 'ˈ');
    return chars.join('');
  }

  function guess(word, opts) {
    let w = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return '';
    w = w.replace(/^kn/, 'n').replace(/^gn/, 'n').replace(/^wr/, 'r').replace(/^ps/, 's').replace(/^pn/, 'n').replace(/mb$/, 'm');
    let ps = stressed(sounds(w).join(''));
    if (opts && opts.british) ps = ps.replace(/ɹ(?![AIOWYiuæɑɒɔəɛɜɪʊʌᵻ])/g, '').replace(/O/g, 'Q');
    return ps;
  }

  return { guess };
});
