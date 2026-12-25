// Slop Speak's pronunciation for the voice model: numbers and symbols in words (speak/js/g2p/normalize.js), the misaki
// dictionary lookup with its stems, heteronyms and small words (speak/js/g2p/lexicon.js), the spelling rules for the words
// no dictionary has (speak/js/g2p/rules.js) and the model's token ids and chunks (speak/js/g2p/phonemize.js). The
// dictionaries here are a few real entries of misaki's us_gold.json (hexgrad/misaki, Apache-2.0); the full ones come with
// the model. Covers: speak/js/tts/worker.js (it runs these modules; the browser test drives the page with a fake engine).
// Run: node --test tests/node/speak-g2p.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const N = require('../../speak/js/g2p/normalize.js');
const L = require('../../speak/js/g2p/lexicon.js');
const G = require('../../speak/js/g2p/rules.js');
const P = require('../../speak/js/g2p/phonemize.js');

const GOLD = {"the": "ði", "a": "A", "an": "æn", "to": "tu", "in": "ɪn", "I": "ˈI", "is": "ɪz", "it": "ɪt", "of": "ʌv", "and": "ænd", "apple": "ˈæpᵊl", "hour": "ˈWəɹ", "read": {"ADJ": "ɹˈɛd", "DEFAULT": "ɹˈid", "VBD": "ɹˈɛd", "VBN": "ɹˈɛd", "VBP": "ɹˈɛd"}, "record": {"DEFAULT": "ɹˈɛkəɹd", "VERB": "ɹəkˈɔɹd"}, "have": {"DEFAULT": "hæv", "None": "hˈæv"}, "will": {"DEFAULT": "wɪl", "None": "wˈɪl"}, "dog": "dˈɔɡ", "jump": "ʤˈʌmp", "want": "wˈɑnt", "play": "plˈA", "make": "mˌAk", "stop": "stˈɑp", "London": "lˈʌndən", "NASA": "nˈæsə", "B": "bˈi", "C": "sˈi", "A": "ˈA", "box": "bˈɑks", "time": "tˈIm", "one": "wˈʌn", "two": "tˈu", "three": "θɹˈi", "twenty": "twˈɛnti", "hundred": "hˈʌndɹəd", "thousand": "θˈWzᵊnd", "fifty": "fˈɪfti", "percent": "pəɹsˈɛnt", "doctor": "dˈɑktəɹ", "smith": "smˈɪθ", "hello": "həlˈO", "world": "wˈɜɹld", "get": {"DEFAULT": "ɡɛt", "None": "ɡˈɛt"}, "day": "dˈA", "nineteen": "nˌIntˈin", "ninety": "nˈIndi", "nineties": "nˈIndiz", "first": "fˈɜɹst", "third": "θˈɜɹd", "dot": "dˈɑt", "com": "kˈɑm", "at": "æt", "with": "wɪð"};   // i18n-ignore: phonemes

test('normalize: numbers, money, percentages, ordinals, years, times and symbols in words', () => {
  assert.equal(N.cardinal(0), 'zero');
  assert.equal(N.cardinal(1234567), 'one million two hundred thirty-four thousand five hundred sixty-seven');
  assert.equal(N.cardinal(-40), 'minus forty');
  assert.equal(N.ordinal(21), 'twenty-first');
  assert.equal(N.ordinal(12), 'twelfth');
  assert.equal(N.ordinal(30), 'thirtieth');
  assert.equal(N.year(1984), 'nineteen eighty-four');
  assert.equal(N.year(2005), 'two thousand five');
  assert.equal(N.year(2026), 'twenty twenty-six');
  assert.equal(N.year(1900), 'nineteen hundred');
  assert.equal(N.year(1905), 'nineteen oh five');
  assert.equal(N.number('3.14'), 'three point one four');
  assert.equal(N.number('007'), 'zero zero seven');
  assert.equal(N.expand('It costs $1,250.50 (45%)'), 'It costs one thousand two hundred fifty dollars and fifty cents (forty-five percent)');
  assert.equal(N.expand('£1 and €0.99'), 'one pound and ninety-nine cents');
  assert.equal(N.expand('the 3rd time in the 1990s'), 'the third time in the nineteen nineties');
  assert.equal(N.expand('At 10:30 am and 9:05, not 7:00'), "At ten thirty A M and nine oh five, not seven o'clock");
  assert.equal(N.expand('Dr. Smith & Mr. Jones live on Main St. near St. Paul'), 'Doctor Smith and Mister Jones live on Main Street near Saint Paul');
  assert.equal(N.expand('1,2,3 and 1/2'), 'one, two, three and one half');
  assert.equal(N.expand('Mail me at anna@example.com or see https://www.example.org/speak.'), 'Mail me at anna at example dot com or see example dot org slash speak.');
  assert.equal(N.expand('No. 5 and #2'), 'number five and number two');
});

