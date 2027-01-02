/* Slop Trace: the samples, painted in the page (the same pictures every time): a colour logo (a badge with a sun over
 * two hills, a river and a ring of dots, on white) and a pen drawing scanned on cream paper (a bird on a branch, with
 * the paper's grain and a few specks of dust, for black and white and speckle removal). The drop zone's "Try it with a
 * sample", the empty page's second sample and the tests use them. Classic script; window.SlopTraceApp.sample(kind =
 * 'logo' | 'drawing') → Promise<File[]> (one PNG). */
(function (g) {
  'use strict';
  const A = (g.SlopTraceApp = g.SlopTraceApp || {});
  const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  function logo(x) {
    const W = 480;
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, W);
    x.fillStyle = '#16324f'; x.beginPath(); x.arc(240, 240, 200, 0, Math.PI * 2); x.fill();
    x.save(); x.beginPath(); x.arc(240, 240, 168, 0, Math.PI * 2); x.clip();
    x.fillStyle = '#9fd3e6'; x.fillRect(0, 0, W, W);
    x.fillStyle = '#f4a259'; x.beginPath(); x.arc(300, 200, 52, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#5b8e7d'; x.beginPath(); x.moveTo(40, 420); x.lineTo(190, 230); x.quadraticCurveTo(205, 212, 222, 232); x.lineTo(380, 420); x.closePath(); x.fill();
    x.fillStyle = '#2e5e4e'; x.beginPath(); x.moveTo(170, 420); x.lineTo(320, 268); x.quadraticCurveTo(334, 254, 348, 270); x.lineTo(470, 420); x.closePath(); x.fill();
    x.strokeStyle = '#ffffff'; x.lineWidth = 16; x.lineCap = 'round'; x.beginPath(); x.moveTo(150, 400);
    x.bezierCurveTo(220, 360, 230, 330, 300, 330); x.bezierCurveTo(340, 330, 350, 300, 400, 300); x.stroke();
    x.restore();
    x.fillStyle = '#f4a259';
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; x.beginPath(); x.arc(240 + Math.cos(a) * 184, 240 + Math.sin(a) * 184, 7, 0, Math.PI * 2); x.fill(); }
    return W;
  }
  function drawing(x) {
    const W = 640, H = 480, r = rnd(17);
    x.fillStyle = '#f3eee2'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { x.fillStyle = r() < 0.5 ? 'rgba(120,100,70,.06)' : 'rgba(255,255,255,.12)'; x.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
    x.strokeStyle = '#1c1b1a'; x.fillStyle = '#1c1b1a'; x.lineCap = 'round'; x.lineJoin = 'round';
    const stroke = (w, pts) => { x.lineWidth = w; x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 6) x.bezierCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], pts[i + 4], pts[i + 5]); x.stroke(); };
    stroke(9, [60, 380, 200, 340, 380, 360, 590, 330]);                                   // the branch
    stroke(5, [300, 352, 330, 400, 360, 420, 400, 430]);                                   // a twig
    stroke(6, [250, 330, 230, 270, 260, 210, 330, 200, 390, 190, 440, 230, 430, 280]);     // the bird's back
    stroke(6, [430, 280, 420, 320, 360, 340, 300, 338, 270, 336, 252, 332, 250, 330]);     // its breast
    stroke(6, [330, 200, 345, 170, 375, 160, 395, 175]);                                   // the head
    stroke(5, [395, 175, 410, 180, 425, 178, 440, 186]);                                   // the beak
    x.beginPath(); x.arc(372, 182, 7, 0, Math.PI * 2); x.fill();                           // the eye
    stroke(5, [300, 250, 340, 240, 380, 250, 410, 275]);                                   // the wing
    stroke(4, [250, 330, 200, 330, 170, 300, 150, 270]);                                   // the tail
    stroke(4, [252, 332, 205, 345, 175, 335, 150, 320]);
    stroke(4, [330, 345, 332, 360, 330, 372, 326, 382]); stroke(4, [360, 342, 362, 356, 360, 368, 356, 378]);   // the feet
    for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(r() * W, r() * H, 0.8 + r() * 1.6, 0, Math.PI * 2); x.fill(); }   // dust
    return [W, H];
  }
  function sample(kind = 'logo') {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    let name = 'Sample logo.png';   // i18n-ignore: the sample's file name
    if (kind === 'drawing') { c.width = 640; c.height = 480; drawing(x); name = 'Sample drawing.png'; }   // i18n-ignore: the sample's file name
    else { c.width = c.height = 480; logo(x); }
    return new Promise((res, rej) => c.toBlob((b) => (b ? res([new File([b], name, { type: 'image/png' })]) : rej(new Error('The sample could not be drawn'))), 'image/png'));
  }
  A.sample = sample;
})(window);
