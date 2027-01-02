/* Slop Unzip: the view, the file in hand shown as what it is: a picture, text (the first megabyte), sound, video, a PDF,
 * an archive inside the archive (opened as a tab of its own), a folder's summary, or a plain "no preview" with its
 * facts. Unpacking for a look can be stopped by moving on; a big entry of a RAR or 7z waits for a click. A file with a
 * password asks for it once per archive (askPass), and every save uses the same (bytes()). Classic script; sets
 * window.SlopUnzip.preview.
 *   show(node, { force })   bytes(doc, node, { limit, signal }) → Promise<Blob>   askPass(name, again) → Promise<string|null>
 *   withPass(doc, fn)       runs fn() and, while it fails for a missing or wrong password, asks and runs it again
 *   clear()                 the view empty (no archive) */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {}), D = U.docs, K = U.kinds, { $, t, el, size, date, words } = U.util;
  const TEXT_MAX = 1 << 20, BIG = { image: 80e6, text: Infinity, audio: 600e6, video: 2e9, pdf: 300e6, archive: Infinity, other: Infinity };
  const cache = new Map();
  let cached = 0, url = null, token = 0, stopper = null;

  /** Reads a stream into a Blob, up to limit bytes (the rest is cancelled), stopping when signal aborts. */
  async function collect(stream, { limit = Infinity, signal, type } = {}) {
    const r = stream.getReader(), parts = [];
    let n = 0;
    try {
      for (;;) {
        if (signal && signal.aborted) throw U.bytes.fail('abort', 'Stopped');
        const { done, value } = await r.read();
        if (done) break;
        parts.push(value); n += value.length;
        if (n >= limit) { r.cancel().catch(() => null); break; }
      }
    } catch (e) { r.cancel().catch(() => null); throw e; }
    return new Blob(parts, { type: type || '' });
  }
  function askPass(name, again) {
    return new Promise((res) => {
      const input = el('input', { type: 'password', class: 'sui-input', autocomplete: 'off', 'aria-label': t('unzip.pass.label') });
      let out = null;
      const body = el('div', { class: 'uz-pass' }, el('p', { class: 'sui-p' }, t(again ? 'unzip.pass.wrong' : 'unzip.pass.body', { name })), input,
        el('p', { class: 'uz-fine' }, t('unzip.pass.local')));
      g.SlopUI.dialog({ title: t('unzip.pass.title'), body, buttons: [{ label: t('menu.cancel') }, { label: t('unzip.pass.open'), primary: true, act: () => { out = input.value; } }],
        onClose: (ok) => res(ok && out ? out : null) });
    });
  }
  async function withPass(doc, fn) {
    for (let again = false; ;) {
      try { return await fn(); } catch (e) {
        if (!doc.archive || (e.code !== 'password' && e.code !== 'badpass')) throw e;
        const pass = await askPass(e.file || doc.archive.name, again || e.code === 'badpass');
        if (pass == null) throw U.bytes.fail('abort', 'No password');
        doc.archive.pass = pass; again = true;
      }
    }
  }
  /** A file's bytes: from the archive (kept a while, so a second look is instant) or, in a new ZIP, the file itself. */
  async function bytes(doc, node, { limit = Infinity, signal } = {}) {
    const e = node.entry, type = K.of(node.name).mime;
    if (doc.kind === 'pack') return e.file.slice(0, Math.min(e.file.size, limit), type);
    if (cache.has(e)) return cache.get(e);
    const b = await withPass(doc, async () => collect(await doc.archive.read(e), { limit, signal, type }));
    if (limit === Infinity && b.size < 64e6) {
      cache.set(e, b); cached += b.size;
      for (const [k, v] of cache) { if (cached < 160e6) break; cache.delete(k); cached -= v.size; }
    }
    return b;
  }

  const view = () => $('uz-show');
  function facts(node) {
    const e = node.entry || {}, rows = [];
    if (!node.dir) rows.push(size(e.size));
    if (node.time) rows.push(date(node.time));
    if (e.method && e.csize >= 0 && e.size > 0) rows.push(t('unzip.view.packed', { method: e.method, pct: Math.round((e.csize / e.size) * 100) }));
    return el('p', { class: 'uz-facts' }, rows.join(' · '));
  }
  function head(node) {
    return el('div', { class: 'uz-vhead' }, el('h2', { class: 'uz-vname' }, node.name || D.active().title), facts(node),
      node.parent && node.parent.path ? el('p', { class: 'uz-vpath' }, t('unzip.view.in_folder', { path: node.parent.path })) : null);
  }
  function setUrl(b) { if (url) URL.revokeObjectURL(url); url = b ? URL.createObjectURL(b) : null; return url; }
  function clear() { token++; if (stopper) stopper.abort(); setUrl(null); const v = view(); v.replaceChildren(); v.hidden = true; }
  const act = (label, fn, primary) => el('button', { type: 'button', class: 'sui-btn' + (primary ? ' sui-primary' : ''), onclick: fn }, label);

  async function show(node, { force = false } = {}) {
    const doc = D.active(), v = view(), my = ++token;
    if (stopper) stopper.abort();
    stopper = new AbortController();
    if (!doc || !node) { clear(); return; }
    v.hidden = false;
    setUrl(null);
    if (node.dir) {
      v.replaceChildren(head(node), el('p', { class: 'uz-vnote' }, t('unzip.view.folder', { n: node.files, size: size(node.size) })),
        el('div', { class: 'uz-vacts' }, act(t('unzip.view.extract_folder'), () => U.actions.extract([node]), true), act(t('unzip.view.tick_folder'), () => D.tick(doc, [node], true))));
      return;
    }
    const e = node.entry, kind = K.of(node.name).kind;
    if (e.link) { v.replaceChildren(head(node), el('p', { class: 'uz-vnote' }, t('unzip.view.link', { target: e.linkName || '?' }))); return; }
    const slow = doc.kind === 'archive' && doc.archive.reader === 'engine' && e.size > 50e6;
    if (!force && (e.size > BIG[kind] || slow)) {
      v.replaceChildren(head(node), el('p', { class: 'uz-vnote' }, t('unzip.view.big', { size: size(e.size) })), el('div', { class: 'uz-vacts' }, act(t('unzip.view.show_anyway'), () => show(node, { force: true }), true)));
      return;
    }
    const wait = el('p', { class: 'uz-vnote uz-wait', role: 'status' }, t('unzip.view.unpacking'));
    v.replaceChildren(head(node), wait);
    v.setAttribute('aria-busy', 'true');
    try {
      const textLike = kind === 'text' || kind === 'other';
      const b = await bytes(doc, node, { limit: textLike ? TEXT_MAX : Infinity, signal: stopper.signal });
      if (my !== token) return;
      let body;
      if (kind === 'image') body = el('div', { class: 'uz-pic' }, el('img', { src: setUrl(b), alt: node.name, onerror: (ev) => ev.target.replaceWith(el('p', { class: 'uz-vnote' }, t('unzip.view.bad_picture'))) }));
      else if (kind === 'audio') body = el('audio', { controls: true, src: setUrl(b), class: 'uz-media' });
      else if (kind === 'video') body = el('video', { controls: true, playsinline: true, src: setUrl(b), class: 'uz-media' });
      else if (kind === 'pdf') body = el('iframe', { class: 'uz-pdf', src: setUrl(b), title: node.name });
      else if (kind === 'archive') body = el('div', { class: 'uz-vacts' }, el('p', { class: 'uz-vnote' }, t('unzip.view.inner')), act(t('unzip.view.open_inner'), () => U.main.openFiles([new File([b], node.name, { type: b.type })]), true));
      else {
        const head8 = new Uint8Array(await b.slice(0, 8192).arrayBuffer());
        if (kind === 'text' || K.looksText(head8)) {
          const part = kind === 'text' ? b : b.slice(0, TEXT_MAX);
          body = el('div', { class: 'uz-textw' }, el('pre', { class: 'uz-text', tabindex: '0', 'aria-label': t('unzip.view.text_label', { name: node.name }) }, new TextDecoder().decode(await part.arrayBuffer())),
            e.size > TEXT_MAX ? el('p', { class: 'uz-fine' }, t('unzip.view.first_mb')) : null);
        } else body = el('div', { class: 'uz-none' }, el('p', { class: 'uz-vnote' }, t('unzip.view.no_preview')), el('div', { class: 'uz-vacts' }, act(t('unzip.panel.download'), () => U.save.download(doc, node), true)));
      }
      wait.replaceWith(body);
    } catch (err) {
      if (my !== token) return;
      wait.replaceWith(el('p', { class: 'uz-vnote uz-err', role: 'alert' }, err && err.code === 'abort' ? t('unzip.view.stopped') : words(err, node.name)));
    } finally { if (my === token) v.removeAttribute('aria-busy'); }
  }
  U.preview = { show, bytes, collect, askPass, withPass, clear };
})(window);
