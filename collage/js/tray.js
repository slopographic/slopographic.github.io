/* Slop Collage: the photo strip under the collage. Every photo added, in the collage's order (each with the number of its
 * cell), then the ones that are in no cell (dimmed). A click puts a photo in the selected cell (else the first empty
 * one); a drag (up from the strip, on a phone) puts it in the cell it is dropped on; × takes it out of the collage
 * (Undo brings it back). Classic script; window.CL.tray: mount(), paint(). */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {});
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const S = () => CL.state, A = () => CL.act, V = () => CL.stage, P = () => CL.photos;
  let box = null, strip = null, drag = null, drawn = '';

  function mount() {
    box = $('cl-tray'); strip = $('cl-strip');
    $('cl-tray-add').addEventListener('click', () => A().add(null));
    strip.addEventListener('click', (e) => {
      const x = e.target.closest('.cl-thumb-x'), b = e.target.closest('.cl-thumb');
      if (x) { A().forget(x.dataset.id); return; }
      if (b && !b.dataset.dragged) A().placeSomewhere(b.dataset.id);
      if (b) delete b.dataset.dragged;
    });
    strip.addEventListener('pointerdown', down);
    strip.addEventListener('pointermove', move);
    strip.addEventListener('pointerup', up);
    strip.addEventListener('pointercancel', () => stop(null));
    S().on((k) => { if (k !== 'live') paint(); });
    if (g.SlopI18n && g.SlopI18n.on) g.SlopI18n.on(paint);
    paint();
  }
  function item(p, n, out) {
    const li = document.createElement('li');
    li.className = 'cl-tray-item' + (out ? ' is-out' : '');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'cl-thumb'; b.dataset.id = p.id;   // touch-action: pan-x (css/collage.css): a finger still scrolls the strip
    b.setAttribute('aria-label', out ? t('collage.tray.out', { name: p.name }) : t('collage.tray.in', { name: p.name, n }));
    b.title = p.name;
    const img = new Image();
    img.src = p.thumb; img.alt = ''; img.draggable = false;
    b.append(img);
    if (!out) { const s = document.createElement('span'); s.className = 'cl-badge'; s.textContent = String(n); s.setAttribute('aria-hidden', 'true'); b.append(s); }
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'cl-thumb-x'; x.dataset.id = p.id; x.textContent = '×';
    x.setAttribute('aria-label', t('collage.tray.forget', { name: p.name }));
    x.title = t('collage.tray.forget', { name: p.name });
    li.append(b, x);
    return li;
  }
  function paint() {
    if (!strip) return;
    const d = S().get(), used = d.cells.map((c, i) => [c.photo, i]).filter(([id]) => id && P().get(id));
    const out = d.extra.filter((id) => P().get(id)), total = used.length + out.length;
    box.hidden = total === 0;
    $('cl-tray-count').textContent = total ? t('collage.tray.count', { n: total }) : '';
    $('cl-tray-note').textContent = out.length ? t('collage.tray.extra', { n: out.length }) : t('collage.tray.hint');
    // drawn again only when the photos, their cells or the language changed (not on every zoom or slider step)
    const sig = JSON.stringify([used, out, g.SlopI18n ? g.SlopI18n.get() : '']);
    if (sig === drawn) return;
    drawn = sig;
    strip.replaceChildren(...used.map(([id, i]) => item(P().get(id), i + 1, false)), ...out.map((id) => item(P().get(id), 0, true)));
  }
  /* a drag from the strip onto a cell: it starts when the pointer leaves the strip's row (a sideways move scrolls it) */
  function down(e) {
    const b = e.target.closest('.cl-thumb');
    if (!b || e.button > 0) return;
    drag = { b, id: b.dataset.id, x: e.clientX, y: e.clientY, pid: e.pointerId, ghost: null };
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.ghost) {
      if (Math.abs(e.clientY - drag.y) < 10 || Math.abs(e.clientY - drag.y) < Math.abs(e.clientX - drag.x)) return;
      try { drag.b.setPointerCapture(e.pointerId); } catch (x) { /* the moves still come while over the strip */ }
      const gh = drag.b.querySelector('img').cloneNode();
      gh.className = 'cl-ghost'; gh.setAttribute('aria-hidden', 'true');
      document.body.append(gh);
      drag.ghost = gh;
    }
    e.preventDefault();
    drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px';
    V().target(V().hitAt(e));
  }
  function up(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    stop(drag.ghost ? V().hitAt(e) : -1);
  }
  function stop(at) {
    const d = drag;
    drag = null;
    if (!d) return;
    V().target(-1);
    if (d.ghost) { d.ghost.remove(); d.b.dataset.dragged = '1'; }
    if (at != null && at >= 0) A().place(at, d.id);
  }
  CL.tray = { mount, paint };
})(window);
