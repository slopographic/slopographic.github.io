// Slop Translate's subtitle files and document pieces: SubRip and WebVTT read and written back with every number, time and
// setting kept; text and Markdown cut line by line and put back in the same shape; the side by side rows.
// Covers: translate/js/core/subs.js, translate/js/core/units.js
// Run: node --test tests/node/translate-subs.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const S = require('../../translate/js/core/subs.js');
const U = require('../../translate/js/core/units.js');

const SRT = '1\n00:00:01,000 --> 00:00:03,500\nHello there.\nHow are you?\n\n2\n00:00:04,000 --> 00:00:06,000\n<i>I am fine.</i>\n\n3\n00:00:07,000 --> 00:00:09,000\n- Who is it?\n- Me.\n';
const VTT = 'WEBVTT\nKind: captions\nLanguage: en\n\nNOTE made by hand\n\nintro\n00:01.000 --> 00:03.000 align:start position:10%\nGood morning.\n\n00:04.000 --> 00:05.000\n♪\n';

test('kindOf: by the extension first, else by the text', () => {
  assert.equal(S.kindOf('', 'a.SRT'), 'srt');
  assert.equal(S.kindOf('', 'b.vtt'), 'vtt');
  assert.equal(S.kindOf('WEBVTT\n\n00:01.000 --> 00:02.000\nx'), 'vtt');
  assert.equal(S.kindOf(SRT), 'srt');
  assert.equal(S.kindOf('# Title\n\nSome text'), 'md');
  assert.equal(S.kindOf('Just a letter.', 'letter.txt'), 'text');
  assert.equal(S.kindOf('Just a letter.'), 'text');
});

test('SubRip: cues read, and written back unchanged when nothing is translated', () => {
  const doc = S.parse(SRT);
  assert.equal(doc.kind, 'srt');
  assert.equal(S.cues(doc).length, 3);
  assert.deepEqual(S.cues(doc)[0], { type: 'cue', id: '1', timing: '00:00:01,000 --> 00:00:03,500', lines: ['Hello there.', 'How are you?'] });
  assert.equal(S.write(doc), SRT);
});

test('SubRip with Windows line ends and a byte order mark keeps both', () => {
  const crlf = '﻿' + SRT.replace(/\n/g, '\r\n');
  const doc = S.parse(crlf);
  assert.equal(doc.bom, true);
  assert.equal(doc.eol, '\r\n');
  assert.equal(S.write(doc), crlf);
});

test('WebVTT: the header, NOTE and the cue settings are kept; the header names the new language', () => {
  const doc = S.parse(VTT);
  assert.equal(doc.kind, 'vtt');
  assert.equal(S.cues(doc).length, 2);
  assert.equal(S.cues(doc)[0].id, 'intro');
  assert.equal(S.cues(doc)[0].timing, '00:01.000 --> 00:03.000 align:start position:10%');
  assert.equal(S.write(doc), VTT);
  assert.match(S.write(doc, ['God morgon.'], { lang: 'sv' }), /^WEBVTT\nKind: captions\nLanguage: sv\n\nNOTE made by hand\n\nintro\n00:01\.000 --> 00:03\.000 align:start position:10%\nGod morgon\.\n/);
});

test('wrap: a long translation goes back on two lines of about equal length, a short one on one', () => {
  assert.equal(S.wrap('Short line.', 2), 'Short line.');
  const w = S.wrap('This is a rather long subtitle line that needs two lines to fit', 2).split('\n');
  assert.equal(w.length, 2);
  assert.ok(Math.abs(w[0].length - w[1].length) < 12, w.join(' | '));
  assert.equal(S.wrap('No room here', 1), 'No room here');
});

test('units of a subtitle file: one per cue, a dialogue cue line by line, ♪ copied', () => {
  const m = U.build(SRT, 'srt');
  assert.equal(m.kind, 'srt');
  assert.deepEqual(m.units.map((u) => u.body), ['Hello there. How are you?', '<i>I am fine.</i>', 'Who is it?', 'Me.']);
  const outs = ['Hej där. Hur mår du?', '<i>Jag mår bra.</i>', 'Vem är det?', 'Jag.'];
  const out = U.rebuild(m, outs);
  assert.equal(out, '1\n00:00:01,000 --> 00:00:03,500\nHej där. Hur mår du?\n\n2\n00:00:04,000 --> 00:00:06,000\n<i>Jag mår bra.</i>\n\n3\n00:00:07,000 --> 00:00:09,000\n- Vem är det?\n- Jag.\n');
  const v = U.build(VTT, 'vtt');
  assert.deepEqual(v.units.map((u) => u.skip), [false, true]);
  assert.match(U.rebuild(v, ['God morgon.'], { lang: 'sv' }), /Language: sv[\s\S]*God morgon\.\n\n00:04\.000 --> 00:05\.000\n♪\n$/);
});

test('a partial subtitle file stops before the first cue still waiting', () => {
  const m = U.build(SRT, 'srt');
  const out = U.rebuild(m, ['Hej där.', null, null, null], { partial: true });
  assert.equal(out, '1\n00:00:01,000 --> 00:00:03,500\nHej där.\n');
});

test('units of text and Markdown: markers, indents and code stay; the shape is the same', () => {
  const md = '# A title\n\n- first item\n  1. nested\n> a quote\n\n```js\nconst x = 1;\n```\n| a | b |\n|---|---|\n12 345\n';
  const m = U.build(md, 'md');
  const todo = m.units.filter((u) => !u.skip);
  assert.deepEqual(todo.map((u) => u.body), ['A title', 'first item', 'nested', 'a quote', '| a | b |']);
  assert.deepEqual(todo.map((u) => u.pre), ['# ', '- ', '  1. ', '> ', '']);
  const outs = [];
  for (const u of todo) outs[u.i] = u.body.toUpperCase();
  assert.equal(U.rebuild(m, outs), '# A TITLE\n\n- FIRST ITEM\n  1. NESTED\n> A QUOTE\n\n```js\nconst x = 1;\n```\n| A | B |\n|---|---|\n12 345\n');
  const txt = U.build('Dear Ann,\r\n\r\n• Thanks for the call.  \r\nBest', 'text');
  assert.equal(txt.eol, '\r\n');
  const o2 = [];
  for (const u of txt.units) if (!u.skip) o2[u.i] = '[' + u.body + ']';
  assert.equal(U.rebuild(txt, o2), '[Dear Ann,]\r\n\r\n• [Thanks for the call.]  \r\n[Best]');
  assert.equal(U.rebuild(txt, [null, null, null, null], { partial: true }), '', 'nothing done yet: nothing shown');
});

test('pairs: the rows of the Lines view, with the cue time as the label', () => {
  const m = U.build(SRT, 'srt');
  const rows = U.pairs(m, ['Hej där.']);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], { i: 0, src: 'Hello there. How are you?', out: 'Hej där.', label: '00:00:01' });
  assert.equal(rows[1].out, null);
  assert.equal(U.pairs(U.build('One\n\nTwo', 'text'), [])[1].label, '3');
});

test('counts: characters and words, Chinese and Japanese by character', () => {
  assert.deepEqual(U.counts('Hello, world! It’s 2026.'), { chars: 24, words: 4 });
  assert.equal(U.counts('你好世界').words, 4);
  assert.equal(U.counts('').words, 0);
});
