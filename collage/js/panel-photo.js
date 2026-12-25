/* Slop Collage: the panel's section for the selected cell (js/panel.js puts it under Layout). With a photo: its name, its
 * zoom (a grid or a mosaic) or its size and angle (freeform), its caption, and Turn, Fit, Swap with…, Bring to front,
 * Replace… and Take out. An empty cell: Add photo… and From Slop Drive…. Nothing selected: no section. Classic script;
 * window.CL.photoPanel: build(), section(), paint(). */
(function (g) {
  'use strict';
  const CL = (g.CL = g.CL || {}), C = g.SlopCollage;
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const S = () => CL.state, A = () => CL.act, X = () => CL.parts;
  const num = (n) => (g.SlopI18n && g.SlopI18n.num ? g.SlopI18n.num(n) : String(n));
  let p = null;

  function button(id, label, run) {
    const b = X().el('button', { type: 'button', class: 'sui-btn', id }, label);
    b.addEventListener('click', () => { const i = S().sel(); if (i >= 0) run(i); });
    return b;
  }
  function build() {
    const P = X();
    p = {
      name: P.el('p', { class: 'cl-photo-name', id: 'cl-photo-name' }),
      zoom: P.range({ id: 'cl-zoom', label: t('collage.photo.zoom'), min: 100, max: 500, fmt: (v) => num(v) + ' %',
        onInput: (v) => { const i = S().sel(); if (i >= 0) A().zoom(i, v / 100); } }),
      size: P.range({ id: 'cl-fsize', label: t('collage.photo.size'), min: 8, max: 160, fmt: (v) => num(v) + ' %',
        onInput: (v) => { const i = S().sel(); if (i >= 0) A().spot(i, () => ({ s: v / 100 }), 'size:' + i); } }),
      angle: P.range({ id: 'cl-angle', label: t('collage.photo.angle'), min: -180, max: 180, fmt: (v) => num(v) + '°',
        onInput: (v) => { const i = S().sel(); if (i >= 0) A().spot(i, () => ({ rot: v }), 'turn:' + i); } }),
      caption: P.el('input', { type: 'text', id: 'cl-caption', maxlength: 140, autocomplete: 'off', placeholder: t('collage.photo.caption_hint') }),
      empty: P.el('p', { class: 'sf-note', id: 'cl-empty-note' }),
      acts: P.el('div', { class: 'cl-acts' },
        button('cl-rotate', t('collage.photo.rotate'), (i) => A().rotate(i, 1)),
        button('cl-fit', t('collage.photo.fit'), (i) => A().fit(i)),
        button('cl-swap', t('collage.photo.swap'), (i) => A().startSwap(i)),
        button('cl-front', t('collage.photo.front'), (i) => A().front(i)),
        button('cl-replace', t('collage.photo.replace'), (i) => A().add(i)),
        button('cl-remove', t('collage.photo.remove'), (i) => A().remove(i))),
      addActs: P.el('div', { class: 'cl-acts' },
        button('cl-add-here', t('collage.photo.add'), (i) => A().add(i)),
        button('cl-drive-here', t('collage.photo.drive'), (i) => A().drive(i))),
    };
    p.caption.addEventListener('input', () => { const i = S().sel(); if (i >= 0) A().caption(i, p.caption.value); });
  }
  function section() {
    if (!p) build();
    const d = S().get(), i = S().sel(), c = d.cells[i], P = X(), free = C.draw.isFree(d);
    if (!c) return null;
    const title = t('collage.photo.title', { i: i + 1 });
    if (!c.photo) return { title, key: 'photo', cls: 'cl-sec-photo', settings: [p.empty, p.addActs] };
    for (const id of ['cl-fit', 'cl-swap']) p.acts.querySelector('#' + id).hidden = free;
    p.acts.querySelector('#cl-front').hidden = !free;
    return { title, key: 'photo', cls: 'cl-sec-photo', settings: [p.name, ...(free ? [p.size.el, p.angle.el] : [p.zoom.el]),
      P.field(t('collage.photo.caption'), p.caption), p.acts] };
  }
  function paint() {
    if (!p) return;
    const d = S().get(), i = S().sel(), c = d.cells[i];
    if (!c) return;
    if (!c.photo) { p.empty.textContent = t('collage.photo.empty', { i: i + 1 }); return; }
    const ph = CL.photos.get(c.photo);
    p.name.textContent = ph ? ph.name : '';
    p.zoom.set(Math.round(c.zoom * 100));
    const s = d.spots[i];
    if (s) { p.size.set(Math.round(s.s * 100)); p.angle.set(Math.round(s.rot)); }
    if (document.activeElement !== p.caption) p.caption.value = c.caption;
  }
  CL.photoPanel = { build, section, paint };
})(window);
