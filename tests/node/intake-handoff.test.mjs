// A file handed over by a browser extension (shared/intake/handoff.js; HANDOFF.md "From a browser extension"): the token
// in the address, the message check (this window, this origin, this token, the shape, the file's type and size), the
// file name, and the exchange itself on a stand-in window: asked, answered, taken once; refused or timed out otherwise.
// The page side in a browser, with Slop PDF and PhotoSlop: tests/intake/handoff.test.html.
// Covers: shared/intake/handoff.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenOf, withoutToken, check, nameOf, receive, MAX_BYTES, PARAM } from '../../shared/intake/handoff.js';

const T = 'a'.repeat(32), ORIGIN = 'https://site.test';
const pdf = (name = 'page.pdf', bytes = [37, 80, 68, 70]) => new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });

/** A window stand-in: postMessage delivers a message event to its own listeners, from itself, a moment later. */
function page(origin = ORIGIN) {
  const target = new EventTarget(), posted = [];
  const win = {
    location: { origin }, File, posted, target,
    addEventListener: (...a) => target.addEventListener(...a), removeEventListener: (...a) => target.removeEventListener(...a),
    postMessage(data, to) { posted.push({ data, to }); setTimeout(() => deliver(win, data, win), 0); },
  };
  return win;
}
/** A message event on win, as if `source` (a window) had posted it from `origin`. */
function deliver(win, data, source, origin = win.location.origin) {
  const e = new Event('message');
  Object.assign(e, { data, source, origin });
  win.target.dispatchEvent(e);
}
/** The extension's content script in the same window: answers the first ask with wait, then hands over `file`. */
function extension(win, { file = pdf(), token = T, answer = true, send = true, delay = 5 } = {}) {
  win.addEventListener('message', function on(e) {
    if (e.source !== win || !e.data || e.data.type !== 'handoff:ready' || e.data.token !== token) return;
    win.removeEventListener('message', on);
    if (answer) deliver(win, { type: 'handoff:wait', token }, win);
    if (send) setTimeout(() => deliver(win, { type: 'handoff:file', token, file }, win), delay);
  });
}

test('the token: 32 lower-case hex digits in ?handoff=, taken out of the address with the rest kept', () => {
  assert.equal(PARAM, 'handoff');
  assert.equal(tokenOf(`${ORIGIN}/pdf/?tool=edit&handoff=${T}`), T);
  for (const bad of ['A'.repeat(32), 'a'.repeat(31), 'a'.repeat(33), 'g'.repeat(32), '']) assert.equal(tokenOf(`${ORIGIN}/pdf/?handoff=${bad}`), null, bad);
  assert.equal(tokenOf(`${ORIGIN}/pdf/`), null);
  assert.equal(tokenOf('not a url'), null);
  assert.equal(withoutToken(`${ORIGIN}/pdf/?tool=edit&handoff=${T}#p2`), '/pdf/?tool=edit#p2');
  assert.equal(withoutToken(`${ORIGIN}/photo/?handoff=${T}`), '/photo/');
});

test('a message is taken only from this window and origin, with the token, in the right shape, with a PDF, PNG or JPEG', () => {
  const win = page(), other = page();
  const ev = (data, source = win, origin = ORIGIN) => ({ data, source, origin });
  assert.deepEqual(check(ev({ type: 'handoff:wait', token: T }), win, T), { kind: 'wait' });
  assert.deepEqual(check(ev({ type: 'handoff:fail', token: T, reason: 'gone' }), win, T), { kind: 'fail', reason: 'gone' });
  const f = pdf();
  assert.equal(check(ev({ type: 'handoff:file', token: T, file: f }), win, T).file, f);
  const png = new File([new Uint8Array([137, 80, 78, 71])], 'a.png', { type: 'image/png' }), jpg = new File([new Uint8Array([255, 216])], 'a.jpg', { type: 'image/jpeg' });
  assert.equal(check(ev({ type: 'handoff:file', token: T, file: png }), win, T).kind, 'file');
  assert.equal(check(ev({ type: 'handoff:file', token: T, file: jpg }), win, T).kind, 'file');
  const refused = {
    'another window (a frame, an opener)': ev({ type: 'handoff:file', token: T, file: f }, other),
    'no window': ev({ type: 'handoff:file', token: T, file: f }, null),
    'another origin': ev({ type: 'handoff:file', token: T, file: f }, win, 'https://evil.test'),
    'another token': ev({ type: 'handoff:file', token: 'b'.repeat(32), file: f }),
    'no token': ev({ type: 'handoff:file', file: f }),
    'the page\'s own ask': ev({ type: 'handoff:ready', token: T }),
    'another type': ev({ type: 'something', token: T, file: f }),
    'not an object': ev('handoff:file'),
    'an array': ev([{ type: 'handoff:file', token: T, file: f }]),
    'no file': ev({ type: 'handoff:file', token: T }),
    'an address, not a file': ev({ type: 'handoff:file', token: T, file: 'https://evil.test/x.pdf' }),
    'a page (HTML)': ev({ type: 'handoff:file', token: T, file: new File(['<script>'], 'x.html', { type: 'text/html' }) }),
    'an SVG': ev({ type: 'handoff:file', token: T, file: new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }) }),
    'an empty file': ev({ type: 'handoff:file', token: T, file: new File([], 'x.pdf', { type: 'application/pdf' }) }),
    'a file over the limit': ev({ type: 'handoff:file', token: T, file: { name: 'x.pdf', type: 'application/pdf', size: MAX_BYTES + 1, arrayBuffer() {} } }),
  };
  for (const [why, e] of Object.entries(refused)) assert.equal(check(e, win, T), null, why);
  assert.equal(check(ev({ type: 'handoff:wait', token: T }), win, null), null, 'a page without a token takes nothing');
});

