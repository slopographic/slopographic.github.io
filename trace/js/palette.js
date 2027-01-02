/* Slop Trace: the colours found (colour mode), in the panel. One row per colour of the stack, bottom first: its swatch,
 * its hex code and its share of the picture, the background marked; each row is a toggle (pressed = traced), so a colour
 * can be left out (its pixels are then clear) and brought back. Classic script; window.SlopTraceApp.palette:
 * paint(container), toggle(fill). */
(function (g) {
  'use strict';
  const A = g.SlopTraceApp, S = () => A.state;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const pct = (v) => (g.SlopI18n && g.SlopI18n.num ? g.SlopI18n.num(Math.round(v * 1000) / 10) : String(Math.round(v * 1000) / 10)) + '%';

  function toggle(fill) {
    const hidden = S().opts.hidden.slice(), i = hidden.indexOf(fill);
    if (i >= 0) hidden.splice(i, 1); else hidden.push(fill);
    return S().set({ hidden });
  }
  let drawn = '';
  /** The palette of the current result, or a note while there is none (black and white, or still tracing). Drawn again
   *  only when it changed, so a row being clicked while a trace runs stays the same element. */
  function paint(box) {
    const r = S().result, list = r && r.mode === 'color' ? r.palette : null;
    const sig = JSON.stringify([list, S().opts.hidden, !!S().pic, g.SlopI18n && g.SlopI18n.get ? g.SlopI18n.get() : '']);
    if (sig === drawn && box.firstChild) return;
    drawn = sig;
    if (!list || !list.length) {
      box.replaceChildren(Object.assign(document.createElement('p'), { className: 'sf-note', textContent: S().pic ? t('trace.palette.wait') : t('trace.palette.none') }));
      return;
    }
    const head = Object.assign(document.createElement('p'), { className: 'sf-note', textContent: t('trace.palette.hint') });
    const ul = document.createElement('ul');
    ul.className = 'tr-colors';
    ul.setAttribute('aria-label', t('trace.palette.label'));
    const hidden = S().opts.hidden;
    for (const c of list) {
      const off = hidden.includes(c.fill), li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button';
      b.className = 'tr-color';
      b.dataset.fill = c.fill;
      b.setAttribute('aria-pressed', String(!off));
      const chip = document.createElement('span');
      chip.className = 'tr-chip';
      chip.style.background = c.fill;
      const label = document.createElement('span');
      label.className = 'tr-color-name';
      label.textContent = c.fill + (c.background ? ' · ' + t('trace.palette.background') : '');
      const share = document.createElement('span');
      share.className = 'tr-color-share';
      share.textContent = off ? t('trace.palette.left_out') : pct(c.share);
      b.title = off ? t('trace.palette.show', { color: c.fill }) : t('trace.palette.hide', { color: c.fill });
      b.append(chip, label, share);
      b.addEventListener('click', () => toggle(c.fill));
      li.append(b);
      ul.append(li);
    }
    const focused = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.fill : null;
    box.replaceChildren(head, ul);
    if (focused) { const again = box.querySelector(`[data-fill="${focused}"]`); if (again) again.focus({ preventScroll: true }); }
  }
  A.palette = { paint, toggle };
})(window);
