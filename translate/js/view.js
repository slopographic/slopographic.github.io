/* Slop Translate: the middle of the page. The language bar (From, ⇄, To), the two boxes with their counts, the chips
 * (the language Detect found, the file the text came from), the empty page with its examples, the state line, the
 * progress bar and the error line. paint() draws it from the state; the Lines view is lines.js. Classic script.
 * Exposes SlopTranslate.view = { fillLangs(), paint(), setOut(text), status(text, kind), error(text), progress(done, total),
 *   kindLabel(kind), langName(code) }. */
(function (g) {
  'use strict';
  const T = g.SlopTranslate, U = T.util, S = T.state, $ = U.$, t = U.t;
  const langName = (code) => T.langs.name(code, U.ui());

  /** A language menu: Detect first (From only), the common languages, then the rest by name. */
  function fill(sel, withAuto) {
    const keep = sel.value;
    const o = T.langs.options(U.ui());
    const opt = (code, label) => U.el('option', { value: code }, label);
    sel.replaceChildren(
      ...(withAuto ? [opt('auto', t('translate.app.detect'))] : []),
      U.el('optgroup', { label: t('translate.app.common') }, o.common.map((x) => opt(x.code, x.name))),
      U.el('optgroup', { label: t('translate.app.more_langs') }, o.more.map((x) => opt(x.code, x.name))));
    if (keep) sel.value = keep;
  }
  function fillLangs() { fill($('tl-from'), true); fill($('tl-to'), false); paint(); }

  function kindLabel(kind) {
    return t({ srt: 'translate.kind.srt', vtt: 'translate.kind.vtt', md: 'translate.kind.md' }[kind] || 'translate.kind.text');
  }
  function counts(id, text) {
    const c = T.units.counts(text);
    $(id).textContent = text ? t('translate.app.counts', { chars: c.chars, words: c.words }) : '';
  }
  function paint() {
    const src = $('tl-src').value, out = $('tl-out').value;
    if ($('tl-from').value !== S.from) $('tl-from').value = S.from;
    if ($('tl-to').value !== S.to) $('tl-to').value = S.to;
    const det = $('tl-detected');
    det.hidden = !(S.from === 'auto' && S.detected && src.trim());
    if (!det.hidden) det.textContent = t('translate.app.detected', { lang: langName(S.detected.lang) });
    const file = $('tl-file');
    file.hidden = !S.file;
    if (S.file) { file.textContent = S.file.name; file.title = t('translate.app.file_tip', { kind: kindLabel(S.kind) }); }
    const empty = !src.trim() && !out.trim() && !S.busy;
    $('tl-empty').hidden = !empty;
    const lines = S.view === 'lines' && !empty;
    $('tl-out').hidden = empty || lines;
    $('tl-lines').hidden = !lines;
    $('tl-work').classList.toggle('tl-is-lines', lines);
    $('tl-clear').disabled = !src && !out;
    $('tl-swap').disabled = S.busy;
    $('tl-out').readOnly = S.busy;
    $('tl-out').lang = S.to || '';
    $('tl-src').lang = S.from === 'auto' ? (S.detected ? S.detected.lang : '') : S.from;
    $('tl-out').dir = $('tl-src').dir = 'auto';
    counts('tl-src-count', src);
    counts('tl-out-count', out);
    $('tl-work').classList.toggle('tl-stale', S.stale && !!out);
    if (lines && T.lines) T.lines.render();
  }
  function setOut(text) { $('tl-out').value = text; paint(); }
  function status(text, kind) {
    const s = $('tl-state');
    s.textContent = text || '';
    s.className = 'tl-state' + (kind ? ' tl-' + kind : '');
  }
  function error(text) {
    const e = $('tl-err');
    e.textContent = text || '';
    e.hidden = !text;
  }
  function progress(done, total) {
    const p = $('tl-prog');
    p.hidden = !total || done >= total;
    p.max = Math.max(1, total || 1); p.value = done || 0;
  }
  T.view = { fillLangs, paint, setOut, status, error, progress, kindLabel, langName };
})(window);
