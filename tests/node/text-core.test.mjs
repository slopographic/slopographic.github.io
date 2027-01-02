// Slop Text's pure modules: the counts in every script, with Intl.Segmenter and with the fallback a browser without it
// runs (an Intl without Segmenter is passed in), the case converter and the line tools.
// Covers: text/js/core/count.js, text/js/core/case.js, text/js/core/lines.js
// Run: node --test tests/node/text-core.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { webcrypto } from 'node:crypto';

const require = createRequire(import.meta.url);
const C = require('../../text/js/core/count.js')(Intl);
const F = require('../../text/js/core/count.js')({ Collator: Intl.Collator });   // no Segmenter: the fallback
const K = require('../../text/js/core/case.js');
const L = require('../../text/js/core/lines.js')(Intl, webcrypto);

test('counts: words, characters with and without spaces, sentences, paragraphs and lines', () => {
  const s = C.stats('Hello world. This is a test!\n\nA second paragraph here.');
  assert.deepEqual([s.words, s.chars, s.charsNoSpace, s.sentences, s.paragraphs, s.lines], [10, 54, 44, 3, 2, 3]);
  assert.deepEqual(C.stats(''), { chars: 0, charsNoSpace: 0, words: 0, sentences: 0, paragraphs: 0, lines: 0, readSec: 0, speakSec: 0 });
  for (const X of [C, F]) {
    assert.deepEqual(X.words('well-known e-mail, don’t stop: 1,200.50 kr').map((w) => w.w), ['well-known', 'e-mail', 'don’t', 'stop', '1,200.50', 'kr'], 'hyphens, apostrophes and a number keep a word whole');
    assert.equal(X.sentences('Mr. Smith came. Dr. Who left! e.g. this goes on. End'), 4, 'Mr. and e.g. end no sentence');
  }
});

test('characters are what a person sees: an emoji with a skin tone, a letter with a separate accent, \\r\\n', () => {
  for (const X of [C, F]) {
    assert.equal(X.graphemes('👍🏽'), 1);
    assert.equal(X.graphemes('é'), 1);
    assert.equal(X.graphemes('a\r\nb'), 3);
    assert.equal(X.stats('a b\tc\r\nd').charsNoSpace, 4);
  }
});

test('script-aware words: Chinese and Japanese without spaces, Thai, Arabic and Hebrew', () => {
  assert.equal(C.words('我爱北京天安门').length >= 3, true, 'the browser\'s dictionary splits Chinese into words');
  assert.equal(F.words('我爱北京天安门').length, 7, 'the fallback counts each Chinese character as a word');
  assert.equal(F.words('こんにちは世界').length, 7);
  assert.ok(C.words('สวัสดีครับ ผมชื่อสมชาย').length >= 4, 'Thai words without spaces');
  for (const X of [C, F]) {
    assert.equal(X.words('مرحبا بالعالم كيف حالك').length, 4);
    assert.equal(X.words('שלום עולם').length, 2);
    assert.equal(X.sentences('你好。你好吗？我很好！'), 3);
    assert.equal(X.sentences('مرحبا بالعالم. كيف حالك؟'), 2);
  }
});

test('paragraphs: blocks between empty lines, else each line with text; lines: a last line break is not a line', () => {
  assert.equal(C.paragraphs('One\nstill one\n\nTwo\n \n\nThree'), 3);
  assert.equal(C.paragraphs('Pasted from Word\nSecond paragraph\nThird'), 3);
  assert.equal(C.paragraphs('  \n \n'), 0);
  assert.equal(C.lines('a\nb\n'), 2);
  assert.equal(C.lines('a\r\nb\rc'), 3);
  assert.equal(C.lines('\n'), 1);
});

test('reading and speaking time follow the words a minute', () => {
  const s = C.stats('word '.repeat(476), { read: 238, speak: 150 });
  assert.equal(s.readSec, 120);
  assert.equal(Math.round(s.speakSec), 190);
  assert.deepEqual(C.duration(125.4), { m: 2, s: 5 });
  assert.deepEqual(C.duration(0.4), { m: 0, s: 0 });
});

