/* Slop Compress: the pictures of this visit. Each item: { id, file, name, type (from the first bytes), size, w, h
 * (upright), alpha, thumb (a small picture for the list), before (what the before side shows), status ('waiting',
 * 'working', 'done', 'error'), step (what it is doing), err, out (the result for the settings now), cache (the last
 * results by settings signature, so undoing a change shows its result at once) }. A picture is decoded when it is
 * added (its size, see-through parts and thumbnail) and again when it is compressed: the list keeps only small copies
 * in memory. Classic script; sets SlopCompress.items:
 *   add(file) -> Promise<item>   remove(id) -> { item, at }   put(item, at)   clear() -> [item]   all() get(id) count()
 *   selected() select(id) want(item, s, can) -> signature   setOut(item, sig, out)   on(fn) emit() */
(function (g) {
  'use strict';
  const S = (g.SlopCompress = g.SlopCompress || {});
  const MAX = 500, KEEP = 3;
  const list = [], subs = new Set();
  let seq = 0, sel = '';

  async function add(file) {
    if (list.length >= MAX) throw new Error(S.t('compress.drop.full', { n: MAX }));
    const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    const type = S.decode.sniff(head) || String(file.type || '').toLowerCase();
    if (type === 'image/svg+xml' || /\.svgz?$/i.test(file.name)) throw new Error(S.t('compress.err.svg', { name: file.name }));
    if (!/^image\//.test(type)) throw new Error(S.t('compress.err.not_picture', { name: file.name }));
    const src = await S.decode.load(file, type);
    try {
      const alpha = /^image\/(jpeg|heic)$/.test(type) ? false : S.decode.hasAlpha(src);
      const item = { id: 'c' + ++seq, file, name: file.name || S.t('compress.list.untitled'), type, size: file.size, w: src.w, h: src.h, alpha, anim: await S.decode.animated(file, type),
        thumb: await S.decode.thumb(src, 160, alpha), before: await S.decode.shown(file, src, type), status: 'waiting', step: '', err: '', out: null, cache: new Map(), sig: '' };
      list.push(item);
      if (!sel) sel = item.id;
      return item;
    } finally { src.close(); }
  }
  function remove(id) {
    const at = list.findIndex((x) => x.id === id);
    if (at < 0) return null;
    const [item] = list.splice(at, 1);
    if (sel === id) sel = (list[Math.min(at, list.length - 1)] || {}).id || '';
    return { item, at };
  }
  /** Puts an item back where it was (undo). */
  function put(item, at) {
    if (list.includes(item)) return;
    list.splice(Math.max(0, Math.min(at, list.length)), 0, item);
    if (!sel) sel = item.id;
  }
  function clear() { const out = list.splice(0, list.length); sel = ''; return out; }
  const get = (id) => list.find((x) => x.id === id) || null;

  /** The signature of the result the settings ask for; a cached result for it becomes the item's result at once. */
  function want(item, s, can) {
    const sig = S.settings.signature(s, S.settings.outFormat(s, item.type, can, item.alpha));
    if (item.sig !== sig) {
      item.sig = sig;
      const hit = item.cache.get(sig);
      item.out = hit || null; item.err = ''; item.step = '';
      item.status = hit ? 'done' : 'waiting';
    }
    return sig;
  }
  /** The result for a signature; the cache keeps the last few (their pictures' addresses are let go). In a big batch
   *  only the picture on show keeps older results, so memory stays at about one result a picture. */
  function setOut(item, sig, out) {
    item.cache.delete(sig);
    item.cache.set(sig, out);
    const keep = list.length <= 20 || item === S.items.selected() ? KEEP : 1;
    while (item.cache.size > keep) {
      const [old, o] = item.cache.entries().next().value;
      item.cache.delete(old);
      if (o.url) URL.revokeObjectURL(o.url);
    }
    if (item.sig === sig) { item.out = out; item.status = 'done'; item.err = ''; item.step = ''; }
  }
  /** The address of a result's picture, made the first time it is shown. */
  const urlOf = (out) => out && (out.url = out.url || URL.createObjectURL(out.blob));

  /** Before and after of the pictures that are done: { n, done, before, after }. */
  function totals() {
    let before = 0, after = 0, done = 0;
    for (const x of list) if (x.out) { done++; before += x.size; after += x.out.size; }
    return { n: list.length, done, before, after };
  }

  S.items = {
    MAX, add, remove, put, clear, get, want, setOut, urlOf, totals,
    all: () => list.slice(), count: () => list.length,
    selected: () => get(sel) || list[0] || null,
    select: (id) => { if (get(id)) sel = id; },
    index: (id) => list.findIndex((x) => x.id === id),
    on: (fn) => { subs.add(fn); return () => subs.delete(fn); },
    emit: (why) => subs.forEach((fn) => fn(why)),
  };
})(window);
