// Slop Speak's pure parts: the pieces a text is read in (speak/js/core/sentences.js), the text of the files it opens
// (speak/js/core/textfile.js), the browser's voices and the reading numbers (speak/js/core/voices.js), and the voice
// model's entry in the site's model index (speak/js/tts/models.js with aitools/model-registry.js).
// Run: node --test tests/node/speak-core.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const S = require('../../speak/js/core/sentences.js');
const F = require('../../speak/js/core/textfile.js');
const V = require('../../speak/js/core/voices.js');
const R = require('../../aitools/model-registry.js');
const M = require('../../speak/js/tts/models.js');

test('sentences: cut after . ! ? and … with their places in the text, not after Mr., e.g., initials or a decimal point', () => {
  const text = 'Mr. Smith paid 3.50 dollars. Was it worth it? Yes! J. R. R. Tolkien wrote books, e.g. this one… The end';
  const out = S.split(text);
  assert.deepEqual(out.map((p) => p.text), ['Mr. Smith paid 3.50 dollars.', 'Was it worth it?', 'Yes!', 'J. R. R. Tolkien wrote books, e.g. this one…', 'The end']);
  for (const p of out) assert.equal(text.slice(p.start, p.end), p.text);
});

test('sentences: lines and paragraphs are pieces of their own, and say how long to pause after them', () => {
  const text = 'A heading\nThe first line. And more.\n\n\nA new paragraph';
  const out = S.split(text);
  assert.deepEqual(out.map((p) => [p.text, p.para, p.pause]), [['A heading', 0, 'line'], ['The first line.', 0, ''], ['And more.', 0, 'para'], ['A new paragraph', 1, '']]);
  assert.equal(S.at(out, text.indexOf('more')), 2);
  assert.equal(S.at(out, 0), 0);
  assert.equal(S.at(out, text.length + 5), 3);
  assert.deepEqual(S.split('   \n\n'), []);
});

test('sentences: a piece longer than max is cut at a comma, else between words; CJK marks end sentences too', () => {
  const long = 'One two three four five, six seven eight nine ten eleven twelve, thirteen fourteen fifteen sixteen.';
  const out = S.split(long, { max: 40 });
  assert.ok(out.length >= 3);
  assert.ok(out.every((p) => p.text.length <= 40), JSON.stringify(out));
  assert.equal(out[0].text, 'One two three four five,');
  for (const p of out) assert.equal(long.slice(p.start, p.end), p.text);
  assert.deepEqual(S.split('今日は晴れです。明日は雨です。').map((p) => p.text), ['今日は晴れです。', '明日は雨です。']);
  const words = S.split('a'.repeat(30) + ' ' + 'b'.repeat(30), { max: 40 });
  assert.deepEqual(words.map((p) => p.text.length), [30, 30]);
});

test('textfile: the kind of a file from its name or type', () => {
  assert.equal(F.kindOf('notes.TXT'), 'text');
  assert.equal(F.kindOf('a.md'), 'markdown');
  assert.equal(F.kindOf('film.srt'), 'subtitles');
  assert.equal(F.kindOf('film.vtt'), 'subtitles');
  assert.equal(F.kindOf('page.htm'), 'html');
  assert.equal(F.kindOf('letter.docx'), 'docx');
  assert.equal(F.kindOf('scan', 'application/pdf'), 'pdf');
  assert.equal(F.kindOf('photo.png', 'image/png'), '');
});

test('textfile: Markdown without its marks; links keep their words, code keeps its text', () => {
  const md = '---\ntitle: x\n---\n# Hello *world*\n\nSome **bold** and _italic_ text with a [link](https://a.b) and ![a cat](cat.png).\n\n- one\n- [x] two\n\n> quoted `code`\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```js\nlet a = 1;\n```\n\n---\nEnd';
  assert.equal(F.fromMarkdown(md), 'Hello world\n\nSome bold and italic text with a link and a cat.\n\none\ntwo\n\nquoted code\n\nA, B\n1, 2\n\nlet a = 1;\n\nEnd');
});

test('textfile: subtitles without numbers, timings, tags or repeated lines', () => {
  const srt = '1\n00:00:01,000 --> 00:00:02,000\n<i>Hello</i> there\n\n2\n00:00:02,500 --> 00:00:04,000\n{\\an8}How are you?\nFine.\n\n3\n00:00:04,000 --> 00:00:05,000\nFine.\n';
  assert.equal(F.fromSubtitles(srt), 'Hello there\nHow are you? Fine.\nFine.');
  const vtt = 'WEBVTT\nKind: captions\n\nNOTE a comment\n\ncue-1\n00:01.000 --> 00:02.000 align:start\n- Hi &amp; bye\n\n00:02.000 --> 00:03.000\n- Hi &amp; bye\n';
  assert.equal(F.fromSubtitles(vtt), 'Hi & bye');
});

