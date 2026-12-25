/* Slop Text: the text box. One way to change the text for every tool, command and file: write(), which
 *   - puts the new words in with the browser's own insertText where it can (so Ctrl+Z in the box undoes a tool too, and
 *     Ctrl+Shift+Z redoes it), else sets the value (a phone, where focusing the box would open the keyboard, or a huge text);
 *   - records one step in the page's undo history (shared/ui/undo.js, SlopUndo): the toast's Undo, Ctrl+Z outside the box,
 *     the commands' and the assistant's Undo; a step the person typed over is gone (the box's own Ctrl+Z still has it);
 *   - keeps the keyboard focus where it was (a panel button stays focused) and the changed part selected.
 * scope(lines) is what a tool changes: the selection, or the whole text when nothing is selected; with lines: true the
 * selection grows to whole lines. TX.editor = { el, get, set, write, load, scope, selection, select, history, undo, onChange, wire }.
 * Classic script. */
(function (g) {
  'use strict';
  const TX = (g.TX = g.TX || {});
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const $ = (id) => document.getElementById(id);
  const fns = new Set();
  let ta = null, applying = false, history = null, empty = null;
  const BIG = 3000000;   // characters: past this the value is set directly (the browser's undo of a huge insert is slow)

  const get = () => (ta ? ta.value : '');
  const selection = () => (ta ? { start: ta.selectionStart, end: ta.selectionEnd } : { start: 0, end: 0 });
  function changed(why) { if (empty) empty.hidden = !!get(); fns.forEach((fn) => fn(why || 'edit')); if (TX.state) TX.state.touch(); }

  /** What a tool changes: { start, end, text, whole }. lines: the selection grown to the whole lines it touches. */
  function scope(lines) {
    const v = get(), s = selection();
    if (s.start === s.end) return { start: 0, end: v.length, text: v, whole: true };
    let a = s.start, b = s.end;
    if (lines) {
      a = v.lastIndexOf('\n', a - 1) + 1;
      if (b > a && v[b - 1] === '\n') b--;   // a selection that ends at the start of a line leaves that line out
      const nl = v.indexOf('\n', b);
      b = nl < 0 ? v.length : nl;
    }
    return { start: a, end: b, text: v.slice(a, b), whole: a === 0 && b === v.length };
  }

  const coarse = () => !!(g.matchMedia && g.matchMedia('(pointer: coarse)').matches);
  /** Replaces [start, end) with str in the box, the browser's way when it can. Returns true when the text changed. */
  function put(start, end, str) {
    const before = get(), want = before.slice(0, start) + str + before.slice(end);
    if (want === before) return false;
    applying = true;
    try {
      let done = false;
      if (!coarse() && want.length < BIG && typeof document.execCommand === 'function') {
        const back = document.activeElement;
        ta.focus({ preventScroll: true });
        ta.setSelectionRange(start, end);
        try { done = document.execCommand('insertText', false, str) && get() === want; } catch (e) { done = false; }   // compat-ok: execCommand insertText keeps the box's own undo; the value is set where it fails
        if (!done && get() !== before && get() !== want) ta.value = before;   // a browser that inserted something else
        if (back && back !== ta && back !== document.body && back.focus) back.focus({ preventScroll: true });
      }
      if (!done) ta.value = want;
    } finally { applying = false; }
    return true;
  }

  /** Writes str over [start, end) as one undo step called label. select: the new part selected (a tool on a selection),
   * else the caret stays where it was. */
  function write(start, end, str, label, { select = false, why = 'tool' } = {}) {
    const before = get(), caret = Math.min(selection().end, before.length);
    if (!put(start, end, str)) return false;
    const after = get(), place = (a, b) => ta.setSelectionRange(a, b);
    if (select) place(start, start + str.length); else place(Math.min(caret, after.length), Math.min(caret, after.length));
    history.push(label, async () => {
      if (get() !== after) return { ok: false, message: t('text.undo.typed') };
      put(0, after.length, before);
      if (select) place(start, end); else place(caret, caret);
      changed('undo');
      return { ok: true };
    });
    changed(why);
    return true;
  }
  /** The whole text replaced (a file, the sample, the assistant). */
  const set = (text, label, opts) => write(0, get().length, String(text == null ? '' : text), label, opts);

  async function undo() {
    const r = await history.undo();
    if (g.SlopUI) g.SlopUI.toast(r.ok ? t('text.undo.done', { what: r.label }) : r.message);
    return r;
  }

  function wire() {
    ta = $('tx-text'); empty = $('tx-empty');
    history = g.SlopUndo.create({ limit: 60 });
    ta.addEventListener('input', () => { if (!applying) { history.clear(); changed('typing'); } });
    // the selection's counts follow the caret and the mouse
    let raf = 0;
    const sel = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fns.forEach((fn) => fn('select')); }); };
    for (const ev of ['select', 'keyup', 'pointerup', 'focus']) ta.addEventListener(ev, sel);
    document.addEventListener('selectionchange', () => { if (document.activeElement === ta) sel(); });
    g.SlopUndo.keys(history, undo);
    // a file dropped on the box: the intake (spec 'text'), with an outline while it is over the box
    const box = $('tx-edit');
    g.SlopIntake.dropTarget(box, { to: 'text', data: () => ({ side: 'main' }) });
    const off = () => box.classList.remove('tx-over');
    box.addEventListener('dragover', (e) => { if (e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files')) box.classList.add('tx-over'); }); // i18n-ignore: a drag type, not words
    box.addEventListener('dragleave', (e) => { if (!box.contains(e.relatedTarget)) off(); });
    document.addEventListener('slop:intake-before', off);
    changed('load');
  }

  TX.editor = { get el() { return ta; }, get, set, write, scope, selection, undo, wire,
    get history() { return history; }, onChange: (fn) => { fns.add(fn); return () => fns.delete(fn); },
    /** The saved draft put back at boot: no undo step, the box's own undo starts here. */
    load(text) { ta.value = String(text == null ? '' : text); history.clear(); changed('load'); },
    /** Puts the caret or a selection in the box and shows it (find next, a keyword). */
    select(start, end) {
      if (!ta) return;
      const back = coarse() ? null : document.activeElement;
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(start, end);
      reveal(start);
      if (back && back !== ta && back.focus && back.closest && back.closest('.tx-panel, .tx-card')) back.focus({ preventScroll: true });
    },
  };
  /** Scrolls the box so the character at index i is in view: a mirror of the box measures where its line is. */
  function reveal(i) {
    const m = document.createElement('div'), cs = getComputedStyle(ta);
    for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'lineHeight', 'paddingTop', 'paddingLeft', 'paddingRight', 'tabSize', 'direction']) m.style[p] = cs[p];
    Object.assign(m.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '-9999px', width: ta.clientWidth + 'px', boxSizing: 'border-box', whiteSpace: 'pre-wrap', overflowWrap: 'break-word' });
    m.textContent = get().slice(0, i);
    const mark = document.createElement('span'); mark.textContent = '\u200b'; m.append(mark);
    document.body.append(m);
    const y = mark.offsetTop;
    m.remove();
    if (y < ta.scrollTop || y > ta.scrollTop + ta.clientHeight - 40) ta.scrollTop = Math.max(0, y - ta.clientHeight / 3);
    const r = ta.getBoundingClientRect();
    if (r.top < 0 || r.bottom > g.innerHeight) ta.scrollIntoView({ block: 'nearest' });
  }
})(window);
