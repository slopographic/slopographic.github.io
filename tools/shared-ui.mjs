#!/usr/bin/env node
// Rule 8, one look: app code uses the shared UI modules instead of a copy of its own:
//   P1 a native alert / confirm / prompt (use SlopUI.alert / confirm / prompt; a file that defines a function of that
//      name, or takes it from SlopUI, calls its own)
//   P2 a role=menu of its own (use SlopUI.menu, SlopCtx.bind, SlopMenuButton or SlopMenuBar)
//   P3 a modal of its own: aria-modal, <dialog>, showModal() (use SlopUI.dialog)
//   P4 a role=tablist of its own, in an app that never uses SlopTabs (shared/biz/router.js mounts it for the records
//      apps), outside a page that loads SlopDocTabs (use SlopTabs for views, SlopDocTabs for open documents)
//   P5 a script that paints data-theme itself and never calls SlopTheme.set / apply (the <head> boot snippets in a page
//      are allowed: they must paint before the first frame)
// Scope: the apps' own .js, .mjs and .html; not shared/, shell/ (the shared chrome), vendor/, tests/, tools/, the legacy
// photoslop/classic/, the i18n tables, getting-started, about and other landing pages, or minified files. Comment lines
// pass, and so do matches in a CSS selector ([role="menu"]) or, for P1, in a string. A line that must stay says why with
// a "ui-ok: <why>" comment.
// A ratchet: tools/shared-ui-baseline.json holds each file's count per pattern on the day the rule started. Rule 8 of
// tools/check-rules.mjs fails only when a file's count rises above its baseline (a file not in it: above 0). A fix lowers
// the count; then rewrite the baseline:
//   node tools/shared-ui.mjs              every tracked file: the problems over the baseline
//   node tools/shared-ui.mjs --baseline   write tools/shared-ui-baseline.json from every tracked file
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BASELINE = 'tools/shared-ui-baseline.json';
const SKIP = /^(shared|shell|vendor|tests|tools|brand|mobile|desktop|home|apps|all-tools|best|compare|how-it-works|privacy|slop-365|creative-slop-pro|photoslop\/classic)\/|(^|\/)(i18n|getting-started|about|node_modules)\/|\.min\.js$/;
/** A page of a built site's language copy (sv/pdf/index.html beside pdf/index.html, made by the white-label build): its
 * original is read, so the copy is not. */
export const isLangCopy = (f, has = (x) => existsSync(path.join(ROOT, x))) => { const m = /^[a-z]{2}(?:-[A-Z]{2})?\/(.+\/.+)$/.exec(f); return !!m && has(m[1]); };
/** Files rule 8 reads: the apps' own scripts and pages (a page at the root is a landing page). */
export const inScope = (f, has) => /\.(m?js|html)$/.test(f) && f.includes('/') && !SKIP.test(f) && !isLangCopy(f, has);

