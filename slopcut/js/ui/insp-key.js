/* SlopCut: Inspector ▸ Green screen (video and picture clips): the colour key of core/chroma.js, drawn by render/grade.js
   in the preview and the export alike. Off, Green, Blue, or a colour picked from the monitor (Pick: the next press on the
   monitor reads the clip's colour there, shown unkeyed meanwhile; Escape stops), then Threshold, Softness and Spill.
   Every change goes to the selected clips of its sort (I.clipSet) as one undo step; slider drags coalesce. */
(function () {
  'use strict';
  const SE = window.SE, U = SE.util, M = SE.model, F = SE.fields, I = SE.inspector, CH = SE.chroma;
  const h = U.h;
  const body = () => document.querySelector('#insp .insp-body');
  const PRESETS = ['#00ff00', '#0000ff'];

  I.keySection = function (c) {
    const id = c.id, t = I.track;
    const key = () => { const x = M.clip(SE.doc, id); return x ? x.key : null; };
    const val = (k) => () => (key() || CH.DEFAULT)[k];
    const put = (k, label) => I.clipSet(id, 'key.' + k, label, (cc, v) => { cc.key = CH.clean(Object.assign(cc.key || CH.make(), { [k]: v })); });
    const turn = (color) => { SE.change(U.t('slopedit.key.title'), (p) => { for (const cid of I.peers(id)) { const cc = M.clip(p, cid); if (cc) cc.key = color ? CH.clean(Object.assign(cc.key || CH.make(), { color })) : null; } }); };
    const mode = () => { const k = key(); return !k ? '' : PRESETS.includes(k.color) ? k.color : 'pick'; };
    const rows = [t(F.chips(U.t('slopedit.key.key'), [['', U.t('slopedit.key.off')], ['#00ff00', U.t('slopedit.key.green')], ['#0000ff', U.t('slopedit.key.blue')]], mode,
      (v) => { turn(v); SE.history.breakCoalescing(); }))];
    if (c.key) rows.push(
      t(F.color(U.t('slopedit.key.colour'), val('color'), put('color', U.t('slopedit.key.colour')))),
      h('div', { class: 'ins-actions' }, h('button', { type: 'button', class: 'btn sm', title: U.t('slopedit.key.pick_tip'), onclick: () => pick(id) }, U.t('slopedit.key.pick'))), // i18n-ignore: class names
      t(F.slider(U.t('slopedit.key.threshold'), val('threshold'), put('threshold', U.t('slopedit.key.threshold')), { min: 0, max: 100, unit: '%', reset: CH.DEFAULT.threshold })),
      t(F.slider(U.t('slopedit.key.softness'), val('softness'), put('softness', U.t('slopedit.key.softness')), { min: 0, max: 100, unit: '%', reset: CH.DEFAULT.softness })),
      t(F.slider(U.t('slopedit.key.spill'), val('spill'), put('spill', U.t('slopedit.key.spill')), { min: 0, max: 100, unit: '%', reset: CH.DEFAULT.spill })));
    else rows.push(h('p', { class: 'ins-note' }, U.t('slopedit.key.note')));
    body().append(F.section(U.t('slopedit.key.title'), 'color', ...rows));
  };

  /** The eyedropper: the next press on the monitor takes the colour under it as the key of the clip with this id. */
  function pick(id) {
    const A = SE.app, stage = A.els.monStage, cv = A.els.preview;
    const end = () => { CH.bypass = false; stage.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', esc, true); stage.classList.remove('key-picking'); SE.preview.request(); };
    function down(e) {
      e.preventDefault(); e.stopPropagation();
      const r = cv.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * cv.width), y = Math.floor(((e.clientY - r.top) / r.height) * cv.height);
      const d = cv.getContext('2d').getImageData(U.clamp(x, 0, cv.width - 1), U.clamp(y, 0, cv.height - 1), 1, 1).data;
      const hex = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
      end();
      SE.change(U.t('slopedit.key.colour'), (p) => { for (const cid of I.peers(id)) { const cc = M.clip(p, cid); if (cc) cc.key = CH.clean(Object.assign(cc.key || CH.make(), { color: hex })); } });
      A.status(U.t('slopedit.key.picked', { color: hex }));
    }
    function esc(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); A.status(''); } }
    CH.bypass = true; SE.preview.request();
    stage.classList.add('key-picking');
    stage.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', esc, true);
    A.status(U.t('slopedit.key.pick_hint'));
  }
  SE.keyPick = pick;
})();
