/* SlopDocTabs.session: keeps an app's open tabs across reloads. Classic script, no network.
 *   const s = SlopDocTabs.session(appId, api, { notice(msg), retry })   // api from SlopDocTabs.mount
 *   await s.restore()   // opens the stored tabs, active one last; with nothing stored, opens one blank tab. -> count restored
 *   await s.flush()     // writes now (also runs on a short delay after each change, and on pagehide)
 *   await s.clear()     // forgets the stored tabs (localStorage and IndexedDB)
 * localStorage 'slop.doctabs.<appId>.v1' = { v: 1, data: { tabs: [{ id, title, w }], active } } and nothing else.
 * Several windows of one app: each tab belongs to the window that has it open (w, its id; the window holds a Web Lock
 * 'slop-doctabs.<appId>.window.<w>' while it is open, and keeps w in sessionStorage across a reload). A window writes
 * only its own tabs and keeps the others listed; a new window opens the tabs of windows that are closed, never those of
 * one still open, so two windows never write over each other. Without Web Locks every stored tab is this window's.
 * IndexedDB 'slop-doctabs', store 'docs': key = tab id, value = adapter.serialize(doc); key '<tab id>:drive' = { id } for
 * a tab linked to a Slop Drive file. Every storage access is wrapped: a blocked storage only turns saving off. A write that
 * fails (a full disk: SlopStorage.handle; anything else: one notice) keeps its edits pending for the next flush, and is
 * tried again by itself after 3, 6, 12 and 24 s (opts.retry: the first wait in ms), so a passing failure heals unseen. */