const DIALOG = /(?<![\w$.])(?:(?:window|globalThis|self)\.)?(alert|confirm|prompt)\s*\(/;
// P4 passes in an app that mounts SlopTabs (or whose page loads it, or shared/biz/router.js, which mounts it), and in a
// page that loads SlopDocTabs (its strip). SlopDocTabs elsewhere in the app does not excuse a tablist of views.
const USES_TABS = /SlopTabs\.mount\(|shared\/ui\/tabs\.js|shared\/biz\/router\.js/;
const DOC_TABS = /shared\/doctabs\//;
export const PATTERNS = [
  { id: 'P1', re: DIALOG, code: true, why: 'a native $1() (use SlopUI.alert / confirm / prompt, shared/slopui.js)' },
  { id: 'P2', re: /role["']?\s*[:=,]\s*\\?["']menu["']|setAttribute\(\s*["']role["']\s*,\s*["']menu["']\)/, why: 'a menu of its own (use SlopUI.menu, SlopCtx.bind, SlopMenuButton or SlopMenuBar: shared/slopui.js, shared/ctxmenu.js, shared/ui/menubutton.js, shared/menubar/menubar.js)' },
  { id: 'P3', re: /aria-modal|\.showModal\(|<dialog\b|createElement\(\s*["']dialog["']\)/, why: 'a modal of its own (use SlopUI.dialog, shared/slopui.js)' },
  { id: 'P4', re: /role["']?\s*[:=,]\s*\\?["']tablist["']|setAttribute\(\s*["']role["']\s*,\s*["']tablist["']\)/, app: USES_TABS, page: DOC_TABS, why: 'a tablist of its own (use SlopTabs for views, shared/ui/tabs.js, or SlopDocTabs for open documents, shared/doctabs/)' },
  { id: 'P5', re: /setAttribute\(\s*["']data-theme["']|dataset\.theme\s*=(?!=)/, js: true, file: /SlopTheme\.(set|apply)\(/, why: 'paints data-theme itself (use SlopTheme.set, shared/theme/theme.js)' },
];
const SELECTOR = /\[\s*(?:role|aria-modal)\s*(?:[~|^$*]?=\s*(?:\\?"[^"\]]*\\?"|\\?'[^'\]]*\\?'|[^\]\s]*)\s*)?\]/g;
const STRING = /(['"`])(?:\\.|(?!\1)[^\\])*\1/g;

/** The line without its trailing // comment: [the code with strings blanked, the code as written]. */
function split(line) {
  const code = line.replace(STRING, (s) => s[0] + ' '.repeat(s.length - 2) + s[0]);
  const at = code.search(/(^|[^:\\])\/\/(?!\/)/);   // not a URL's ://
  if (at < 0) return [code, line];
  const cut = at + (code[at] === '/' ? 0 : 1);
  return [code.slice(0, cut), line.slice(0, cut)];
}
/** The names a file defines or binds itself: function confirm(, const confirm =, { confirm } = SlopUI, a confirm(x) { method. */
function ownName(text, name) {
  return new RegExp(`\\bfunction\\s*\\*?\\s+${name}\\s*\\(|\\b(?:const|let|var)\\s+${name}\\s*=|\\{[^}]*\\b${name}\\b[^}]*\\}\\s*=|^\\s*(?:async\\s+)?${name}\\s*\\([^)]*\\)\\s*\\{`, 'm').test(text);
}

/** The rule 8 matches in one file: [{ line, id, why }]. appText(app): the text of the app's other files, for P4 (an app
 * that uses SlopTabs may keep a tablist of its own); without it P4 looks at the file alone. */
export function sharedUiProblems(f, text, { appText = null } = {}) {
  if (!inScope(f)) return [];
  const out = [], js = /\.m?js$/.test(f);
  text = String(text);
  text.split('\n').forEach((l, i) => {
    const s = l.trim();
    if (s.startsWith('//') || s.startsWith('*') || s.startsWith('/*') || s.startsWith('<!--')) return;
    if (/\bui-ok:/.test(l)) return;
    const [code, raw] = split(l);
    for (const p of PATTERNS) {
      if (p.js && !js) continue;
      const m = p.re.exec(p.code ? code : raw.replace(SELECTOR, ''));
      if (!m) continue;
      if (p.id === 'P1' && ownName(text, m[1])) continue;
      if (p.file && p.file.test(text)) continue;
      if (p.page && !js && p.page.test(text)) continue;
      if (p.app && (p.app.test(text) || (appText && p.app.test(appText(f.split('/')[0]))))) continue;
      out.push({ line: i + 1, id: p.id, why: p.why.replace('$1', m[1] || '') });
    }
  });
  return out;
}
/** A file's count per pattern: { P1: n, … } (only the patterns it has). */
export function countOf(problems) { const c = {}; for (const p of problems) c[p.id] = (c[p.id] || 0) + 1; return c; }
/** The problems of a file over its baseline: every match of a pattern whose count is above the file's baseline for it. */
export function overBaseline(f, problems, baseline) {
  const c = countOf(problems), b = (baseline && baseline[f]) || {};
  return problems.filter((p) => c[p.id] > (b[p.id] || 0)).map((p) => ({ ...p, count: c[p.id], base: b[p.id] || 0 }));
}
export const message = (f, p) => `${f}:${p.line}: ${p.why}; ${p.count} in this file, ${p.base} in the baseline (${BASELINE}). A line that must stay says why with a "ui-ok:" comment.`;

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const readRepo = (f) => (existsSync(path.join(ROOT, f)) ? readFileSync(path.join(ROOT, f), 'utf8') : null);
/** The committed baseline ({} when there is none). */
export function loadBaseline(read = readRepo) { const s = read(BASELINE); return s ? JSON.parse(s) : {}; }
/** appText for sharedUiProblems: an app's scripts and pages as one text, read once (files: every tracked path). */
export function appTexts(files, read = readRepo) {
  const memo = new Map();
  return (app) => {
    if (!memo.has(app)) memo.set(app, files.filter((f) => f.startsWith(app + '/') && /\.(m?js|html)$/.test(f) && !/\/i18n\//.test(f)).map((f) => read(f) || '').join('\n'));
    return memo.get(app);
  };
}
/** Today's counts over a list of files: { file: { P1: n, … } }, sorted by file. */
export function freshCounts(files, read = readRepo, appText = appTexts(files, read)) {
  const out = {};
  for (const f of [...files].sort()) {
    if (!inScope(f)) continue;
    const text = read(f);
    if (text == null) continue;
    const c = countOf(sharedUiProblems(f, text, { appText }));
    if (Object.keys(c).length) out[f] = c;
  }
  return out;
}

function main(argv) {
  const files = git('ls-files');
  if (argv[0] === '--baseline') {
    const counts = freshCounts(files);
    const rows = Object.entries(counts).map(([f, c]) => `  ${JSON.stringify(f)}: ${JSON.stringify(c)}`);   // one file a line
    writeFileSync(path.join(ROOT, BASELINE), rows.length ? `{\n${rows.join(',\n')}\n}\n` : '{}\n');
    const n = Object.values(counts).reduce((s, c) => s + Object.values(c).reduce((a, b) => a + b, 0), 0);
    console.log(`shared-ui: ${BASELINE} written: ${n} lines in ${Object.keys(counts).length} files`);
    return 0;
  }
  const baseline = loadBaseline(), appText = appTexts(files);
  let n = 0;
  for (const f of files.filter((x) => inScope(x))) {
    const text = readRepo(f);
    if (text == null) continue;
    for (const p of overBaseline(f, sharedUiProblems(f, text, { appText }), baseline)) { console.error(message(f, p)); n++; }
  }
  console.log(`shared-ui: ${n} problem${n === 1 ? '' : 's'}`);
  return n ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
