// Slop Notes Markdown: the bold, italic and strike rules run on the text only, never inside a finished link address or
// image tag, so an address with _x_ or *x* in it still points where it was written (preview, .html, .doc and print).
// Covers: notes/js/markdown.js
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { inline } = await import('../../notes/js/markdown.js');
const href = (html) => (/href="([^"]*)"/.exec(html) || [])[1];

test('emphasis markers inside a link address stay in the address', () => {
  assert.equal(href(inline('[build docs](https://example.com/docs/_build_/index.html)')), 'https://example.com/docs/_build_/index.html');
  assert.equal(href(inline('[q](https://ex.com/search?q=_x_)')), 'https://ex.com/search?q=_x_');
  assert.equal(href(inline('[s](https://ex.com/a*b*c)')), 'https://ex.com/a*b*c');
  assert.equal(href(inline('[d](https://ex.com/~~old~~/)')), 'https://ex.com/~~old~~/');
});

test('the link text and the text around it still take emphasis', () => {
  const html = inline('**see** [the *docs*](https://example.com/_a_/) _now_');
  assert.match(html, /^<strong>see<\/strong> <a href="https:\/\/example.com\/_a_\/"[^>]*>the <em>docs<\/em><\/a> <em>now<\/em>$/);
});

test('an image alt text with underscores is left as written', () => {
  const html = inline('![my_pic_name](data:image/png;base64,iVBORw0KGgo=)');
  assert.match(html, /^<img alt="my_pic_name" src="data:image\/png;base64,iVBORw0KGgo=">$/);
});