(function () {
  'use strict';
  /** A word from the shared tables (shared/i18n/ui/en.js), or the English given when SlopI18n or the key is absent. */
  function tr(key, en, vars) { const I = globalThis.SlopI18n; if (I && I.has && I.has(key)) return I.t(key, vars); return vars ? String(en).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : en; }
  const NS = window.SlopDocTabs || (window.SlopDocTabs = {});
  const DB = 'slop-doctabs', STORE = 'docs', SAVE_DELAY = 800;

  /* ----- localStorage (never throws) ----- */
  function lsGet(key) {
    try { const raw = window.localStorage.getItem(key); return raw == null ? null : JSON.parse(raw); } catch (e) { return null; }
  }
  function lsSet(key, val) {
    try { window.localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }
  function lsDel(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* storage blocked */ }
  }

  /* ----- IndexedDB (every call resolves; failures read as "nothing stored") ----- */
  let dbP = null;
  function db() {
    if (!dbP) {
      dbP = new Promise((res, rej) => {
        try {
          const r = window.indexedDB.open(DB, 1);
          r.onupgradeneeded = () => { try { r.result.createObjectStore(STORE); } catch (e) { /* already there */ } };
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
          r.onblocked = () => rej(new Error('blocked'));
        } catch (e) { rej(e); }
      });
      dbP.catch(() => { dbP = null; }); // try again on the next call
    }
    return dbP;
  }
  /** ops: [['put', key, value] | ['delete', key]], one transaction. Resolves { ok, error }: ok when it committed, else the
   * error (a full disk's QuotaExceededError, a DataCloneError from a value that cannot be stored); blocked when it never opened. */
  function idbBatch(ops) {
    return db().then((conn) => new Promise((res) => {
      let tx = null;
      try {
        tx = conn.transaction(STORE, 'readwrite');
        const st = tx.objectStore(STORE);
        tx.oncomplete = () => res({ ok: true });
        tx.onerror = tx.onabort = () => res({ ok: false, error: tx.error });
        for (const [op, key, value] of ops) { if (op === 'put') st.put(value, key); else st.delete(key); }
      } catch (e) {
        try { if (tx) tx.abort(); } catch (e2) { /* already over */ }
        res({ ok: false, error: e });
      }
    })).catch((error) => ({ ok: false, error, blocked: true })); // no database at all (a private window): saving is off
  }
  function idbGet(key) {
    return db().then((conn) => new Promise((res) => {
      try {
        const q = conn.transaction(STORE, 'readonly').objectStore(STORE).get(key);
        q.onsuccess = () => res(q.result);
        q.onerror = () => res(undefined);
      } catch (e) { res(undefined); }
    })).catch(() => undefined);
  }
  /* ----- windows (Web Locks: Safari 15.4+) ----- */
  const LOCKS = (() => { try { return navigator.locks && navigator.locks.query ? navigator.locks : null; } catch (e) { return null; } })();
  const newWin = () => 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  /** Holds lock name while this page is open. Resolves true once held; false when another page holds it (after wait ms). */
  function hold(name, wait) {
    return new Promise((res) => {
      const ac = wait && window.AbortController ? new AbortController() : null, t = ac ? setTimeout(() => ac.abort(), wait) : 0;
      try {
        LOCKS.request(name, ac ? { signal: ac.signal } : { ifAvailable: true }, (lock) => { clearTimeout(t); res(!!lock); return lock ? new Promise(() => {}) : null; }).catch(() => res(false));
      } catch (e) { res(false); }
    });
  }
  /** This page's window id for an app (one per page, shared by its sessions): the one it had before a reload
   * (sessionStorage), unless another open window holds it (a copied tab). -> { me, claimed: Promise<bool> } */
  const claims = new Map();
  function claim(appId, PRE, SKEY) {
    if (claims.has(appId)) return claims.get(appId);
    const c = { me: newWin(), claimed: null };
    c.claimed = !LOCKS ? Promise.resolve(false) : (async () => {
      let was = null; try { was = window.sessionStorage.getItem(SKEY); } catch (e) { /* storage blocked */ }
      // a reload: the old page lets go of it at once. A copied tab (or a frame: one sessionStorage) waits only briefly, since
      // an app gives its tabs about 1.5 s at startup before it opens a launched file (tables/js/ui/storage.js)
      if (was && await hold(PRE + was, 400)) c.me = was;
      else if (!(await hold(PRE + c.me, 0))) return false;
      try { window.sessionStorage.setItem(SKEY, c.me); } catch (e) { /* storage blocked: a reload is a new window */ }
      return true;
    })();
    claims.set(appId, c);
    return c;
  }
  function idbClear() {
    return db().then((conn) => new Promise((res) => {
      try {
        const tx = conn.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).clear();
        tx.oncomplete = () => res(true);
        tx.onerror = tx.onabort = () => res(false);
      } catch (e) { res(false); }
    })).catch(() => false);
  }

  /** session(appId, api, opts): wires the strip to storage. opts.notice(msg) reports a restore problem (default: toast). */
  function session(appId, api, opts = {}) {
    const KEY = 'slop.doctabs.' + appId + '.v1';
    const notice = opts.notice || ((msg) => api.toast(msg));
    const dirty = new Set(); // tab ids whose content must be written at the next flush
    const gone = new Set();  // tab ids closed since the last flush
    let timer = 0, restoring = false, told = false, tries = 0;
    const PRE = 'slop-doctabs.' + appId + '.window.', SKEY = PRE + 'me';
    const win = claim(appId, PRE, SKEY);
    let me = win.me;
    const claimed = win.claimed.then((ok) => { me = win.me; return ok; });
    /** The ids of the windows open now, or null when they cannot be told apart (then every stored tab is this window's). */
    async function liveWindows() {
      if (!(await claimed)) return null;
      try { const q = await LOCKS.query(); return new Set((q.held || []).map((l) => String(l.name)).filter((n) => n.startsWith(PRE) && n !== SKEY).map((n) => n.slice(PRE.length))); } catch (e) { return null; }
    }
    const RETRY = opts.retry || 3000, TRIES = 4;

    function writeIndex() {
      const tabs = api.tabs(), act = tabs.find((t) => t.active), ids = new Set(tabs.map((t) => t.id)), env = lsGet(KEY);
      // the tabs of the other windows (open, or closed and waiting for the next one) stay listed: they are not ours to drop
      const others = LOCKS && env && env.v === 1 && env.data && Array.isArray(env.data.tabs) ? env.data.tabs.filter((x) => x && x.w && x.w !== me && !ids.has(x.id)) : [];
      lsSet(KEY, { v: 1, data: { tabs: others.concat(tabs.map((t) => ({ id: t.id, title: t.title, name: t.name, orig: t.original, w: me }))), active: act ? act.id : null } });
    }

    async function flush() {
      await claimed;   // the window id is settled (a reload takes its old one back)
      clearTimeout(timer); timer = 0;
      if (restoring) return false;
      const ops = [], wrote = [], closed = [...gone];
      for (const id of closed) { ops.push(['delete', id], ['delete', id + ':drive']); }
      gone.clear();
      for (const t of api.tabs()) {
        if (!dirty.has(t.id)) continue;
        dirty.delete(t.id);
        let value;
        try { value = api.adapter.serialize(t.doc); } catch (e) { console.warn('SlopDocTabs: serialize failed', e); continue; }
        wrote.push(t.id);
        ops.push(['put', t.id, value]);
        ops.push(t.driveId ? ['put', t.id + ':drive', { id: t.driveId }] : ['delete', t.id + ':drive']);
      }
      const out = ops.length ? await idbBatch(ops) : { ok: true };
      if (out.ok) { tries = 0; writeIndex(); return true; } // the index names a tab only once its content is stored
      // Not stored: the edits stay pending for the next flush, and the person is told (once), so nothing is lost silently.
      for (const id of wrote) if (api.tabs().some((t) => t.id === id)) dirty.add(id);
      for (const id of closed) gone.add(id);
      if (out.blocked) return false;
      if (tries < TRIES && !timer) timer = setTimeout(flush, RETRY * 2 ** tries++);   // again by itself, a little later each time
      const S = window.SlopStorage;
      const quota = !!(S && S.handle && S.handle(out.error, { what: 'ui.tabs.what', once: 'doctabs:' + appId, retry: () => flush() }));
      if (!quota && !told) { told = true; notice(tr('ui.tabs.save_failed', 'Your open tabs could not be kept on this device, so a reload may not bring back the latest changes.')); }
      return false;
    }
    function schedule() { clearTimeout(timer); timer = setTimeout(flush, SAVE_DELAY); }

    api.on((why, t, a, other) => {
      if (restoring) return;
      if (why === 'close') { if (t) { dirty.delete(t.id); gone.add(t.id); } }
      else if (t) {
        dirty.add(t.id);
        if (other) dirty.add(other.id); // leaving a tab saves what it holds
      }
      schedule();
    });
    // Leaving the page: write what is pending now (IndexedDB may still finish after pagehide, so this is best effort).
    window.addEventListener('pagehide', () => { flush(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

    /** Open the stored tabs. A tab whose content is missing (or cannot be restored) opens blank, with a notice. */
    async function restore() {
      const live = await liveWindows(), env = lsGet(KEY);
      const list = env && env.v === 1 && env.data && Array.isArray(env.data.tabs)
        ? env.data.tabs.filter((x) => x && typeof x.id === 'string' && !(live && x.w && x.w !== me && live.has(x.w))) : [];   // another open window's tabs stay there
      let count = 0, blanks = 0;
      if (!list.length) { api.newTab(); schedule(); return 0; }
      restoring = true; // the strip's events during the restore are not saved (the stored content is the source)
      try {
        let active = null;
        for (const item of list) {
          const value = await idbGet(item.id);
          const link = await idbGet(item.id + ':drive');
          let doc = null;
          if (value !== undefined) { try { doc = api.adapter.restore(value); } catch (e) { console.warn('SlopDocTabs: restore failed', e); } }
          if (doc) count++; else { blanks++; doc = api.adapter.newDoc(); }
          const t = api.openDoc(doc, { id: item.id, driveId: link && link.id || null, name: item.name || null, origName: item.orig || null, activate: false, append: true });
          if (env.data.active === item.id) active = t;
        }
        const first = api.tabs()[0];
        if (active) api.activate(active.doc); else if (first) api.activate(first.doc);
      } finally {
        restoring = false;
      }
      if (blanks) notice(tr('ui.tabs.blank', blanks === 1 ? 'A tab had no saved content on this device, so it opened blank.' : '{n} tabs had no saved content on this device, so they opened blank.', { n: blanks }));
      schedule();
      return count;
    }

    async function clear() {
      lsDel(KEY);
      await idbClear();
    }

    return { restore, flush, clear };
  }

  NS.session = session;
})();
