/* Slop Speak: the text in the middle. Editing, it is a plain text box (the browser's own undo keeps every change, also
 * a file opened or a sample put in: they are typed in with insertText where the browser has it). Reading, the same text
 * shows sentence by sentence, the one being read marked and kept in view, the word being said marked too where the voice
 * tells it; a click (or Enter) on a sentence reads from there, Space pauses, the arrows go to the next or previous one,
 * Escape stops; a right-click (or the Menu key) has Read from here and Copy. Classic script: SlopSpeak.view.
 *   wire(hooks)          hooks: { changed(), playFrom(i), toggle(), stop(), next(), prev(), edit() }
 *   text(), setText(text, { undoable }), caret() → character index, focus()
 *   reading(pieces | null)   show the reader with these pieces (null: back to the text box)
 *   mark(i), word(i, start, end), size(v), stats(words, secs, at, total), empty() */
(function (g) {
  'use strict';
  const R = (g.SlopSpeak = g.SlopSpeak || {});
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  let hooks = {}, spans = [], cur = -1, src = '', shown = null;

  function wire(h) {
    hooks = h;
    const box = $('sp-text'), reader = $('sp-reader');
    box.addEventListener('input', () => { refreshEmpty(); hooks.changed(); });
    $('sp-clear').addEventListener('click', () => clear());
    $('sp-edit').addEventListener('click', () => hooks.edit());
    reader.addEventListener('click', (e) => { const s = e.target.closest('.sp-s'); if (s) hooks.playFrom(+s.dataset.i); });
    reader.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key;
      if (k === ' ' || k === 'k') hooks.toggle();
      else if (k === 'ArrowDown' || k === 'ArrowRight') hooks.next();
      else if (k === 'ArrowUp' || k === 'ArrowLeft') hooks.prev();
      else if (k === 'Escape') hooks.stop();
      else if (k === 'Enter') { const s = document.activeElement && document.activeElement.closest && document.activeElement.closest('.sp-s'); hooks.playFrom(s ? +s.dataset.i : Math.max(0, cur)); }
      else return;
      e.preventDefault();
    });
    if (g.SlopCtx) g.SlopCtx.bind(reader, (target) => {
      const s = target && target.closest ? target.closest('.sp-s') : null, i = s ? +s.dataset.i : cur;
      if (i < 0 || !shown) return null;
      return [
        { label: t('speak.ctx.read_here'), act: () => hooks.playFrom(i) },
        { label: t('speak.ctx.copy'), act: () => copy(shown[i].text) },
        '-',
        { label: t('speak.app.edit'), act: () => hooks.edit() },
      ];
    });
    refreshEmpty();
  }
  function copy(s) {
    const done = () => g.SlopUI && g.SlopUI.toast(t('speak.ctx.copied'));
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(done, () => {});
  }
  const text = () => $('sp-text').value;
  /** Replaces the text; undoable: through the browser's own undo (Ctrl+Z), where insertText is supported. */
  function setText(s, o) {
    const box = $('sp-text');
    let typed = false;
    if (o && o.undoable && document.execCommand) {
      const hidden = box.offsetParent === null;
      if (!hidden) {
        box.focus({ preventScroll: true }); box.select();
        try { typed = s ? document.execCommand('insertText', false, s) : document.execCommand('delete'); } catch (e) { typed = false; }
      }
    }
    if (!typed || box.value !== s) box.value = s;
    box.setSelectionRange(0, 0); box.scrollTop = 0;
    refreshEmpty(); hooks.changed && hooks.changed();
  }
  function clear() {
    const before = text();
    if (!before) return;
    setText('', { undoable: true });
    if (g.SlopUI) g.SlopUI.toast(t('speak.app.cleared'), 6000, { label: t('speak.app.undo'), run: () => setText(before, { undoable: true }) });
  }
  const caret = () => { const b = $('sp-text'); return b.selectionStart === b.value.length ? 0 : b.selectionStart || 0; };
  function refreshEmpty() { $('sp-empty').hidden = !!text().trim() || !!shown; $('sp-clear').hidden = !text() || !!shown; }

  /** The reader: each piece a span in the text's own order; what lies between them (spaces, line ends) kept. */
  function reading(pieces) {
    const box = $('sp-text'), reader = $('sp-reader');
    if (!pieces) {
      shown = null; spans = []; cur = -1;
      reader.hidden = true; box.hidden = false; $('sp-edit').hidden = true;
      refreshEmpty();
      return;
    }
    if (shown !== pieces || src !== text()) {
      src = text(); shown = pieces; spans = [];
      const frag = document.createDocumentFragment();
      let at = 0;
      pieces.forEach((p, i) => {
        if (p.start > at) frag.append(src.slice(at, p.start));
        const s = document.createElement('span');
        s.className = 'sp-s'; s.dataset.i = String(i); s.textContent = src.slice(p.start, p.end);
        spans.push(s); frag.append(s);
        at = p.end;
      });
      if (at < src.length) frag.append(src.slice(at));
      reader.replaceChildren(frag);
      cur = -1;
    }
    box.hidden = true; reader.hidden = false; $('sp-edit').hidden = false;
    refreshEmpty();
  }
  function mark(i) {
    if (cur >= 0 && spans[cur]) { spans[cur].classList.remove('sp-cur'); spans[cur].removeAttribute('aria-current'); spans[cur].textContent = shown[cur] ? src.slice(shown[cur].start, shown[cur].end) : spans[cur].textContent; }
    cur = i;
    const s = spans[i];
    if (!s) return;
    s.classList.add('sp-cur'); s.setAttribute('aria-current', 'true');
    const box = $('sp-page').getBoundingClientRect(), r = s.getBoundingClientRect();
    if (r.top < box.top + 8 || r.bottom > box.bottom - 8) s.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  /** The word being said, inside the sentence being read (start and end index the piece's text). */
  function word(i, start, end) {
    const s = spans[i], p = shown && shown[i];
    if (!s || !p || !$('sp-words').checked) return;
    const whole = src.slice(p.start, p.end), m = document.createElement('mark');
    m.className = 'sp-w'; m.textContent = whole.slice(start, end);
    s.replaceChildren(whole.slice(0, start), m, whole.slice(end));
  }
  function size(v) { $('sp-page').dataset.size = v; }
  function stats(words, secs, at, total) {
    const parts = [];
    if (words) parts.push(t('speak.app.words', { n: words }), t('speak.app.time', { time: clock(secs) }));
    if (total) parts.push(t('speak.app.sentence', { n: at + 1, total }));
    $('sp-stats').textContent = parts.join(' · ');
  }
  function clock(secs) { const m = Math.floor(secs / 60), s = secs % 60; return m ? (s ? t('speak.app.min_sec', { m, s }) : t('speak.app.min', { m })) : t('speak.app.sec', { s: Math.max(1, s) }); }
  function mode(words) { $('sp-mode').textContent = words || ''; }
  R.view = { wire, text, setText, caret, reading, mark, word, size, stats, mode, clock, focus: () => (shown ? $('sp-reader') : $('sp-text')).focus({ preventScroll: true }), current: () => cur, refreshEmpty };
})(window);
