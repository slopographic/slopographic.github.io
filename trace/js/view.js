/* Slop Trace: the view. Empty, it says what the tool does, with the drop zone and two samples (a colour logo, a pen
 * drawing). With a picture: the original and its trace side by side (on a phone one above the other), or either alone;
 * Outlines draws the traced paths as thin lines to show the nodes' work; both panes zoom and pan together (js/zoom.js);
 * the toolbar has undo and redo for the settings. Under the stage: what was made (colours, nodes, size) or what went
 * wrong, in plain words. The result is the trace's own SVG, put in the page as it will be saved. Classic script;
 * window.SlopTraceApp.view: wire(), paint(kind), show(mode), mode(), outlines(on?). */
(function (g) {
  'use strict';
  const A = g.SlopTraceApp, S = () => A.state, $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const MODES = ['side', 'result', 'original'], KEY = 'slop-trace:view';
  let mode = 'side', lines = false, shownPic = null, shownSvg = null;

  function remember() { try { g.localStorage.setItem(KEY, JSON.stringify({ mode, lines })); } catch (e) { /* not kept */ } }
  function recall() { try { const v = JSON.parse(g.localStorage.getItem(KEY) || 'null'); if (v && MODES.includes(v.mode)) { mode = v.mode; lines = !!v.lines; } } catch (e) { /* defaults */ } }
  function show(m) {
    if (!MODES.includes(m)) return;
    mode = m;
    for (const id of MODES) $('tr-show-' + id).setAttribute('aria-pressed', String(id === mode));
    $('tr-pane-orig').hidden = mode === 'result';
    $('tr-pane-result').hidden = mode === 'original';
    $('tr-stage').dataset.mode = mode;
    remember();
    requestAnimationFrame(() => A.zoom.apply());
  }
  function outlines(on) {
    lines = on == null ? !lines : !!on;
    $('tr-outlines').setAttribute('aria-pressed', String(lines));
    $('tr-pane-result').classList.toggle('is-lines', lines);
    remember();
    return lines;
  }
  const kb = (b) => (g.SlopHub && g.SlopHub.fmtSize ? g.SlopHub.fmtSize(b) : Math.max(1, Math.round(b / 1024)) + ' KB');
  const num = (n) => (g.SlopI18n && g.SlopI18n.num ? g.SlopI18n.num(n) : String(n));
  /** The line under the stage: the trace's numbers, a note about the picture, or the failure. */
  function status() {
    const st = S(), r = st.result, out = $('tr-status');
    out.classList.toggle('is-error', !!st.error);
    if (st.error) { out.textContent = st.error; return; }
    if (!r) { out.textContent = st.busy ? t('trace.run.tracing') : ''; return; }
    const parts = [];
    if (!r.layers.length) parts.push(t(r.mode === 'color' ? 'trace.view.empty_color' : 'trace.view.empty_mono'));
    else {
      if (r.mode === 'color') parts.push(t('trace.view.colors', { n: r.layers.length }));
      parts.push(t('trace.view.nodes', { n: r.stats.nodes, count: num(r.stats.nodes) }), kb(r.stats.bytes));
    }
    if (r.source === 'alpha') parts.push(t('trace.view.from_alpha'));
    if (st.pic && st.pic.scaled) parts.push(t('trace.view.scaled', { w: st.pic.width, h: st.pic.height }));
    out.textContent = parts.join(' · ');
  }
  function paintPicture() {
    const pic = S().pic;
    $('tr-work').hidden = !pic;
    $('tr-empty').hidden = !!pic;
    if (!pic || pic === shownPic) return;
    shownPic = pic; shownSvg = null;
    const art = $('tr-orig-art');
    art.replaceChildren(pic.canvas);
    pic.canvas.className = 'tr-orig';
    pic.canvas.setAttribute('role', 'img');
    pic.canvas.setAttribute('aria-label', t('trace.view.original_of', { name: pic.name }));
    $('tr-result').replaceChildren();
    A.zoom.size(pic.width, pic.height);
  }
  function paintResult() {
    const r = S().result, box = $('tr-result');
    if (!r) { if (!S().busy) box.replaceChildren(); shownSvg = null; return; }
    if (r.svg === shownSvg) return;
    shownSvg = r.svg;
    const doc = new DOMParser().parseFromString(r.svg, 'image/svg+xml'), svg = doc.documentElement;
    if (!svg || svg.nodeName !== 'svg') { box.replaceChildren(); return; }
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', t('trace.view.result_label', { n: r.layers.length }));
    svg.classList.add('tr-svg');
    box.replaceChildren(document.importNode(svg, true));
  }
  function paintBusy() {
    const st = S(), b = $('tr-busy'), p = st.progress;
    b.hidden = !st.busy;
    $('tr-stage').classList.toggle('is-busy', st.busy);
    b.textContent = p && p.step === 'layer' ? t('trace.run.layer', { n: p.index + 1, total: p.count }) : t('trace.run.tracing');
    $('tr-undo').disabled = !st.canUndo();
    $('tr-redo').disabled = !st.canRedo();
  }
  function paint(kind) {
    if (!kind || kind === 'picture') paintPicture();
    if (!kind || kind === 'picture' || kind === 'result') paintResult();
    paintBusy();
    status();
  }
  function zoomed(k, fitted) {
    $('tr-pane-orig').classList.toggle('is-pixels', k >= 3);   // zoomed in far, the picture's own pixels show sharp
    const b = $('tr-zoom-level');
    b.textContent = Math.round(k * 100) + '%';
    b.setAttribute('aria-pressed', String(fitted));
  }
  function wire() {
    recall();
    for (const id of MODES) $('tr-show-' + id).addEventListener('click', () => show(id));
    $('tr-outlines').addEventListener('click', () => outlines());
    $('tr-undo').addEventListener('click', () => S().undo());
    $('tr-redo').addEventListener('click', () => S().redo());
    $('tr-zoom-in').addEventListener('click', () => A.zoom.by(1.25));
    $('tr-zoom-out').addEventListener('click', () => A.zoom.by(0.8));
    $('tr-zoom-level').addEventListener('click', () => (A.zoom.isFit() ? A.zoom.actual() : A.zoom.fit()));
    A.zoom.wire($('tr-stage'), [$('tr-pane-orig'), $('tr-pane-result')], zoomed);
    show(mode); outlines(lines);
    S().on(paint);
    paint();
  }
  A.view = { wire, paint, show, mode: () => mode, outlines };
})(window);
