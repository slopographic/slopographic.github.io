/* Slop Audio: the edits. Classic script, after state.js and jobs.js: SlopAudio.edit. Each is one Undo step, named by what
 * it did; an edit works on the selection, or on the whole file when nothing is selected (a fade then takes the first or
 * last `len` seconds). Cut, copy, paste, delete, trim and the files' order move segments only (core/doc.js); an effect
 * reads its range, makes a new source (in a job: core/pace.js, Cancel) and puts it back over the range.
 *   cut(), copy(), paste(), del(), trim(), silence(), insertSilence(sec), reverse()
 *   fade(dir, { curve, len }), gain(db), normalise(db), speed(o), eq(o), denoise(o), learnNoise(), forgetNoise()
 *   preview(kind, o)        the effect on (at most 12 s of) its range, heard before applying it
 *   join(add, o)            a document of new files added: o { where: 'end' | 'cursor', between: 'none' | 'gap1' | 'gap2' |
 *                           'xfade1' | 'xfade3' }; the files after the first follow it the same way
 *   movePart(i, dir), removePart(i), selectPart(i), selectAll(), ringtone(len)
 * Errors are thrown with a plain message (nothing selected, nothing to paste). */
(function (g) {
  'use strict';
  const A = (g.SlopAudio = g.SlopAudio || {}), S = A.state, D = A.doc, X = A.dsp;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const op = (k) => t('audio.op.' + k);
  const fail = (k) => { throw new Error(t(k)); };
  const need = () => { if (!S.doc || !S.doc.len) fail('audio.err.no_file'); return S.doc; };
  const needSel = () => { need(); if (!S.sel) fail('audio.err.no_sel'); return S.sel; };

  function copy() {
    const s = needSel();
    S.clip = { segs: D.slice(S.doc, s.a, s.b), ch: S.doc.ch, rate: S.doc.rate };
    return s.b - s.a;
  }
  function cut() {
    const s = needSel();
    copy();
    S.commit({ doc: D.remove(S.doc, s.a, s.b), sel: null, cursor: s.a }, op('cut'));
  }
  function del() {
    const s = needSel();
    S.commit({ doc: D.remove(S.doc, s.a, s.b), sel: null, cursor: s.a }, op('delete'));
  }
  function trim() {
    const s = needSel();
    S.commit({ doc: D.keep(S.doc, s.a, s.b), sel: null, cursor: 0 }, op('trim'));
  }
  async function paste() {
    const d = need(), c = S.clip;
    if (!c || !c.segs.length) fail('audio.err.no_clip');
    let segs = c.segs;
    if (c.rate !== d.rate) {   // from a file of another sample rate: brought to this one
      const tmp = D.make(c.rate, c.ch, c.segs), out = await X.resample(D.read(tmp, 0, tmp.len), c.rate / d.rate, c.rate);
      segs = [D.seg(D.source(out), 0, out[0].length, D.tagAt(d, S.cursor))];
    }
    const n = segs.reduce((x, s) => x + s.len, 0), at = S.sel ? S.sel.a : S.cursor;
    const base = S.sel ? D.remove(d, S.sel.a, S.sel.b) : d;
    S.commit({ doc: D.insert(base, at, segs), sel: { a: at, b: at + n }, cursor: at }, op('paste'));
  }
  function insertSilence(sec) {
    const d = need(), n = Math.round(Math.max(0.01, Math.min(600, Number(sec) || 1)) * d.rate), at = S.cursor;
    const src = D.source(X.silence(n, 1));
    S.commit({ doc: D.insert(d, at, [D.seg(src, 0, n, D.tagAt(d, at))]), sel: { a: at, b: at + n } }, op('insert_silence'));
  }

  /** An effect: fn(chans, rate, tick) → chans over [a, b); the selection follows the new length. */
  async function effect(label, fn, range) {
    const d = need(), [a, b] = range || S.range();
    if (b <= a) fail('audio.err.no_sel');
    return A.job.run(label, async (tick) => {
      const out = await fn(D.read(d, a, b), d.rate, tick);
      if (S.doc !== d) throw new Error(t('audio.err.changed'));
      const src = D.source(out), nb = a + src.len, had = !!S.sel;
      const cursor = S.cursor >= b ? S.cursor + (nb - b) : Math.min(S.cursor, nb);
      S.commit({ doc: D.replace(d, a, b, src), sel: had || range ? { a, b: nb } : null, cursor }, label);
      return { a, b: nb };
    });
  }
  /** The range a fade works on: the selection, else the first or last `len` seconds. */
  function fadeRange(dir, len) {
    const d = need();
    if (S.sel) return [S.sel.a, S.sel.b];
    const n = Math.min(d.len, Math.round(Math.max(0.05, Number(len) || 3) * d.rate));
    return dir === 'out' ? [d.len - n, d.len] : [0, n];
  }
  const FX = {
    fade_in: (o) => (ch) => X.fade(ch, 'in', o.curve),
    fade_out: (o) => (ch) => X.fade(ch, 'out', o.curve),
    gain: (o) => (ch) => X.gain(ch, o.db),
    normalise: (o) => (ch) => X.normalise(ch, o.db),
    reverse: () => (ch) => X.reverse(ch),
    silence: () => (ch) => X.silence(ch[0].length, 1),
    speed: (o) => (ch, rate, tick) => A.stretch.speedPitch(ch, rate, o, tick),
    eq: (o) => (ch, rate) => A.render.eq(ch, rate, A.eq.filters(o)),
    denoise: (o) => (ch, rate, tick) => A.denoise.reduce(ch, rate, Object.assign({}, o, { profile: S.noise ? S.noise.profile : null }), tick),
  };
  const rangeFor = (kind, o) => (kind === 'fade_in' ? fadeRange('in', o.len) : kind === 'fade_out' ? fadeRange('out', o.len) : null);
  async function apply(kind, o = {}) {
    if (kind === 'silence') needSel();
    if (kind === 'speed' && A.stretch.same(o)) fail('audio.err.no_change');
    if (kind === 'eq' && A.eq.flat(o)) fail('audio.err.no_change');
    if (kind === 'gain' && !Number(o.db)) fail('audio.err.no_change');
    const r = rangeFor(kind, o);
    return effect(op(kind), FX[kind](o), r);
  }
  /** The effect on the start of its range (at most 12 s), played without changing the document. */
  async function preview(kind, o = {}) {
    const d = need(), [a, b0] = rangeFor(kind, o) || S.range(), b = Math.min(b0, a + 12 * d.rate);
    const out = await A.job.run(t('audio.job.preview'), (tick) => FX[kind](o)(D.read(d, a, b), d.rate, tick));
    if (out) A.player.preview(out, d.rate, a);
  }
  async function learnNoise() {
    const s = needSel(), d = S.doc;
    const prof = await A.job.run(t('audio.job.learn'), (tick) => A.denoise.learn(D.read(d, s.a, s.b), d.rate, tick));
    if (prof === undefined) return null;
    if (!prof) fail('audio.err.noise_short');
    S.setNoise({ profile: prof, a: s.a, b: s.b });
    return S.noise;
  }

  const BETWEEN = { none: null, gap1: ['gap', 1], gap2: ['gap', 2], xfade1: ['xfade', 1], xfade3: ['xfade', 3] };
  /** New files (a document of them, at this rate) into the open one; one Undo step. */
  function join(add, o = {}, label) {
    const d = need(), how = BETWEEN[o.between] || null, end = o.where !== 'cursor' || S.cursor >= d.len;
    const at = end ? d.len : S.cursor;
    let base = d, segs = add.segs.slice(), from = at;
    if (how && how[0] === 'gap') {
      const n = Math.round(how[1] * d.rate);
      segs.unshift(D.seg(D.source(X.silence(n, 1)), 0, n, add.segs[0].tag));
    } else if (how && how[0] === 'xfade' && end) {
      const n = Math.min(Math.round(how[1] * d.rate), Math.floor(d.len / 2), Math.floor(add.len / 2));
      if (n > 0) {
        const mixed = X.crossfade(D.read(d, d.len - n, d.len), D.read(add, 0, n));
        base = D.remove(d, d.len - n, d.len);
        from = d.len - n;
        segs = [D.seg(D.source(mixed), 0, n, add.segs[0].tag)].concat(D.slice(add, n, add.len));
      }
    }
    const n = segs.reduce((x, s) => x + s.len, 0);
    S.commit({ doc: D.insert(base, from, segs), sel: { a: from, b: from + n }, cursor: from }, label || op('add'));
  }
  function movePart(i, dir) {
    const d = need(), parts = D.parts(d), p = parts[i], q = parts[i + dir];
    if (!p || !q) return;
    const piece = D.slice(d, p.a, p.b), n = p.b - p.a, rest = D.remove(d, p.a, p.b), at = dir < 0 ? q.a : q.b - n;
    S.commit({ doc: D.insert(rest, at, piece), sel: { a: at, b: at + n }, cursor: at }, op(dir < 0 ? 'move_earlier' : 'move_later'));
  }
  function removePart(i) {
    const d = need(), p = D.parts(d)[i];
    if (!p) return;
    if (p.a === 0 && p.b === d.len) fail('audio.err.last_part');
    S.commit({ doc: D.remove(d, p.a, p.b), sel: null, cursor: p.a }, t('audio.op.remove_part', { name: p.tag }));
  }
  function selectPart(i) { const p = D.parts(need())[i]; if (p) { S.setSel(p.a, p.b); S.setCursor(p.a); } return p; }
  function selectAll() { const d = need(); S.setSel(0, d.len); }
  /** A ringtone-long selection from the selection's start (else the playhead), moved back to fit before the end. */
  function ringtone(len) {
    const d = need(), from = S.sel ? S.sel.a : S.cursor, [a, b] = A.time.ringtone(from / d.rate, len, d.len / d.rate);
    S.setSel(Math.round(a * d.rate), Math.round(b * d.rate));
    S.setCursor(Math.round(a * d.rate));
    return [a, b];
  }

  A.edit = {
    cut, copy, paste, del, trim, insertSilence, apply, preview, learnNoise, forgetNoise: () => S.setNoise(null), join,
    movePart, removePart, selectPart, selectAll, ringtone,
    silence: () => apply('silence'), reverse: () => apply('reverse'),
    fade: (dir, o) => apply(dir === 'out' ? 'fade_out' : 'fade_in', o || {}),
    gain: (db) => apply('gain', { db }), normalise: (db = -1) => apply('normalise', { db }),
    speed: (o) => apply('speed', A.stretch.clean(o)), eq: (o) => apply('eq', A.eq.clean(o)), denoise: (o) => apply('denoise', A.denoise.clean(o)),
  };
})(typeof window !== 'undefined' ? window : globalThis);