test('case: upper and lower in the language\'s own rules, title and sentence case', () => {
  assert.equal(K.convert('upper', 'istanbul', { locale: 'tr' }), 'İSTANBUL');
  assert.equal(K.convert('upper', 'straße', { locale: 'de' }), 'STRASSE');
  assert.equal(K.convert('lower', 'ÅÄÖ ΣΟΦΙΑ'), 'åäö σοφια');
  assert.equal(K.convert('title', 'the lord of the rings: the return of the king', { lang: 'en' }), 'The Lord of the Rings: The Return of the King');
  assert.equal(K.convert('title', 'sagan om ringen'), 'Sagan Om Ringen');
  assert.equal(K.convert('title', 'ÉCOLE d\'été'), 'École D\'été');
  assert.equal(K.convert('sentence', 'HELLO WORLD. THIS IS I.E. FINE, AND I THINK I\'M RIGHT!\nnext line', { lang: 'en' }), 'Hello world. This is i.e. fine, and I think I\'m right!\nNext line');
  assert.equal(K.convert('sentence', 'привет. как дела?'), 'Привет. Как дела?');
});

test('case: code names, one per line, split at spaces, marks and humps', () => {
  const t = 'XMLHttpRequest version2Beta\n  hello world, again\n\ndon\'t stop';
  assert.equal(K.convert('camel', t), 'xmlHttpRequestVersion2Beta\n  helloWorldAgain\n\ndontStop');
  assert.equal(K.convert('pascal', t), 'XmlHttpRequestVersion2Beta\n  HelloWorldAgain\n\nDontStop');
  assert.equal(K.convert('snake', t), 'xml_http_request_version2_beta\n  hello_world_again\n\ndont_stop');
  assert.equal(K.convert('kebab', 'Café au lait'), 'café-au-lait');
  assert.equal(K.convert('constant', 'max retry count'), 'MAX_RETRY_COUNT');
  assert.equal(K.convert('snake', 'Привет мир'), 'привет_мир');
  assert.throws(() => K.convert('nope', 'x'), /No case/);
});

test('lines: sort in the language\'s order with numbers in order, empty lines last; line breaks kept', () => {
  assert.equal(L.run('sort', 'zebra\r\nåsna\r\n\r\näpple\r\nabc\r\n', { locale: 'sv' }).text, 'abc\r\nzebra\r\nåsna\r\näpple\r\n\r\n');
  assert.equal(L.run('sort', 'item 10\nitem 2\nItem 1').text, 'Item 1\nitem 2\nitem 10');
  assert.equal(L.run('sortDesc', 'a\nc\nb').text, 'c\nb\na');
  assert.deepEqual(L.run('reverse', 'a\nb\nc\n'), { text: 'c\nb\na\n', n: 2 });
  const sh = L.run('shuffle', 'a\nb\nc\nd', { random: () => 0 });
  assert.deepEqual(sh.text.split('\n').sort(), ['a', 'b', 'c', 'd']);
  assert.notEqual(sh.text, 'a\nb\nc\nd');
});

test('lines: duplicates (optionally ignoring case), numbers, trim, empty lines, broken lines, extra spaces', () => {
  assert.deepEqual(L.run('dedupe', 'Apple\napple\n\nApple\npear\n\n'), { text: 'Apple\napple\n\npear\n\n', n: 1 });
  assert.deepEqual(L.run('dedupe', 'Apple\napple\n pear\npear', { ignoreCase: true }), { text: 'Apple\n pear', n: 2 });
  assert.deepEqual(L.run('number', 'a\n\nb'), { text: '1. a\n\n2. b', n: 2 });
  assert.deepEqual(L.run('trim', '  a  \n\tb\nc'), { text: 'a\nb\nc', n: 2 });
  assert.deepEqual(L.run('empty', 'a\n\n  \nb\n'), { text: 'a\nb\n', n: 2 });
  assert.deepEqual(L.run('join', 'a line that\nwas broken\n\nnext one\nhere'), { text: 'a line that was broken\n\nnext one here', n: 2 });
  assert.deepEqual(L.run('spaces', 'a   b\t\u00a0c  \n\n\n\nd \u3000e'), { text: 'a b c\n\nd \u3000e', n: 3 });
  assert.equal(L.run('spaces', 'clean\ntext').n, 0);
  assert.throws(() => L.run('nope', 'x'), /No line tool/);
});
