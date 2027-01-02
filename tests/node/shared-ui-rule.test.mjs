// Rule 8 of the file rules, one look (tools/shared-ui.mjs): app code uses the shared UI modules, not a native dialog, a
// menu, modal or tablist of its own, or a data-theme write of its own. Each pattern, the skips (comments, selectors,
// strings, a function of the same name, the ui-ok: marker), the app-level SlopTabs exemption, the ratchet against
// tools/shared-ui-baseline.json, and that the committed baseline holds no more than a fresh count.
// Covers: tools/shared-ui.mjs, tools/shared-ui-baseline.json, tools/check-rules.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inScope, sharedUiProblems, overBaseline, countOf, freshCounts, loadBaseline, message, BASELINE } from '../../tools/shared-ui.mjs';
import { check } from '../../tools/check-rules.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ids = (f, text, o) => sharedUiProblems(f, text, o).map((p) => p.id + ':' + p.line);
const one = (text, f = 'app/js/x.js', o) => ids(f, text, o);

test('scope: the apps\' own scripts and pages; not shared code, tests, tools, legacy, tables or landing pages', () => {
  for (const f of ['pdf/js/find/replace-ui.js', 'remix/index.html', 'x/y.mjs', 'photoslop/js/ui/chrome.js']) assert.ok(inScope(f), f);
  // a built site's language copy is read through its original, and only when the original is there
  const has = (x) => x === 'remix/index.html';
  assert.equal(inScope('sv/remix/index.html', has), false); assert.equal(inScope('en/remix/index.html', has), false);
  assert.equal(inScope('sv/other/index.html', has), true); assert.equal(inScope('qr/index.html', has), true);
  for (const f of ['shared/slopui.js', 'shell/shell.js', 'vendor/a/b.js', 'tests/pdf/a.js', 'tools/x.mjs', 'photoslop/classic/js/a.js',
    'pdf/i18n/en/app.js', 'pdf/getting-started/index.html', 'todo/about/index.html', 'best/free-pdf/index.html', 'index.html',
    'pdf/js/a.min.js', 'pdf/css/a.css']) assert.ok(!inScope(f), f);
});

test('P1: a native alert, confirm or prompt, bare or on window; SlopUI\'s and a method of another object pass', () => {
  assert.deepEqual(one('alert("x");\nif (window.confirm(q)) go();\nconst n = globalThis.prompt("n");'), ['P1:1', 'P1:2', 'P1:3']);
  assert.deepEqual(one('SlopUI.confirm(q);\nui.alert(x);\nawait U.prompt("n");\nnotConfirm(x);'), []);
  assert.match(sharedUiProblems('app/js/x.js', 'confirm(q)')[0].why, /native confirm\(\).*SlopUI\.alert \/ confirm \/ prompt/);
});

test('P1: a file with a function of that name, or that takes it from SlopUI, calls its own', () => {
  assert.deepEqual(one('function confirm(q) { return SlopUI.confirm(q); }\nif (await confirm("x")) go();'), []);
  assert.deepEqual(one('const { alert, confirm } = SlopUI;\nconfirm(q);'), []);
  assert.deepEqual(one('const prompt = (q) => SlopUI.prompt(q);\nprompt(q);'), []);
  assert.deepEqual(one('const api = {\n  confirm(q) {\n    return x;\n  },\n};'), []);
  // a function of another name does not excuse it
  assert.deepEqual(one('function ask(q) { return confirm(q); }'), ['P1:1']);
});

test('P2: a role=menu of its own, in markup, an object or setAttribute; a selector passes', () => {
  assert.deepEqual(one('box.innerHTML = \'<div role="menu">\';\nel({ role: \'menu\' });\nm.setAttribute(\'role\', \'menu\');'), ['P2:1', 'P2:2', 'P2:3']);
  assert.deepEqual(one('<ul role="menu" class="m"></ul>', 'app/index.html'), ['P2:1']);
  assert.deepEqual(one('const open = document.querySelector(\'[role="menu"]\');\nif (e.target.closest("[role=menu]")) return;'), []);
  assert.deepEqual(one('b.setAttribute(\'aria-haspopup\', \'menu\');\nitem.role = \'menuitem\';'), []);
  assert.match(sharedUiProblems('app/js/x.js', 'el({ role: "menu" })')[0].why, /SlopUI\.menu, SlopCtx\.bind, SlopMenuButton or SlopMenuBar/);
});

test('P3: a modal of its own: aria-modal, <dialog>, showModal(), createElement("dialog"); a selector passes', () => {
  assert.deepEqual(one('d.setAttribute(\'aria-modal\', \'true\');\nd.showModal();\nconst d = document.createElement("dialog");'), ['P3:1', 'P3:2', 'P3:3']);
  assert.deepEqual(one('<dialog id="set"><p>Hi</p></dialog>', 'app/index.html'), ['P3:1']);
  assert.deepEqual(one('if (document.querySelector(\'[aria-modal="true"]\')) return;\nconst open = q("[aria-modal]");'), []);
  assert.match(sharedUiProblems('app/js/x.js', 'd.showModal()')[0].why, /SlopUI\.dialog, shared\/slopui\.js/);
});

