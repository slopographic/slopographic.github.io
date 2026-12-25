// Slop Translate's pure parts: the languages and their names, detecting a language without a model, the glossary, the
// protected parts (tags, links, placeholders, terms) masked and put back, the model's prompt and its answers read back,
// and one translation run with a fake engine (batches, the cache, long lines, Stop).
// Covers: translate/js/core/langs.js, translate/js/core/detect.js, translate/js/core/glossary.js, translate/js/core/protect.js, translate/js/core/prompt.js, translate/js/core/run.js
// Run: node --test tests/node/translate-core.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const L = require('../../translate/js/core/langs.js');
const D = require('../../translate/js/core/detect.js');
const G = require('../../translate/js/core/glossary.js');
const P = require('../../translate/js/core/protect.js');
const Q = require('../../translate/js/core/prompt.js');
const R = require('../../translate/js/core/run.js');
const U = require('../../translate/js/core/units.js');

test('langs: codes as the app writes them, names in the reader\'s language, a target that is not the source', () => {
  assert.equal(L.norm('zh-TW'), 'zh-Hant');
  assert.equal(L.norm('zh_CN'), 'zh');
  assert.equal(L.norm('pt-BR'), 'pt');
  assert.equal(L.norm('iw'), 'he');
  assert.equal(L.norm('no'), 'nb');
  assert.equal(L.norm('en-GB'), 'en');
  assert.equal(L.norm('auto'), '');
  assert.equal(L.name('sv', 'sv'), 'Svenska');
  assert.equal(L.name('de', 'en'), 'German');
  assert.equal(L.name('qqq', 'en'), 'qqq', 'an unknown code is shown as it is');
  const o = L.options('en');
  assert.equal(o.common[0].code, 'en');
  assert.ok(o.more.length > 20 && o.more.every((x, i) => !i || o.more[i - 1].name.localeCompare(x.name, 'en') <= 0), 'the rest by name');
  assert.equal(L.guessTarget('sv', ['en-US']), 'sv');
  assert.equal(L.guessTarget('xx', ['fr-CA']), 'fr');
  assert.equal(L.other('sv', 'sv', []), 'en');
  assert.equal(L.other('en', 'en', []), 'es');
});

test('detect: the writing system, then the common words and letters', () => {
  const top = (s) => (D.detect(s)[0] || {}).lang;
  assert.equal(top('안녕하세요, 만나서 반갑습니다'), 'ko');
  assert.equal(top('今日はとても良い天気ですね。'), 'ja');
  assert.equal(top('我们今天去学校，这是我的书。'), 'zh');
  assert.equal(top('我們今天去學校，這是我的書。'), 'zh-Hant');
  assert.equal(top('Привет, как у тебя дела сегодня?'), 'ru');
  assert.equal(top('Привіт, як у тебе справи? Їжа є.'), 'uk');
  assert.equal(top('مرحبا، كيف حالك اليوم؟'), 'ar');
  assert.equal(top('שלום, מה שלומך היום?'), 'he');
  assert.equal(top('Γεια σου, τι κάνεις σήμερα;'), 'el');
  assert.equal(top('The meeting is on Monday and you can bring the notes with you.'), 'en');
  assert.equal(top('Mötet är på måndag och du kan ta med anteckningarna till mig.'), 'sv');
  assert.equal(top('Das Treffen ist am Montag und du kannst die Notizen mitbringen, weil es wichtig ist.'), 'de');
  assert.equal(top('La reunión es el lunes y puedes traer las notas, por favor. ¿Vienes?'), 'es');
  assert.equal(top('La réunion est lundi et vous pouvez apporter les notes avec vous.'), 'fr');
  assert.equal(top('Spotkanie jest w poniedziałek i możesz przynieść notatki, bo to ważne.'), 'pl');
  assert.equal(top('Toplantı pazartesi günü ve notları da getirebilirsin, çok önemli.'), 'tr');
  assert.equal(top('Mødet er på mandag, og du kan tage noterne med dig, hvad siger du?'), 'da');
  assert.deepEqual(D.detect('12 345 ?!'), []);
  const one = D.detect('Hello');
  assert.ok(!one.length || one[0].confidence < 0.9, 'one word is not certain');
});

test('glossary: one term per line, kept or translated as given; whole words only, longest first', () => {
  const list = G.parse('# brand names\nSlopographic\ninvoice = faktura\nSlop Drive\nsales tax => moms\n\ninvoice -> räkning');
  assert.deepEqual(list, [{ from: 'Slopographic', to: null }, { from: 'Slop Drive', to: null }, { from: 'sales tax', to: 'moms' }, { from: 'invoice', to: 'räkning' }]);
  assert.equal(G.format(list), 'Slopographic\nSlop Drive\nsales tax = moms\ninvoice = räkning');
  const hits = G.find('Send the Invoice from Slop Drive; invoices are not invoice-like.', list);
  assert.deepEqual(hits.map((h) => h.text), ['Invoice', 'Slop Drive', 'invoice']);
  assert.equal(G.output(list[3], 'Invoice'), 'Räkning', 'a capital in the source gives a capital');
  assert.equal(G.output(list[0], 'slopographic'), 'slopographic', 'a kept term keeps the source spelling');
  assert.deepEqual(G.find('東京タワーに行く', [{ from: '東京タワー', to: null }]).map((h) => h.at), [0], 'no spaces needed in Japanese');
});

