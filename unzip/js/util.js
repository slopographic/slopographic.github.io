/* Slop Unzip: small helpers the page's modules share: the translator, sizes and dates in the page's language, the
 * archive errors in plain words, an element maker and the busy bar (progress, Stop). Classic script; sets
 * window.SlopUnzip.util. */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {});
  const $ = (id) => g.document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const onLang = (fn) => { if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(fn); else g.addEventListener('slopi18n', fn); };
  const num = (n, o) => (g.SlopI18n && g.SlopI18n.num ? g.SlopI18n.num(n, o) : new Intl.NumberFormat(undefined, o).format(n));
  /** 1 536 000 → "1.5 MB" (units in powers of 1024, as file managers show them). */
  function size(n) {
    if (n == null || n < 0) return t('unzip.size.unknown');
    if (n < 1024) return t('unzip.size.bytes', { n });
    const u = ['KB', 'MB', 'GB', 'TB'];
    let v = n / 1024, i = 0;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return num(v, { maximumFractionDigits: v < 10 ? 1 : 0 }) + ' ' + u[i];
  }
  function date(ms, withTime = true) {
    if (!ms) return '';
    const o = withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' };
    try { return g.SlopI18n && g.SlopI18n.date ? g.SlopI18n.date(new Date(ms), o) : new Date(ms).toLocaleString(undefined, o); } catch (e) { return new Date(ms).toLocaleString(); }
  }
  const CODES = ['busy', 'notzip', 'split', 'damaged', 'method', 'aes', 'password', 'badpass', 'encrypted', 'unknown', 'zstd', 'dmg', 'crc', 'engine', 'sparse', 'empty', 'memory', 'nottar', 'abort', 'write', 'quota'];
  /** An error in plain words: what happened and what to do (unzip.err.<code>), with the file's name when there is one. */
  function words(e, name) {
    const code = e && CODES.includes(e.code) ? e.code : e && e.name === 'QuotaExceededError' ? 'quota' : e && e.name === 'NotAllowedError' ? 'write' : 'other';
    return t('unzip.err.' + code, { name: name || (e && e.file) || t('unzip.err.this_file'), method: (e && e.method) || '', msg: (e && e.message) || String(e || '') });
  }
  function el(tag, attrs, ...kids) {
    const n = g.document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : g.document.createTextNode(String(kid)));
    return n;
  }

  /** The busy bar under the view: one job at a time, with its progress and a Stop that aborts it. */
  let job = null;
  const busy = {
    active: () => !!job,
    /** Runs fn(signal, report) with the bar shown; report(done, total, words) moves it. Resolves with fn's result. */
    async run(label, fn) {
      if (job) throw Object.assign(new Error('busy'), { code: 'busy' });
      job = new AbortController();
      const bar = $('uz-busy'), prog = $('uz-prog'), text = $('uz-prog-text');
      bar.hidden = false; text.textContent = label; prog.removeAttribute('value');
      const report = (done, total, what) => {
        if (total > 0) { prog.max = total; prog.value = Math.min(done, total); } else prog.removeAttribute('value');
        if (what) text.textContent = what;
      };
      g.document.dispatchEvent(new CustomEvent('uz:busy', { detail: { on: true } }));
      try { return await fn(job.signal, report); } finally {
        job = null; bar.hidden = true;
        g.document.dispatchEvent(new CustomEvent('uz:busy', { detail: { on: false } }));
      }
    },
    stop() { if (job) job.abort(); },
  };
  /** A note under the view that says what just happened (and stays until the next one). */
  const note = (text) => { const n = $('uz-note'); if (n) n.textContent = text || ''; };
  U.util = { $, t, onLang, size, date, words, el, busy, note, num };
})(window);