test('P4: a tablist of its own, unless the app mounts SlopTabs or the page loads SlopDocTabs', () => {
  const tabs = 'bar.innerHTML = \'<div role="tablist">\';\nbar.setAttribute(\'role\', \'tablist\');';
  assert.deepEqual(one(tabs), ['P4:1', 'P4:2']);
  assert.deepEqual(one('<nav role="tablist"></nav>', 'app/index.html'), ['P4:1']);
  // the app-level exemption: another file of the same app mounts SlopTabs, loads shared/ui/tabs.js or the records router
  for (const other of ['SlopTabs.mount(el, views);', '<script src="../shared/ui/tabs.js"></script>', '<script src="../shared/biz/router.js"></script>']) {
    const appText = (app) => (app === 'app' ? other : '');
    assert.deepEqual(one(tabs, 'app/js/x.js', { appText }), [], other);
    assert.deepEqual(one(tabs, 'other/js/x.js', { appText }), ['P4:1', 'P4:2'], 'another app: ' + other);
  }
  // SlopDocTabs in the app does not excuse a tablist of views; a page that loads its strip may keep its markup
  assert.deepEqual(one(tabs, 'app/js/x.js', { appText: () => 'SlopDocTabs.mount(el, adapter);' }), ['P4:1', 'P4:2']);
  assert.deepEqual(one('<script src="../shared/doctabs/tabs.js"></script>\n<div role="tablist"></div>', 'app/index.html'), []);
  assert.match(sharedUiProblems('app/js/x.js', tabs)[0].why, /SlopTabs for views.*SlopDocTabs for open documents/);
});

test('P5: a script that paints data-theme and never calls SlopTheme.set or apply; a page\'s boot snippet passes', () => {
  assert.deepEqual(one('root.setAttribute(\'data-theme\', dark ? "dark" : "light");\ndocument.documentElement.dataset.theme = v;'), ['P5:1', 'P5:2']);
  assert.deepEqual(one('if (root.dataset.theme === "dark") x();\nconst v = root.getAttribute("data-theme");'), []);
  assert.deepEqual(one('SlopTheme.set(v);\nroot.dataset.theme = v;'), []);
  assert.deepEqual(one('<script>document.documentElement.setAttribute("data-theme", t);</script>', 'app/index.html'), []);
  assert.match(sharedUiProblems('app/js/x.js', 'r.dataset.theme = v')[0].why, /SlopTheme\.set, shared\/theme\/theme\.js/);
});

test('comment lines, trailing comments and strings pass; a ui-ok: line passes', () => {
  assert.deepEqual(one('// alert(x) and role="menu" are not ours\n * d.showModal() in a doc comment\n/* confirm(q) */'), []);
  assert.deepEqual(one('<!-- <dialog> was here -->', 'app/index.html'), []);
  assert.deepEqual(one('go(); // the old confirm(q) is gone\nconst url = "https://x.test/a"; alert(x);'), ['P1:2']);
  assert.deepEqual(one('const tip = "Press OK to confirm(yes)";\nlog(`never alert(${x})`);'), []);
  assert.deepEqual(one('d.showModal();   // ui-ok: the print preview must be a native top-layer dialog'), []);
  assert.deepEqual(one('confirm(q);   /* ui-ok: before the shared UI loads */'), []);
});

test('the ratchet: a file fails only above its baseline count for a pattern; a new file above 0', () => {
  const p = sharedUiProblems('app/js/x.js', 'alert(a);\nalert(b);\nd.showModal();');
  assert.deepEqual(countOf(p), { P1: 2, P3: 1 });
  assert.deepEqual(overBaseline('app/js/x.js', p, { 'app/js/x.js': { P1: 2, P3: 1 } }), []);
  assert.deepEqual(overBaseline('app/js/x.js', p, { 'app/js/x.js': { P1: 3, P3: 2 } }), [], 'a fix lowers the count');
  assert.deepEqual(overBaseline('app/js/x.js', p, { 'app/js/x.js': { P1: 1, P3: 1 } }).map((x) => x.id + ':' + x.line), ['P1:1', 'P1:2']);
  assert.deepEqual(overBaseline('app/js/x.js', p, {}).map((x) => x.id), ['P1', 'P1', 'P3']);
  const msg = message('app/js/x.js', overBaseline('app/js/x.js', p, {})[2]);
  assert.match(msg, /^app\/js\/x\.js:3: a modal of its own \(use SlopUI\.dialog, shared\/slopui\.js\); 1 in this file, 0 in the baseline/);
  assert.match(msg, /ui-ok:/);
});

test('check() runs rule 8 against the baseline it is given', () => {
  const files = { 'app/js/a.js': 'confirm(q);\n', 'app/js/b.js': 'confirm(q);\n' };
  const read = (f) => (f in files ? files[f] : null);
  const p = check(['app/js/a.js', 'app/js/b.js'], { read, baseline: { 'app/js/a.js': { P1: 1 } }, appText: () => '' });
  assert.deepEqual(p.map((x) => [x.file, x.rule]), [['app/js/b.js', 'shared-ui']]);
  assert.match(p[0].message, /SlopUI\.alert \/ confirm \/ prompt/);
  assert.deepEqual(check(['app/js/b.js'], { read, ui: false }), []);
});

test('the committed baseline is never larger than a fresh count (after a fix: node tools/shared-ui.mjs --baseline)', () => {
  const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  const read = (f) => (existsSync(path.join(ROOT, f)) ? readFileSync(path.join(ROOT, f), 'utf8') : null);
  const base = loadBaseline(read), fresh = freshCounts(files, read);
  assert.ok(Object.keys(base).length, BASELINE + ' is there');
  for (const [f, c] of Object.entries(base)) for (const [id, n] of Object.entries(c)) {
    const now = (fresh[f] && fresh[f][id]) || 0;
    assert.ok(n <= now, `${f}: ${id} is ${n} in ${BASELINE} but ${now} now; run node tools/shared-ui.mjs --baseline`);
  }
  // and every file is within it (what check-rules --all enforces)
  for (const [f, c] of Object.entries(fresh)) for (const [id, n] of Object.entries(c)) assert.ok(n <= ((base[f] || {})[id] || 0), `${f}: ${id} ${n} over the baseline`);
});
