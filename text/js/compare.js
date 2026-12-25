/* Slop Text: Compare with another text. The text in the box is the original, the second box the other version; the result
 * shows every line that differs, with the changed words marked inside a changed line, and folds long runs of the same
 * lines. The comparison is Slop Compare's own (diff/js/core/text.js, Myers' diff, loaded the first time the card opens),
 * so both apps agree; the drawing is this page's. Live while the card is open. A file can go into the second box
 * (Open a file…, or a drop on it: the intake, spec 'text' with side 'other').
 * TX.compare = { wire, open(on), other(), setOther(text), swap(), result() → { summary: { changed, added, removed, same }, … } | null }.
 * Classic script. */
(function (g) {
  'use strict';
  const TX = (g.TX = g.TX || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const num = (n) => (g.SlopI18n ? g.SlopI18n.num(n) : String(n));
  const $ = (id) => document.getElementById(id);
  const HERE = (document.currentScript && document.currentScript.src) || location.href;
  const MAX_ROWS = 3000;
  let D = null, loading = null, timer = 0, res = null, opened = new Set();

  /** Slop Compare's text diff, loaded once. */
  function core() {
    if (D) return Promise.resolve(D);
    return (loading = loading || import(new URL('../../diff/js/core/text.js', HERE).href).then((m) => (D = m), (e) => { loading = null; throw e; }));
  }
  const span = (cls, text) => { const s = document.createElement('span'); s.className = cls; if (text != null) s.textContent = text; return s; };
  function marked(pieces, tag) {
    const out = span('tx-d-c');
    for (const p of pieces) { if (p.ch) { const m = document.createElement(tag); m.textContent = p.text; out.append(m); } else out.append(p.text); }
    return out;
  }
  function line(kind, n, content) {
    const d = document.createElement('div');
    d.className = 'tx-d tx-d-' + kind;
    const sign = span('tx-d-s', kind === 'del' ? '−' : kind === 'ins' ? '+' : ''), label = kind === 'del' ? t('text.cmp.removed') : kind === 'ins' ? t('text.cmp.added') : '';
    if (label) sign.title = label;
    d.append(span('tx-d-n', n >= 0 ? String(n + 1) : ''), sign, typeof content === 'string' ? span('tx-d-c', content) : content);
    return d;
  }
  function draw(r) {
    const out = [];
    let rows = 0;
    const eq = (row) => out.push(line('eq', row.b, r.b[row.b]));
    for (const it of D.visible(r.rows, r.blocks, 2)) {
      if (rows > MAX_ROWS) break;
      if (it.t === 'fold') {
        if (opened.has(it.from)) { for (let i = it.from; i < it.to; i++) eq(r.rows[i]); rows += it.to - it.from; continue; }
        const b = document.createElement('button'), n = it.to - it.from;
        b.type = 'button'; b.className = 'tx-d-fold'; b.dataset.fold = it.from;
        b.textContent = t('text.cmp.fold', { n, count: num(n) });
        out.push(b); continue;
      }
      rows++;
      if (it.t === 'eq') eq(it);
      else if (it.t === 'del') out.push(line('del', it.a, r.a[it.a]));
      else if (it.t === 'ins') out.push(line('ins', it.b, r.b[it.b]));
      else {
        const w = D.diffWords(r.a[it.a], r.b[it.b]);
        const whole = w.similarity < 0.3;
        out.push(line('del', it.a, whole ? r.a[it.a] : marked(w.a, 'del')), line('ins', it.b, whole ? r.b[it.b] : marked(w.b, 'ins')));
      }
    }
    if (rows > MAX_ROWS) { const p = span('tx-note', t('text.cmp.cut', { n: num(MAX_ROWS) })); out.push(p); }
    $('tx-diff').replaceChildren(...out);
  }
  async function paint() {
    clearTimeout(timer); timer = 0;
    if ($('tx-cmp-body').hidden) return null;
    const a = TX.editor.get(), b = other(), sum = $('tx-cmp-sum');
    if (!b) { res = null; sum.textContent = t('text.cmp.add_other'); $('tx-diff').replaceChildren(); return null; }
    try { await core(); } catch (e) { sum.textContent = t('text.cmp.failed', { why: e.message }); return null; }
    res = D.diffLines(a, b);
    // a changed line is a removed and an added one in the diff's stats: counted once here, as changed
    const s = res.stats, k = res.summary = { changed: s.changed, added: s.added - s.changed, removed: s.removed - s.changed, same: !s.blocks && !s.newlineOnly };
    sum.textContent = k.same ? t('text.cmp.same') : s.newlineOnly ? t('text.cmp.newline') : t('text.cmp.sum', { changed: num(k.changed), added: num(k.added), removed: num(k.removed) });
    draw(res);
    return res;
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(paint, 250); };
  const other = () => $('tx-other').value;
  function setOther(text) { $('tx-other').value = String(text == null ? '' : text); open(true); opened = new Set(); TX.state.touch(); return paint(); }
  function open(on) {
    const body = $('tx-cmp-body'), btn = $('tx-cmp-open');
    body.hidden = !on;
    btn.setAttribute('aria-expanded', String(!!on));
    btn.textContent = on ? t('text.cmp.close') : t('text.cmp.open');
    if (on) { core().catch(() => {}); paint(); }
  }
  /** The two texts change places: the other one goes into the box (one undo step), the box's into the other. */
  function swap() {
    const a = TX.editor.get(), b = other();
    $('tx-other').value = a;
    TX.editor.set(b, t('text.cmp.swapped'));
    TX.state.touch();
    return paint();
  }
  function wire() {
    $('tx-cmp-open').addEventListener('click', () => { open($('tx-cmp-body').hidden); if (!$('tx-cmp-body').hidden && !other()) $('tx-other').focus(); });
    $('tx-other').addEventListener('input', () => { opened = new Set(); TX.state.touch(); soon(); });
    $('tx-other-open').addEventListener('click', () => g.SlopIntake.pick({ to: 'text', data: { side: 'other' }, multiple: false }));
    $('tx-cmp-swap').addEventListener('click', swap);
    $('tx-cmp-clear').addEventListener('click', () => { setOther(''); $('tx-other').focus(); });
    $('tx-diff').addEventListener('click', (e) => { const b = e.target.closest('.tx-d-fold'); if (b) { opened.add(Number(b.dataset.fold)); draw(res); } });
    g.SlopIntake.dropTarget($('tx-other'), { to: 'text', data: () => ({ side: 'other' }) });
    TX.editor.onChange((why) => { if (why !== 'select' && !$('tx-cmp-body').hidden) soon(); });
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(() => { open(!$('tx-cmp-body').hidden); });
  }
  TX.compare = { wire, open, other, setOther, swap, paint, result: () => res };
})(window);