test('textfile: a web page\'s words, a Word document\'s paragraphs and a PDF\'s joined lines', () => {
  assert.equal(F.fromHtml('<html><head><title>T</title><style>p{}</style></head><body><h1>Title</h1><p>One &amp; two<br>three</p><script>x()</script><ul><li>a</li><li>b</li></ul></body></html>'), 'Title\n\nOne & two\nthree\n\na\n\nb');
  const xml = '<w:document><w:body><w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Dear</w:t></w:r><w:r><w:t xml:space="preserve"> Anna,</w:t></w:r></w:p><w:p/><w:p><w:r><w:t>Line</w:t><w:br/><w:t>two &amp; </w:t><w:tab/><w:t>three</w:t></w:r></w:p></w:body></w:document>';
  assert.equal(F.fromDocx(xml), 'Dear Anna,\n\nLine\ntwo &  three');
  const pages = [['This is a long line of a paragraph that goes on and on to the', 'end of it. It has a hyphen- ', 'ated word and ends here.', 'Short title', '• A bullet that starts a list item'], ['Page two starts.']];
  assert.equal(F.fromPdf(pages), 'This is a long line of a paragraph that goes on and on to the end of it. It has a hyphenated word and ends here.\n\nShort title\n\n• A bullet that starts a list item\n\nPage two starts.');
  assert.equal(F.clean('a\r\nb​\t c  \n\n\n\nd­'), 'a\nb  c\n\nd');
});

test('voices: on this device first, the saved voice kept, online voices never chosen by themselves', () => {
  const raw = [
    { name: 'Google US English', lang: 'en-US', localService: false, default: false, voiceURI: 'Google US English' },
    { name: 'Samantha', lang: 'en-US', localService: true, default: true, voiceURI: 'com.apple.Samantha' },
    { name: 'Daniel', lang: 'en_GB', localService: true, default: false, voiceURI: 'com.apple.Daniel' },
    { name: 'Alva', lang: 'sv-SE', localService: true, default: false, voiceURI: 'com.apple.Alva' },
    { name: 'Online Swede', lang: 'sv-SE', localService: false, default: false, voiceURI: 'net.sv' },
  ];
  const list = V.list(raw);
  assert.deepEqual(list.map((v) => v.name), ['Daniel', 'Samantha', 'Google US English', 'Alva', 'Online Swede']);
  assert.equal(list[0].lang, 'en-GB');
  assert.deepEqual(V.languages(list), [{ base: 'en', count: 3 }, { base: 'sv', count: 2 }]);
  assert.equal(V.pick(list, { lang: 'sv-SE' }).name, 'Alva');
  assert.equal(V.pick(list, { lang: 'en-US' }).name, 'Samantha');
  assert.equal(V.pick(list, { lang: 'en-GB' }).name, 'Daniel');
  assert.equal(V.pick(list, { lang: 'fi' }).name, 'Samantha', 'no Finnish voice: the default one');
  assert.equal(V.pick(list, { id: V.idOf(raw[0]), lang: 'sv' }).name, 'Google US English', 'an online voice the person chose stays');
  assert.equal(V.pick(V.list([raw[0]]), { lang: 'en' }).name, 'Google US English', 'only online voices: one of them');
  assert.equal(V.pick([], {}), null);
});

test('voices: words, reading time and the numbers kept in range', () => {
  assert.equal(V.words('Hello, world! It’s 2026 — co-op.'), 4 + 1);
  assert.equal(V.words('今日は晴れ'), 3);
  assert.equal(V.seconds(165, 1), 60);
  assert.equal(V.seconds(165, 2), 30);
  assert.equal(V.clamp('9', V.RATE.min, V.RATE.max, 1), 3);
  assert.equal(V.clamp('x', 0, 2, 1), 1);
  assert.equal(V.clamp(0.123, 0, 2, 1), 0.12);
});

test('the voice model: in the index with its licence, every file pinned on Hugging Face with a size and SHA-256', () => {
  R.add(M.MODELS);
  assert.deepEqual(R.problems(), []);
  const m = R.byId('kokoro-82m');
  assert.equal(m.licence, 'Apache-2.0');
  assert.ok(m.files.length === 1 + M.VOICES.length + 4);
  for (const f of m.files) {
    assert.ok(R.allowedUrl(f.url), f.url);
    assert.match(f.url, /\/resolve\/[0-9a-f]{40}\//, 'pinned to a revision: ' + f.url);
  }
  assert.ok(m.files.some((f) => f.name === 'model_quantized.onnx' && f.size > 90e6));
  assert.ok(R.downloadBytes(m) > 100e6 && R.downloadBytes(m) < 115e6);
  assert.ok(M.VOICES.some((v) => v.accent === 'gb') && M.VOICES.some((v) => v.accent === 'us'));
  assert.equal(M.voice(M.DEFAULT_VOICE).name, 'Heart');
});
