/* A file handed over by a browser extension (the page capture extension: "Open in PDF editor", "Open in image editor").
 * ES module, loaded by shared/intake/sources.js only when the page's address carries ?handoff=<token>; SlopIntake.launch
 * then takes the file like any other launch (source 'launch'). The protocol (HANDOFF.md, "From a browser extension"):
 *   1. The extension opens <app page>?handoff=<token> (32 lower-case hex digits) on this site; its content script for this
 *      origin reads the token at document_start. sources.js takes the token out of the address at once.
 *   2. The page, ready for files, posts { type: 'handoff:ready', token } to its own window every 250 ms.
 *   3. The content script answers { type: 'handoff:wait', token } at once, then { type: 'handoff:file', token, file }
 *      (a File) or { type: 'handoff:fail', token, reason }.
 * Only a message from this very window (event.source, so never another frame or window) and this origin, with the
 * token of the address, of that shape and a PDF, PNG or JPEG of at most MAX_BYTES, is taken, once. Nothing is fetched:
 * the file is the message. No answer within `wait` (no extension, an old link) or no file within `limit`: nothing.
 * Tested by tests/node/intake-handoff.test.mjs and tests/intake/handoff.test.html. */

export const PARAM = 'handoff';
export const TYPES = Object.freeze(['application/pdf', 'image/png', 'image/jpeg']);
export const MAX_BYTES = 512 * 1024 * 1024;
const TOKEN = /^[0-9a-f]{32}$/;

/** The token in an address, or null when it has none or a malformed one. */
export function tokenOf(href) {
  try { const t = new URL(String(href)).searchParams.get(PARAM); return t && TOKEN.test(t) ? t : null; } catch (e) { return null; }
}

/** The address without its hand-off parameter (the rest kept as it was). */
export function withoutToken(href) {
  const u = new URL(String(href));
  u.searchParams.delete(PARAM);
  return u.pathname + u.search + u.hash;
}

const isFile = (f) => !!f && typeof f === 'object' && typeof f.arrayBuffer === 'function' && typeof f.size === 'number' && typeof f.type === 'string' && typeof f.name === 'string';

/** What a message event is for this hand-off: { kind: 'wait' }, { kind: 'fail', reason }, { kind: 'file', file }, or
 * null for anything else (another window or origin, another token, another shape, a file of a type or size not taken). */
export function check(e, win, token) {
  if (!e || !win || e.source !== win || e.origin !== win.location.origin || !token) return null;
  const d = e.data;
  if (!d || typeof d !== 'object' || Array.isArray(d) || d.token !== token || typeof d.type !== 'string') return null;
  if (d.type === 'handoff:wait') return { kind: 'wait' };
  if (d.type === 'handoff:fail') return { kind: 'fail', reason: String(d.reason || '').slice(0, 200) };
  if (d.type !== 'handoff:file') return null;
  const f = d.file;
  if (!isFile(f) || !TYPES.includes(f.type) || !(f.size > 0) || f.size > MAX_BYTES) return null;
  return { kind: 'file', file: f };
}

/** A safe file name: no folders, no control characters, at most 120 characters; the type's extension when it has none. */
export function nameOf(file) {
  const ext = { 'application/pdf': '.pdf', 'image/png': '.png', 'image/jpeg': '.jpg' }[file.type] || '';
  let n = String(file.name || '').split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120);
  if (!n) n = 'capture' + ext;
  else if (ext && !/\.[a-z0-9]{2,4}$/i.test(n)) n += ext;
  return n;
}

/** Asks for the file and resolves it (a File, renamed safely when needed), or null. o: { win (default window), token,
 * wait (ms for the first answer, default 4000), limit (ms for the file after it, default 180000), every (ms between asks,
 * default 250) }. */
export function receive({ win = globalThis.window, token, wait = 4000, limit = 180000, every = 250 } = {}) {
  return new Promise((resolve) => {
    if (!win || !token || !TOKEN.test(token)) { resolve(null); return; }
    let answered = false, over = false, timer = 0, ping = 0;
    const end = (v) => {
      if (over) return;
      over = true;
      clearInterval(ping); clearTimeout(timer);
      win.removeEventListener('message', on);
      resolve(v);
    };
    function on(e) {
      const m = check(e, win, token);
      if (!m) return;
      if (m.kind === 'file') {
        const f = m.file, name = nameOf(f);
        end(name === f.name ? f : new win.File([f], name, { type: f.type, lastModified: f.lastModified || Date.now() }));
      } else if (m.kind === 'fail') end(null);
      else if (!answered) { answered = true; clearInterval(ping); clearTimeout(timer); timer = setTimeout(() => end(null), limit); }
    }
    win.addEventListener('message', on);
    const ask = () => { if (!answered && !over) win.postMessage({ type: 'handoff:ready', token }, win.location.origin); };
    ask();
    ping = setInterval(ask, every);
    timer = setTimeout(() => end(null), wait);
  });
}