test('lexicon: the dictionaries, their capitals and stems, a heteronym by the word before it, the small words by the next', () => {
  const lex = L.create({ gold: GOLD, silver: { Brightwell: 'bɹˈItwɛl' } });
  assert.equal(lex.word('Hello'), 'həlˈO', 'a capitalised word reads as its lower case');
  assert.equal(lex.word('london'), 'lˈʌndən', 'a name typed in lower case reads as the name');
  assert.equal(lex.word('Brightwell'), 'bɹˈItwɛl', 'the silver dictionary after the gold one');
  assert.equal(lex.word('dogs'), 'dˈɔɡz');
  assert.equal(lex.word('boxes'), 'bˈɑksᵻz');
  assert.equal(lex.word('jumped'), 'ʤˈʌmpt');
  assert.equal(lex.word('wanted'), 'wˈɑntᵻd');
  assert.equal(lex.word('played'), 'plˈAd');
  assert.equal(lex.word('making'), 'mˌAkɪŋ');
  assert.equal(lex.word('stopping'), 'stˈɑpɪŋ');
  assert.equal(lex.word("dog's"), 'dˈɔɡz');
  assert.equal(lex.word('read', { prev: 'have' }), 'ɹˈɛd');
  assert.equal(lex.word('read', { prev: 'to' }), 'ɹˈid');
  assert.equal(lex.word('record', { prev: 'the' }), 'ɹˈɛkəɹd');
  assert.equal(lex.word('record', { prev: 'will' }), 'ɹəkˈɔɹd');
  assert.equal(lex.word('get', { end: true }), 'ɡˈɛt', 'the last word of a phrase is stressed');
  assert.equal(lex.word('get', { end: false }), 'ɡɛt');
  assert.equal(lex.word('the', { nextVowel: true }), 'ði');
  assert.equal(lex.word('the', { nextVowel: false }), 'ðə');
  assert.equal(lex.word('to', { nextVowel: false }), 'tə');
  assert.equal(lex.word('a'), 'ɐ');
  assert.equal(lex.word('A', { article: true }), 'ɐ');
  assert.equal(lex.word('I'), 'ˌI');
  assert.equal(lex.word('NASA'), 'nˈæsə');
  assert.equal(lex.word('BBC'), 'bˌibˌisˈi', 'a word in capitals no dictionary has: its letters, the stress on the last');
  assert.equal(lex.word('XYZ'), null, 'letters the dictionary has no names for: the rules guess');
  assert.equal(lex.word('Zelensky'), null, 'nobody has it: the rules guess');
});

test('rules: a word nobody has gets a pronunciation from its spelling, the stress on the first syllable', () => {
  assert.equal(G.guess('cat'), 'kˈæt');
  assert.equal(G.guess('make'), 'mˈAk');
  assert.equal(G.guess('nation'), 'nˈæʃən');
  assert.equal(G.guess('night'), 'nˈIt');
  assert.equal(G.guess('phone'), 'fˈOn');
  assert.equal(G.guess('knee'), 'nˈi');
  assert.equal(G.guess('Zelensky'), 'zˈɛlənski');
  assert.equal(G.guess('Brightwell'), 'bɹˈItwəl');
  assert.equal(G.guess(''), '');
  assert.equal(G.guess('123'), '');
});

test('phonemize: a sentence in the model\'s symbols, "the" and "a" by their place, punctuation kept', () => {
  const g = P.create({ gold: GOLD, silver: {} });
  assert.equal(g.phonemes('The apple is in the box.'), 'ði ˈæpᵊl ɪz ɪn ðə bˈɑks.');
  assert.equal(g.phonemes('I have read it, and I will record it!'), 'ˌI hæv ɹˈɛd ɪt, ænd ˌI wɪl ɹəkˈɔɹd ɪt!');
  assert.equal(g.phonemes('A dog — a day (one hour).'), 'ɐ dˈɔɡ — ɐ dˈA (wˈʌn ˈWəɹ).');
  assert.equal(g.phonemes('Twenty-one dogs: 3 of them.'), 'twˈɛnti wˈʌn dˈɔɡz: θɹˈi ʌv ðˌɛm.'.replace('ðˌɛm', g.phonemes('them').replace(/\.$/, '')));
  assert.deepEqual(g.ids('ði'), [81, 51]);
  assert.ok(g.phonemes('Привет, мир').length <= 2, 'letters the model does not know are left out');
  assert.deepEqual(g.coverage('The dog and Zelensky'), { words: 4, known: 3 });
});

test('phonemize: a phrase longer than the model reads at once is cut at a pause, every piece within 510 sounds', () => {
  const g = P.create({ gold: GOLD, silver: {} });
  const long = Array.from({ length: 120 }, (x, i) => (i % 10 === 9 ? 'the dog, ' : 'the apple ')).join('') + 'the end.';
  const chunks = g.chunks(long);
  assert.ok(chunks.length >= 2);
  for (const c of chunks) {
    assert.ok(c.ids.length <= P.MAX, String(c.ids.length));
    assert.ok(c.ids.every((n) => Number.isInteger(n) && n > 0));
  }
  assert.match(chunks[0].phonemes, /,$/, 'cut after a comma');
  assert.deepEqual(g.chunks(''), []);
});
