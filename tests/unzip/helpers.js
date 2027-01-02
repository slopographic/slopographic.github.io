/* Slop Unzip test helpers (tests/unzip/*.test.html): the app in the page's #app iframe, its rows, keys and buttons as a
 * person uses them, files from tests/unzip/fixtures.js handed to the shared intake, downloads caught, and a folder on
 * "disk" (an in-memory stand-in for showDirectoryPicker). Classic script; sets window.UZTest. */
(function () {
  'use strict';
  const { waitFor, sleep } = SlopTest;
  const f = () => document.getElementById('app');
  const W = () => f().contentWindow, doc = () => W().document;
  const q = (sel) => doc().querySelector(sel), qa = (sel) => [...doc().querySelectorAll(sel)];
  /** Loads the page fresh at a size (phone: 390 wide) and in a language, and waits for its boot. Without a language it
   *  opens in English, also in a build that starts in another one (SlopTest.english stores English as the choice). */
  async function open({ width = 1280, height = 800, lang = null } = {}) {
    try { localStorage.removeItem('slopunzip.settings'); if (lang) localStorage.setItem('slop-profile', JSON.stringify({ v: 1, data: { lang: { mode: lang } } })); else { localStorage.removeItem('slop-profile'); SlopTest.english(); } } catch (e) { /* storage blocked */ }
    f().style.width = width + 'px'; f().style.height = height + 'px';
    f().src = 'about:blank';
    await waitFor(() => f().contentWindow && f().contentWindow.location.href === 'about:blank', { timeout: 5000 });
    f().src = '../../unzip/index.html';
    await waitFor(() => { try { const w = W(); return w.location.pathname.endsWith('/unzip/index.html') && w.document.body.classList.contains('ready') && w.SlopUnzip && w.SlopUnzip.actions && w.SlopCmd; } catch (e) { return false; } }, { timeout: 30000 });
    await sleep(80);
    return W();
  }
  const rows = () => qa('.uz-row:not([hidden])').sort((a, b) => Number(a.dataset.i) - Number(b.dataset.i));
  /** The names on the rows in sight, in order (a search's rows without their folder). */
  const names = () => rows().map((r) => r.querySelector('.uz-name').firstChild.textContent);
  const row = (name) => rows().find((r) => r.querySelector('.uz-name').firstChild.textContent === name) || null;
  const current = () => { const r = q('.uz-row.is-current'); return r ? r.querySelector('.uz-name').firstChild.textContent : null; };
  function key(k, o = {}) { q('#uz-tree').dispatchEvent(new (W().KeyboardEvent)('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o))); }
  function typeIn(el, value) { el.value = value; el.dispatchEvent(new (W().Event)('input', { bubbles: true })); el.dispatchEvent(new (W().Event)('change', { bubbles: true })); }
  const type = (sel, value) => typeIn(q(sel), value);
  const button = (root, label) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === label) || null;
  /** The zone's "Try it with a sample": the sample ZIP opens, its tree shows. */
  async function sample(label = 'Try it with a sample') {
    const b = await waitFor(() => button(q('#uz-drop'), label));
    b.click();
    await waitFor(() => rows().length > 3 && q('#uz-extract'), { timeout: 30000 });
  }
  /** A fixture as a File of the page, handed to the intake (as a drop or Open would). */
  async function take(name, fileName) {
    const bin = atob(UZFixtures[name]), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return W().SlopIntake.take([new (W().File)([bytes], fileName)], { to: 'unzip' });
  }
  /** Every SlopUI.download from now on: [{ blob, name }] (nothing reaches the browser's downloads). */
  function catchDownloads() { const got = []; W().SlopUI.download = (blob, name) => got.push({ blob, name }); return got; }
  /** showDirectoryPicker answered by a folder in memory: files: Map(path → Blob), dirs: Set(path/). */
  function fakeDisk(name = 'Downloads') {
    const store = { files: new Map(), dirs: new Set() }, w = W();
    const dir = (dname, prefix) => ({
      kind: 'directory', name: dname,
      async getDirectoryHandle(n, o = {}) { const p = prefix + n + '/'; if (!store.dirs.has(p)) { if (!o.create) throw new w.DOMException('missing', 'NotFoundError'); store.dirs.add(p); } return dir(n, p); },
      async getFileHandle(n, o = {}) {
        const p = prefix + n;
        if (!store.files.has(p)) { if (!o.create) throw new w.DOMException('missing', 'NotFoundError'); store.files.set(p, null); }
        return { kind: 'file', name: n, async createWritable() { const parts = []; return new w.WritableStream({ write(c) { parts.push(c); }, close() { store.files.set(p, new w.Blob(parts)); } }); } };
      },
    });
    w.showDirectoryPicker = async () => dir(name, '');
    return store;
  }
  /** The words a person sees or hears: the text, titles, labels and placeholders. */
  function visible() {
    const out = [doc().body.innerText];
    for (const el of doc().querySelectorAll('[title], [aria-label], [placeholder]')) out.push(el.getAttribute('title') || '', el.getAttribute('aria-label') || '', el.getAttribute('placeholder') || '');
    return out.join('\n');
  }
  window.UZTest = { open, W, doc, q, qa, rows, names, row, current, key, type, typeIn, button, sample, take, catchDownloads, fakeDisk, visible };
})();
