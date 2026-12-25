/* Checksum: hashes a file with the browser's Web Crypto API, on this device. Classic script.
 * SHA-1 is included only for matching older published hashes; it is not collision-resistant. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (window.SlopI18n ? window.SlopI18n.t(k, v) : k);
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  let file = null;
  let last = { file: null, alg: null, hash: null }; // the hash on the page, and the file and algorithm it is of
  let seq = 0; // each show() takes a number; a run that is no longer the newest writes nothing

  const isLast = (f, alg) => !!(f && last.file === f && last.alg === alg && last.hash);

  // a file larger than this is read in slices (js/sha.js): Web Crypto's digest needs it whole in memory, which a
  // multi-GB file does not fit (settable for the browser test)
  const limits = { whole: 256 * 1048576, slice: 4 * 1048576 };

  /** The hash of a file, reused when it is the one already on the page. o (a sliced read): { onProgress, stop }. */
  async function hashOf(alg, f, o) {
    if (isLast(f, alg)) return last.hash;
    if (f.size > limits.whole && window.SlopSha) return window.SlopSha.hashFile(alg, f, Object.assign({ slice: limits.slice }, o));
    return hex(await crypto.subtle.digest(alg, await f.arrayBuffer()));
  }

  /** The algorithm a hash of this many hex digits is from (MD5 is not offered: Web Crypto has no MD5). */
  const BY_LENGTH = { 32: 'MD5', 40: 'SHA-1', 64: 'SHA-256', 96: 'SHA-384', 128: 'SHA-512' };
  /** Normalises a pasted hash: lower case, any "sha256:" style prefix and spaces removed. A line from a checksum file
   *  ("<hash>  name.iso", "<hash> *name.iso", BSD "SHA256 (name.iso) = <hash>", "name.iso: <hash>") gives its hash;
   *  of several lines, the one naming the chosen file (name), else the first with a hash in it. */
  function clean(s, name) {
    const text = String(s || '').trim().toLowerCase();
    const run = (line) => (line.match(/(?:^|[^0-9a-f])([0-9a-f]+)(?=$|[^0-9a-f])/g) || []).map((m) => m.replace(/^[^0-9a-f]/, '')).find((h) => BY_LENGTH[h.length]);
    const lines = text.split(/\r?\n/).filter((l) => run(l));
    const want = name && String(name).toLowerCase();
    const line = (want && lines.find((l) => l.includes(want))) || lines[0];
    if (line) return run(line);
    return text.replace(/^(sha-?\d+|sha256|md5)[:\s]+/, '').replace(/\s+/g, '');
  }

  let switchedTo = null; // the algorithm chosen to fit the length of a pasted hash, said once its hash is shown

  async function show() {
    const run = ++seq, f = file, alg = $('ck-alg').value;
    $('ck-copy').disabled = true;
    if (!isLast(f, alg)) { last = { file: null, alg: null, hash: null }; $('ck-hash').textContent = ''; $('ck-verdict').textContent = ''; }
    if (!f) { $('ck-status').textContent = ''; return; }
    const mb = (f.size / 1048576).toFixed(1);
    $('ck-status').textContent = t('checksum.app.reading', { name: f.name, mb });
    const onProgress = (done, total) => { if (run === seq) $('ck-status').textContent = t('checksum.app.reading_pct', { name: f.name, mb, pct: Math.floor((100 * done) / total) }); };
    let hash;
    try { hash = await hashOf(alg, f, { onProgress, stop: () => run !== seq }); } catch (e) {
      if (run === seq) $('ck-status').textContent = t('checksum.app.read_failed', { name: f.name });
      return;
    }
    if (run !== seq) return; // another file or algorithm was chosen meanwhile
    last = { file: f, alg, hash };
    $('ck-hash').textContent = hash;
    $('ck-copy').disabled = false;
    $('ck-status').textContent = t(switchedTo === alg ? 'checksum.app.switched' : 'checksum.app.hash_of', { alg, name: f.name });
    switchedTo = null;
    return check();
  }

  /** The verdict on the pasted hash; an MD5 hash says it is not offered. fit (a hash just pasted): a hash of another offered
   *  algorithm's length switches to that algorithm and hashes again (the promise of that run). */
  function check(fit) {
    const want = clean($('ck-expect').value, file && file.name);
    const have = last.hash;
    const v = $('ck-verdict'), sel = $('ck-alg');
    v.className = 'ck-verdict';
    if (!want) { v.textContent = ''; return; }
    const fits = /^[0-9a-f]+$/.test(want) && BY_LENGTH[want.length];
    if (fits === 'MD5') { v.textContent = t('checksum.app.md5'); v.classList.add('bad'); return; }
    if (fit === true && fits && fits !== sel.value) { sel.value = fits; switchedTo = fits; return show(); }
    if (!file || !have) { v.textContent = t('checksum.app.choose_first'); return; }
    if (!/^[0-9a-f]+$/.test(want)) { v.textContent = t('checksum.app.not_hash'); return; }
    if (want.length !== have.length) {
      v.textContent = t('checksum.app.length_differs', { alg: $('ck-alg').value, n: have.length });
      v.classList.add('bad');
      return;
    }
    const same = want === have;
    v.textContent = same ? t('checksum.app.match') : t('checksum.app.no_match');
    v.classList.add(same ? 'ok' : 'bad');
  }

  function choose(f) {
    file = f || null;
    return show();
  }

  /** The algorithm a task page's link asks for (?alg=sha256|sha384|sha512|sha1), or null. This visit only: the choice
   *  is not stored, and unknown values are ignored. */
  const ALGS = { sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512', sha1: 'SHA-1' };
  function presetOf(search) {
    const a = new URLSearchParams(search || '').get('alg');
    return a && Object.prototype.hasOwnProperty.call(ALGS, a.toLowerCase()) ? ALGS[a.toLowerCase()] : null;
  }
  const preset = presetOf(location.search);
  if (preset) $('ck-alg').value = preset;

  const drop = $('ck-drop');
  // The one way in (shared/intake, spec 'checksum'): the box (click to choose, or a drop on it) and a paste; one file.
  SlopIntake.register({ id: 'checksum', accept: { any: true, allowEmpty: true, noun: 'checksum.app.a_file' }, limit: 1, toast: false, process: async (f) => { drop.classList.remove('over'); await choose(f); return f.name; } });
  $('ck-alg').addEventListener('change', show);
  $('ck-expect').addEventListener('input', () => check(true));
  $('ck-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(last.hash); $('ck-copy').textContent = t('checksum.app.copied'); }
    catch (e) { $('ck-copy').textContent = t('checksum.app.copy_failed'); }
    setTimeout(() => { $('ck-copy').textContent = t('checksum.app.copy'); }, 1500);
  });
  drop.addEventListener('click', () => SlopIntake.pick({ to: 'checksum', multiple: false }));
  SlopIntake.dropTarget(drop, { to: 'checksum' });
  drop.addEventListener('dragenter', () => drop.classList.add('over'));
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));

  // a language change: the status and the verdict again, in the new language (the hash is kept)
  if (window.SlopI18n && window.SlopI18n.on) window.SlopI18n.on(() => { if (file) show(); });

  // Exposed for the browser test and the assistant's commands (ai-commands.js).
  window.SlopChecksum = { presetOf, hashOf, clean, limits,
    /** Shows a file's hash on the page, checked against expected: { hash, verdict }. */
    async use(f, alg, expected) { if (alg) $('ck-alg').value = alg; if (expected != null) $('ck-expect').value = expected; file = f; await show(); return { hash: last.hash, verdict: $('ck-verdict').textContent }; },
    /** Sets the published hash to check against (the paste box): the verdict, or '' when there is nothing to check. */
    async expectHash(text) { $('ck-expect').value = text || ''; await check(true); return $('ck-verdict').textContent; },
    current: () => ({ file: file ? file.name : null, size: file ? file.size : null, algorithm: $('ck-alg').value, hash: last.hash, expected: $('ck-expect').value, verdict: $('ck-verdict').textContent }) };
  // SlopCmd: the assistant's commands with arguments (ai-commands.js), loaded when the AI panel first asks
  const C = window.SlopCmd;
  if (C) {
    C.init({ app: 'checksum' });
    const HERE = (document.currentScript && document.currentScript.src) || location.href;
    C.provide({ prepare: () => new Promise((res, rej) => {
      const s = Object.assign(document.createElement('script'), { src: new URL('ai-commands.js', HERE).href });
      s.onload = res; s.onerror = () => rej(new Error('Could not load ai-commands.js')); document.head.append(s);
    }) });
  }
})();
