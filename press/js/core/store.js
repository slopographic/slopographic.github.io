/* Slop Press — autosave to IndexedDB ('slop-press', store 'docs') and small prefs in localStorage. The document is kept
   under the key 'autosave' as JSON without its assets; each asset (a placed image, an embedded font) is its own Blob
   record 'asset:<id>', written once when it is new, so an edit does not copy every photo again. */
(function () {
  'use strict';
  var PR = window.PR, U = PR.util;
  var ST = PR.store = { DB: window.SLOP_PRESS_DB || 'slop-press', enabled: true };
  var dbp = null, dbName = null;
  var ASSET = 'asset:';
  function db() {
    if (dbName !== ST.DB) { dbp = null; dbName = ST.DB; kept = {}; }   // a test may point the store at its own database
    if (!dbp) dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('No IndexedDB'));
      var r = indexedDB.open(ST.DB, 1);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('docs')) r.result.createObjectStore('docs'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { dbp = null; rej(r.error); };
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction('docs', mode), s = t.objectStore('docs'), q = fn(s);
        t.oncomplete = function () { res(q && q.result); }; t.onerror = function () { rej(t.error); };
        // a write refused at commit (QuotaExceededError) aborts without an error event: it still has to settle
        t.onabort = function () { rej(t.error || new Error('Autosave aborted')); };
      });
    });
  }
  ST.save = function (key, value) { return tx('readwrite', function (s) { return s.put(value, key); }); };
  ST.load = function (key) { return tx('readonly', function (s) { return s.get(key); }).catch(function () { return null; }); };
  ST.remove = function (key) { return tx('readwrite', function (s) { return s.delete(key); }).catch(function () { return null; }); };

  /** The asset values written in this page, by id, so an autosave writes only what is new or changed. */
  var kept = {};
  function assetValue(url) {
    if (!/^data:/.test(url)) return url;
    var b = U.dataURLToBytes(url);
    return new Blob([b.bytes], { type: b.type });
  }
  /** Saves the open document (debounced by the caller): one transaction writes the new assets, drops the ones the
   * document no longer has and replaces the record, so a refused write (a full disk) leaves the last good copy. */
  ST.autosave = function () {
    var S = PR.state, d = S.doc;
    if (!ST.enabled || !d) return Promise.resolve(false);
    var assets = d.assets || {}, json;
    d.assets = null;
    try { json = JSON.stringify(d); } finally { d.assets = assets; }
    var ids = Object.keys(assets), wrote = [];
    var rec = { time: Date.now(), name: d.name, fileName: S.fileName, json: json, assets: ids };
    return tx('readwrite', function (s) {
      var keys = s.getAllKeys();
      keys.onsuccess = function () {
        var have = {};
        keys.result.forEach(function (k) {
          if (String(k).indexOf(ASSET) !== 0) return;
          if (Object.prototype.hasOwnProperty.call(assets, k.slice(ASSET.length))) have[k] = true; else s.delete(k);
        });
        ids.forEach(function (id) {
          if (have[ASSET + id] && kept[id] === assets[id]) return;
          s.put(assetValue(assets[id]), ASSET + id); wrote.push(id);
        });
        s.put(rec, 'autosave');
      };
    }).then(function () {
      wrote.forEach(function (id) { kept[id] = assets[id]; });
      PR.emit('autosaved'); return true;
    }).catch(function () { kept = {}; return false; });
  };
  /** The saved session: { doc, time, fileName }, its assets put back, or null. A record from before the assets were
   * kept apart has them in its JSON. */
  ST.restore = function () {
    return ST.load('autosave').then(function (rec) {
      if (!rec || !rec.json) return null;
      var doc;
      try { doc = JSON.parse(rec.json); } catch (e) { return null; }
      if (!doc.assets) doc.assets = {};
      return Promise.all((rec.assets || []).map(function (id) {
        return ST.load(ASSET + id).then(function (v) {
          if (v == null) return;
          if (typeof v === 'string') { doc.assets[id] = kept[id] = v; return; }
          return v.arrayBuffer().then(function (buf) { doc.assets[id] = kept[id] = U.bytesToDataURL(new Uint8Array(buf), v.type); });
        });
      })).then(function () { return { doc: doc, time: rec.time, fileName: rec.fileName }; });
    });
  };
  var warned = false;
  /** The debounced autosave. A failed write (a private window, a full disk) is said once, so nobody counts on it. */
  ST.schedule = U.debounce(function () {
    ST.autosave().then(function (ok) {
      if (ok || warned || !ST.enabled || !PR.state.doc) return;
      warned = true; U.toast(U.t('press.app.autosave_failed'), 8000);
    });
  }, 1200);

  /* ---------- preferences ---------- */
  ST.pref = function (k, v) {
    var key = 'slop.press.' + k;
    try {
      if (v === undefined) { var s = localStorage.getItem(key); return s == null ? null : JSON.parse(s); }
      localStorage.setItem(key, JSON.stringify(v));
    } catch (e) { /* storage blocked */ }
    return v;
  };
})();