test('protect: tags, links, code, placeholders and terms are marked, then put back', () => {
  const list = G.parse('Slopographic\ninvoice = faktura');
  const m = P.mask('<i>Open https://slopographic.com/pdf/ and the invoice for {name}</i>, see `npm test` or mail a@b.se.', list);
  assert.equal(m.text, '⟦0⟧Open ⟦3⟧ and the ⟦6⟧ for ⟦5⟧⟦1⟧, see ⟦2⟧ or mail ⟦4⟧.');
  assert.deepEqual(m.slots.map((x) => x.kind), ['open', 'close', 'keep', 'keep', 'keep', 'keep', 'term']);
  assert.ok(!/https|npm|name|invoice|<i>/.test(m.text), m.text);
  const back = P.unmask(m.text.replace('Open', 'Öppna'), m.slots);
  assert.equal(back.lost, 0);
  assert.equal(back.text, '<i>Öppna https://slopographic.com/pdf/ and the faktura for {name}</i>, see `npm test` or mail a@b.se.');
  // an engine that adds spaces inside a mark, or drops a tag
  const tags = P.mask('<b>Hello</b> world', []);
  assert.equal(P.unmask('⟦ 0 ⟧Hej⟦1 ⟧ världen', tags.slots).text, '<b>Hej</b> världen');
  const dropped = P.unmask('Hej världen', tags.slots);
  assert.deepEqual(dropped, { text: '<b>Hej världen</b>', lost: 2 });
  assert.equal(P.onlyMarks('⟦0⟧ ♪ 12 ⟦1⟧'), true);
  assert.equal(P.onlyMarks('⟦0⟧ hi'), false);
});

test('prompt: numbered lines out, the same numbers read back; one answer cleaned of a small model\'s extras', () => {
  assert.deepEqual(Q.groups(['a', 'b', 'c', 'd', 'e'], { max: 2 }), [[0, 1], [2, 3], [4]]);
  assert.deepEqual(Q.groups(['x'.repeat(500), 'y'.repeat(500), 'z'], { chars: 700 }), [[0], [1, 2]]);
  const msgs = Q.messages(['Hello.', 'Bye\nnow.'], 'English', 'Swedish');
  assert.equal(msgs[0].role, 'system');
  assert.match(msgs[0].content, /from English into Swedish/);
  assert.equal(msgs[1].content, '[1] Hello.\n[2] Bye now.');
  assert.deepEqual(Q.read('[1] Hej.\n[2] Hej då.', 2), ['Hej.', 'Hej då.']);
  assert.deepEqual(Q.read('1. Hej.\n2) Hej då.', 2), ['Hej.', 'Hej då.']);
  assert.equal(Q.read('[1] Hej.', 2), null, 'a line missing: ask one by one');
  assert.equal(Q.clean('Translation: "Hej där."', 'Hello there.'), 'Hej där.');
  assert.equal(Q.clean('Hej där.\n\nNote: informal.', 'Hello there.'), 'Hej där.');
  assert.equal(Q.clean('```\nHej\n```', 'Hi'), 'Hej');
  assert.equal(Q.clean('"Citat"', '"Quote"'), '"Citat"', 'quotes the source had stay');
});

test('run: batches go to the engine, the answers come back in place, the cache saves a second run', async () => {
  const sent = [];
  const engine = { id: 'fake', batch: 2, translate: async (texts) => { sent.push(texts.slice()); return texts.map((s) => s.toUpperCase()); } };
  const model = U.build('one\n\ntwo <i>three</i>\nfour\n12', 'text');
  const cache = R.createCache(10), seen = [];
  const r = await R.run(model, { engine, from: 'en', to: 'sv', cache, onUnit: (u, out) => seen.push(out) });
  assert.deepEqual(sent, [['one', 'two ⟦0⟧three⟦1⟧'], ['four']]);
  assert.equal(U.rebuild(model, r.outs), 'ONE\n\nTWO <i>THREE</i>\nFOUR\n12');
  assert.deepEqual(seen, ['ONE', 'TWO <i>THREE</i>', 'FOUR']);
  assert.equal(r.done, 3);
  sent.length = 0;
  const again = await R.run(U.build('one\n\nfive', 'text'), { engine, from: 'en', to: 'sv', cache });
  assert.deepEqual(sent, [['five']], 'only the new line is sent');
  assert.equal(again.cached, 1);
  const other = await R.run(U.build('one', 'text'), { engine, from: 'en', to: 'de', cache });
  assert.equal(other.cached, 0, 'another language is another cache entry');
});

test('run: a long paragraph goes in pieces; Stop ends the run between requests; an engine error is passed on', async () => {
  const long = Array.from({ length: 60 }, (x, i) => `Sentence number ${i} is here.`).join(' ');
  assert.ok(R.pieces(long).length >= 2 && R.pieces(long).every((p) => p.length <= R.LONG + 40));
  const engine = { id: 'e', translate: async (texts) => texts.map((s) => '<' + s.length + '>') };
  const r = await R.run(U.build(long, 'text'), { engine, to: 'sv' });
  assert.match(r.outs[0], /^<\d+> <\d+>/);
  const ctl = new AbortController();
  let calls = 0;
  const slow = { id: 's', translate: async (texts) => { calls++; if (calls === 1) ctl.abort(); return texts; } };
  const s = await R.run(U.build('a\nb\nc', 'text'), { engine: slow, to: 'sv', signal: ctl.signal });
  assert.equal(s.stopped, true);
  assert.equal(calls, 1);
  const bad = { id: 'b', translate: async () => { throw new Error('No language pack'); } };
  await assert.rejects(R.run(U.build('a', 'text'), { engine: bad, to: 'sv' }), /No language pack/);
});
