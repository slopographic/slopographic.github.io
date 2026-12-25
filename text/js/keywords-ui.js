/* Slop Text: the keyword density card (core/keywords.js), drawn after each count (js/stats.js onPaint): the words, or
 * the two- and three-word phrases, used most, with how often and their share of all words; the common words of the
 * text's language left out unless the box is unticked. A keyword is a button: it finds the word in the text (the panel's
 * Find, js/find-ui.js); a right-click or the Menu key on it offers Find, Replace… and Copy.
 * TX.kw = { wire, paint, result() → the last density() }. Classic script. */
(function (g) {
  'use strict';
  const TX = (g.TX = g.TX || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const num = (n, o) => (g.SlopI18n ? g.SlopI18n.num(n, o) : String(n));
  const $ = (id) => document.getElementById(id);
  const FEW = 10, MANY = 100;
  let all = false, res = null, seen = null;

  /** The language's name in the page's language (Intl.DisplayNames), or its code. */
  function langName(code) {
    try { return new Intl.DisplayNames([TX.state.locale() || 'en'], { type: 'language' }).of(code); } catch (e) { return code; }
  }
  function row(r) {
    const tr = document.createElement('tr'), td = () => document.createElement('td');
    const a = td(), b = td(), c = td(), btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'tx-kw-term'; btn.textContent = r.term; btn.dataset.term = r.term;
    btn.title = t('text.kw.find_tip', { term: r.term });
    a.append(btn);
    b.textContent = num(r.count); b.className = 'tx-num-c';
    c.className = 'tx-num-c';
    const bar = document.createElement('span'); bar.className = 'tx-kw-bar'; bar.style.setProperty('--w', Math.min(100, r.pct * 4).toFixed(1) + '%');
    c.append(bar, document.createTextNode(num(r.pct / 100, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })));
    tr.append(a, b, c);
    return tr;
  }
  function paint(an) {
    an = an || TX.stats.last();
    const o = TX.state.get(), K = g.SlopText.keywords;
    if (seen === an && res && res.opts === JSON.stringify([o.kwN, o.kwCommon])) return res;
    seen = an;
    res = K.density(an.list, an.text, { n: o.kwN, common: o.kwCommon, locale: TX.state.locale(), top: MANY });
    res.opts = JSON.stringify([o.kwN, o.kwCommon]);
    for (const b of $('tx-kw-n').querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.dataset.n) === o.kwN));
    $('tx-kw-common').checked = o.kwCommon;
    const rows = all ? res.rows : res.rows.slice(0, FEW);
    $('tx-kw-body').replaceChildren(...rows.map(row));
    const empty = !res.rows.length;
    $('tx-kw-t').hidden = empty;
    const more = $('tx-kw-more');
    more.hidden = res.rows.length <= FEW;
    more.textContent = all ? t('text.kw.fewer') : t('text.kw.more', { n: res.rows.length });
    more.setAttribute('aria-expanded', String(all));
    const notes = [];
    if (res.total) notes.push(t('text.kw.totals', { n: res.total, total: num(res.total), unique: num(res.unique) }));
    if (o.kwCommon && res.total) notes.push(res.lang ? t('text.kw.left_out', { lang: langName(res.lang) }) : t('text.kw.no_list'));
    if (empty) notes.push(!res.total ? t('text.kw.empty') : o.kwN > 1 ? t('text.kw.no_phrases') : t('text.kw.none'));
    $('tx-kw-note').textContent = notes.join(' ');
    return res;
  }
  /** A keyword's menu: find it, replace it, copy it. */
  function menu(term) {
    return [
      { label: t('text.kw.find'), act: () => TX.find.search(term) },
      { label: t('text.kw.replace'), act: () => TX.find.search(term, { replace: true }) },
      { label: t('text.kw.copy'), act: () => navigator.clipboard.writeText(term).then(() => g.SlopUI.toast(t('text.kw.copied', { term })), () => g.SlopUI.toast(t('text.out.copy_failed'))) },
    ];
  }
  function wire() {
    TX.stats.onPaint(paint);
    $('tx-kw-n').addEventListener('click', (e) => { const b = e.target.closest('button[data-n]'); if (b) TX.state.set({ kwN: Number(b.dataset.n) }); });
    $('tx-kw-common').addEventListener('change', (e) => TX.state.set({ kwCommon: e.target.checked }));
    $('tx-kw-more').addEventListener('click', () => { all = !all; seen = null; paint(); });
    $('tx-kw-body').addEventListener('click', (e) => { const b = e.target.closest('.tx-kw-term'); if (b) TX.find.search(b.dataset.term); });
    if (g.SlopCtx) g.SlopCtx.bind($('tx-kw-body'), (target) => { const b = target.closest && target.closest('tr'); const x = b && b.querySelector('.tx-kw-term'); return x ? menu(x.dataset.term) : null; });
  }
  TX.kw = { wire, paint: () => { seen = null; return paint(); }, result: () => res, menu };
})(window);
