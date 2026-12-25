// Slop Text's find and replace (plain text, whole words in any script, regular expressions with groups, the mistakes a
// pattern can have, sorted into kinds the page words plainly) and the keyword density with the common words of five
// languages; the worker's source is the factory itself, so it must run on its own.
// Covers: text/js/core/find.js, text/js/core/keywords.js, text/js/core/stopwords.js
// Run: node --test tests/node/text-find.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const factory = require('../../text/js/core/find.js');
const F = factory();
const SW = require('../../text/js/core/stopwords.js');
const KW = require('../../text/js/core/keywords.js')(SW, Intl);
const C = require('../../text/js/core/count.js')(Intl);
const run = (op, text, query, opts = {}, by) => F.run({ op, text, query, opts, by });

test('plain find: as typed, any case, whole words in any script', () => {
  assert.deepEqual(run('scan', 'Cat cat concat CAT', 'cat'), { n: 4, spans: [[0, 3], [4, 7], [11, 14], [15, 18]], capped: false });
  assert.equal(run('scan', 'Cat cat concat CAT', 'cat', { matchCase: true }).n, 2);
  assert.equal(run('scan', 'Cat cat concat CAT', 'cat', { wholeWord: true }).n, 3);
  assert.equal(run('scan', 'café cafés écafé', 'café', { wholeWord: true }).n, 1, 'é is part of a word');
  assert.equal(run('scan', 'a.b a*b (a)', 'a.b').n, 1, 'marks are found as typed');
  assert.equal(run('scan', '1+1=2, 1+1', '1+1').n, 2);
  assert.deepEqual(run('scan', 'abc', ''), { empty: true });
});

test('plain replace puts the text in as typed ($ signs too)', () => {
  assert.deepEqual(run('replace', 'a.b.c', '.', {}, '$&-'), { text: 'a$&-b$&-c', n: 2 });
  assert.deepEqual(run('replace', 'Hej hej', 'hej', {}, 'Hi'), { text: 'Hi Hi', n: 2 });
});

test('regular expressions: line anchors, groups, names, \\n in the replacement, Unicode classes', () => {
  assert.deepEqual(run('replace', 'John Smith\nJane Doe', '^(\\w+) (\\w+)$', { regex: true }, '$2, $1'), { text: 'Smith, John\nDoe, Jane', n: 2 });
  assert.deepEqual(run('replace', 'a=1;b=2', '(?<k>\\w)=(?<v>\\d)', { regex: true }, '$<v>:$<k>'), { text: '1:a;2:b', n: 2 });
  assert.deepEqual(run('replace', 'one, two, three', ',\\s*', { regex: true }, '\\n'), { text: 'one\ntwo\nthree', n: 2 });
  assert.equal(run('scan', 'Ölbär и мир 42', '\\p{L}+', { regex: true }).n, 3);
  assert.deepEqual(run('scan', 'a\nb', '^', { regex: true }).spans, [[0, 0], [2, 2]], 'an empty match moves on');
  assert.equal(run('scan', 'a\\-b', 'a\\-b', { regex: true }).n, 0, 'a pattern only the older syntax reads still runs');
  const big = run('scan', 'x'.repeat(30), 'x', {});
  assert.equal(big.n, 30);
  assert.deepEqual(F.run({ op: 'scan', text: 'x'.repeat(30), query: 'x', opts: {}, cap: 10 }), { n: 10, spans: big.spans.slice(0, 10), capped: true });
});

test('Replace one: the first match from a place, and what it becomes', () => {
  assert.deepEqual(F.run({ op: 'one', text: 'ab ab ab', query: '(a)(b)', opts: { regex: true }, by: '$2$1', at: 1 }), { start: 3, end: 5, out: 'ba' });
  assert.deepEqual(F.run({ op: 'one', text: 'ab', query: 'z', opts: {}, by: 'y', at: 0 }), { start: -1 });
});

test('a mistake in a pattern is sorted into a kind the page says in plain words', () => {
  const kind = (q) => F.compile(q, { regex: true }).error;
  assert.equal(kind('(a'), 'group');
  assert.equal(kind('a)'), 'group');
  assert.equal(kind('[a'), 'class');
  assert.equal(kind('*a'), 'repeat');
  assert.equal(kind('a{3,1}'), 'range');
  assert.equal(kind('(?<n>a)(?<n>b)'), 'name');
  assert.equal(kind('\\'), 'escape');
  assert.equal(F.kind('unterminated parenthetical'), 'group', 'Firefox words it so');
  assert.equal(F.kind('missing )'), 'group', 'Safari words it so');
  assert.ok(F.compile('(a', { regex: true }).detail.length > 0, 'the engine\'s own words go with it');
});

test('the worker\'s source: the factory runs on its own, with nothing from outside', () => {
  const ctx = vm.createContext({});
  const G = vm.runInContext(`(${factory.toString()})()`, ctx);
  assert.equal(G.run({ op: 'scan', text: 'a a', query: 'a', opts: {} }).n, 2);
});

test('common words: the language is the one whose common words the text uses most', () => {
  const words = (s) => C.words(s).map((w) => KW.norm(w.w));
  assert.equal(SW.detect(words('The cat sat on the mat and it was happy with the day')), 'en');
  assert.equal(SW.detect(words('Det var en gång en katt som satt på mattan och den var glad')), 'sv');
  assert.equal(SW.detect(words('Der Hund und die Katze sind nicht im Haus')), 'de');
  assert.equal(SW.detect(words('Le chat est sur la table et il dort dans la cuisine')), 'fr');
  assert.equal(SW.detect(words('El perro y el gato están en la casa con los niños')), 'es');
  assert.equal(SW.detect(words('apple banana cherry date elderberry')), null);
  assert.ok(SW.list('en').has('don\'t') && SW.list('sv').has('och') && !SW.list('zz'));
});

test('keyword density: words and phrases, common words left out, shares of all words, numbers skipped', () => {
  const text = 'Coffee grinder reviews. The best coffee grinder is a burr coffee grinder.\nCoffee beans, 250 g.';
  const words = C.words(text, 'en');
  const one = KW.density(words, text, { n: 1, locale: 'en' });
  assert.equal(one.lang, 'en');
  assert.equal(one.total, words.length);
  assert.deepEqual(one.rows.slice(0, 2).map((r) => [r.term, r.count]), [['coffee', 4], ['grinder', 3]]);
  assert.ok(!one.rows.some((r) => r.term === 'the' || r.term === 'a' || r.term === '250'));
  assert.equal(Math.round(one.rows[0].pct * 100) / 100, Math.round((400 / words.length) * 100) / 100);
  const two = KW.density(words, text, { n: 2, locale: 'en' });
  assert.deepEqual(two.rows.map((r) => [r.term, r.count]), [['coffee grinder', 3]], 'phrases used twice or more, never across a full stop');
  const all = KW.density(words, text, { n: 1, common: false, locale: 'en' });
  assert.ok(all.rows.some((r) => r.term === 'the'));
  const fr = 'L\'homme et l\'homme voient l’homme.';
  assert.equal(KW.density(C.words(fr), fr, { lang: 'fr' }).rows[0].term, 'homme', 'French l\' comes off');
  assert.deepEqual(KW.density([], '', {}).rows, []);
});