test('the file name has no folders or control characters and keeps its type\'s extension', () => {
  assert.equal(nameOf(pdf('Report 2026.pdf')), 'Report 2026.pdf');
  assert.equal(nameOf(pdf('../../etc/passwd')), 'passwd.pdf');
  assert.equal(nameOf(pdf('a\\b\\c.pdf')), 'c.pdf');
  assert.equal(nameOf(pdf('bad\u0000\u001fname')), 'badname.pdf');
  assert.equal(nameOf(pdf('')), 'capture.pdf');
  assert.equal(nameOf(new File([new Uint8Array(1)], 'shot', { type: 'image/png' })), 'shot.png');
  assert.equal(nameOf(pdf('x'.repeat(300) + '.pdf')).length, 120 + '.pdf'.length);
});

test('the exchange: the page asks its own window, the answer stops the asking, the file is taken once', async () => {
  const win = page(), f = pdf('Example page.pdf');
  extension(win, { file: f });
  const got = await receive({ win, token: T, wait: 1000, limit: 1000, every: 20 });
  assert.equal(got, f);
  const asks = win.posted.filter((p) => p.data.type === 'handoff:ready');
  assert.ok(asks.length >= 1 && asks.every((p) => p.to === ORIGIN && p.data.token === T), 'asked of this origin only, with the token');
  const n = asks.length;
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(win.posted.filter((p) => p.data.type === 'handoff:ready').length, n, 'no more asking once answered');
});

test('a file from another window, or a second file, is not taken; an unsafe name is made safe', async () => {
  const win = page(), other = page();
  win.addEventListener('message', function on(e) {
    if (e.source !== win || !e.data || e.data.type !== 'handoff:ready') return;
    win.removeEventListener('message', on);
    deliver(win, { type: 'handoff:wait', token: T }, win);
    deliver(win, { type: 'handoff:file', token: T, file: pdf('from-a-frame.pdf') }, other);
    setTimeout(() => deliver(win, { type: 'handoff:file', token: T, file: pdf('../x/real') }, win), 10);
    setTimeout(() => deliver(win, { type: 'handoff:file', token: T, file: pdf('second.pdf') }, win), 20);
  });
  const got = await receive({ win, token: T, wait: 1000, limit: 1000, every: 20 });
  assert.equal(got.name, 'real.pdf');
  assert.equal(got.type, 'application/pdf');
});

test('nothing answers (no extension, an old link), it fails, or the file never comes: null, and it stops listening', async () => {
  const quiet = page();
  const t0 = Date.now();
  assert.equal(await receive({ win: quiet, token: T, wait: 120, every: 20 }), null);
  assert.ok(Date.now() - t0 < 1000);
  const failing = page();
  failing.addEventListener('message', (e) => { if (e.data && e.data.type === 'handoff:ready') deliver(failing, { type: 'handoff:fail', token: T, reason: 'closed' }, failing); });
  assert.equal(await receive({ win: failing, token: T, wait: 1000, every: 20 }), null);
  const slow = page();
  extension(slow, { send: false });
  assert.equal(await receive({ win: slow, token: T, wait: 1000, limit: 60, every: 20 }), null);
  assert.equal(await receive({ win: page(), token: 'nope' }), null, 'a malformed token asks nothing');
});
