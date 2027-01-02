// Pictures that are not flowers: layered mountains, the sea, Bauhaus shapes and a night sky, each in the colours of its
// month. Pure; also module.exports. window.SlopScenery:  mountains|sea|bauhaus|night(page, box, { month, rnd, place })
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopArtShapes', './shapes.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopScenery = api;
})(typeof window !== 'undefined' ? window : globalThis, function (S) {
  'use strict';
  // per month: sky top, sky low, sun, then ridges from far to near
  const LAND = [
    ['#b9cbe0', '#e8eef6', '#fff6d8', '#a7bcd4', '#7f9ab9', '#5a789a', '#3b587a'], ['#c2c4e2', '#f0e8f2', '#ffe8cf', '#aaa9cf', '#8684b4', '#635f95', '#454272'],
    ['#bfe0e6', '#f3f7e8', '#ffe8a3', '#a9c9bf', '#7fab9b', '#5a8b78', '#3d6b59'], ['#c9e6f2', '#fdf0ec', '#ffd9a0', '#c3d7b2', '#9cbd8b', '#739c66', '#4f7b47'],
    ['#bfe3f5', '#f2f8ea', '#ffe18a', '#b3d4ae', '#86b886', '#5c9a64', '#3b7747'], ['#a9dcf2', '#fdf6dc', '#ffd35c', '#a7d0c4', '#6fb0a0', '#468c7c', '#2c675c'],
    ['#9fd3f0', '#fff0c8', '#ffc53d', '#e3cf8e', '#c6ac5f', '#9c8a43', '#6f652f'], ['#f7cfa6', '#fdeccc', '#ff9f4a', '#dfa97a', '#c07f57', '#95583f', '#65392e'],
    ['#c8d9ea', '#fbe9d2', '#ffbf69', '#cdb48a', '#ae8f62', '#866a45', '#5e482f'], ['#f2c9a0', '#fbe7cd', '#ff8c42', '#d59a6a', '#b5683f', '#8a4429', '#5c2b1c'],
    ['#c4c8d4', '#eee6e2', '#f6d7b0', '#a9a7b4', '#858294', '#605e72', '#413f52'], ['#2e3f66', '#8793b8', '#fdf3d0', '#7482a8', '#56648a', '#3b476a', '#232d4a'],
  ];

  function mix(a, b, t) {
    const v = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
    return '#' + [0, 1, 2].map((i) => Math.round(v(a, i) * (1 - t) + v(b, i) * t).toString(16).padStart(2, '0')).join('');
  }
  /** One colour fading into another in solid bands. Each reaches a little under the next, so that no paper shows between
   * them; see-through ones would be painted twice there and leave stripes. */
  function sky(page, box, top, low) {
    const bands = 32, deep = box.h * 0.66;
    page.rect(box.x, box.y, box.w, box.h, { fill: low });
    for (let i = 0; i < bands; i++) page.rect(box.x, box.y + (deep * i) / bands, box.w, deep / bands + 0.2, { fill: mix(top, low, (i + 0.5) / bands) });
  }
  function pine(page, x, y, h, fill) {
    page.rect(x - h * 0.03, y - h * 0.16, h * 0.06, h * 0.18, { fill });
    for (let i = 0; i < 4; i++) {
      const w = h * (0.3 - i * 0.05), base = y - h * (0.12 + i * 0.19);
      S.shape(page, [[x - w, base], [x, base - h * 0.34], [x + w, base]], { fill });
    }
  }
  function mountains(page, box, o) {
    const rnd = o.rnd, [top, low, sun, ...ridges] = LAND[o.month - 1], side = Math.min(box.w, box.h);
    sky(page, box, top, low);
    const sx = box.x + box.w * (0.18 + ((o.month * 7) % 11) * 0.06), sy = box.y + box.h * 0.27;
    page.circle(sx, sy, side * 0.17, { fill: sun, alpha: 0.3 });
    page.circle(sx, sy, side * 0.11, { fill: sun });
    const winter = o.month === 12 || o.month <= 2;
    ridges.forEach((fill, i) => {
      const base = box.y + box.h * (0.5 + i * 0.13), points = [[box.x - 2, box.y + box.h + 2], [box.x - 2, base]];
      const peaks = 3 + (i % 2) + Math.floor(box.w / box.h), tips = [];
      for (let k = 0; k < peaks; k++) {
        const x = box.x + ((k + 0.25 + rnd() * 0.5) * box.w) / peaks, rise = box.h * (0.24 - i * 0.04) * (0.5 + rnd() * 0.8);
        points.push([x, base - rise], [x + box.w / peaks / 2, base + box.h * 0.02 * rnd()]);
        tips.push([x, base - rise]);
      }
      points.push([box.x + box.w + 2, base], [box.x + box.w + 2, box.y + box.h + 2]);
      if (i < 2) S.shape(page, points, { fill }); else S.smooth(page, points, { fill });
      if (i < 2 && (winter || i === 0)) for (const [x, y] of tips) { const d = box.h * 0.045; S.shape(page, [[x - d * 1.25, y + d], [x, y], [x + d * 1.25, y + d], [x + d * 0.4, y + d * 0.72], [x, y + d * 1.1], [x - d * 0.5, y + d * 0.7]], { fill: '#ffffff', alpha: 0.9 }); }
    });
    const forest = Math.round(14 * (box.w / box.h));
    for (let i = 0; i < forest; i++) pine(page, box.x + rnd() * box.w, box.y + box.h * (0.93 + rnd() * 0.09), side * (0.07 + rnd() * 0.1), ridges[3]);
    if (winter) for (let i = 0; i < 70; i++) page.circle(box.x + rnd() * box.w, box.y + rnd() * box.h, side * (0.003 + rnd() * 0.004), { fill: '#ffffff', alpha: 0.85 });
    else for (let i = 0; i < 3; i++) gull(page, box.x + box.w * (0.45 + rnd() * 0.3), box.y + box.h * (0.12 + rnd() * 0.18), side * 0.028, ridges[2]);
  }
  function gull(page, x, y, r, stroke) {
    page.path(`M ${x - r} ${y} Q ${x - r * 0.5} ${y - r * 0.65} ${x} ${y} Q ${x + r * 0.5} ${y - r * 0.65} ${x + r} ${y}`, { stroke, sw: r * 0.14 });
  }

  const SEA = [['#d7e3ef', '#8fb0cc', '#2f5d80'], ['#e6e0ee', '#9aa6cc', '#3d4f86'], ['#e3f0f0', '#8fc3c6', '#1f6f7c'], ['#eaf4f2', '#85cdc8', '#147a80'],
    ['#eef7f3', '#7ed0c0', '#0f7f7a'], ['#fdf3da', '#6fcbd2', '#0b6f9c'], ['#fff0cf', '#55c3d8', '#0a5f9e'], ['#ffe4c2', '#4fb3c9', '#125a8c'],
    ['#f8ead8', '#74b4bd', '#22627c'], ['#f6dcc2', '#8aa5ab', '#2e5566'], ['#e6e2e0', '#93a7b2', '#3a5366'], ['#dbe4ee', '#7e9bbb', '#24476b']];
  function sea(page, box, o) {
    const rnd = o.rnd, [air, near, deep] = SEA[o.month - 1], side = Math.min(box.w, box.h);
    const horizon = box.y + box.h * 0.46;
    sky(page, box, mix(air, near, 0.35), air);
    const sx = box.x + box.w * (0.3 + ((o.month * 5) % 9) * 0.05);
    page.circle(sx, horizon - side * 0.06, side * 0.16, { fill: '#ffd58a' });
    page.rect(box.x, horizon, box.w, box.y + box.h - horizon, { fill: mix(near, air, 0.25) });
    for (let i = 0; i < 6; i++) page.rect(sx - side * (0.14 - i * 0.017), horizon + side * (0.015 + i * 0.026), side * (0.28 - i * 0.034), side * 0.009, { fill: '#ffe4ae', r: side * 0.004 });
    const rows = 6;
    for (let r = 0; r < rows; r++) {
      const top = horizon + (box.y + box.h - horizon) * (0.14 + (r * 0.86) / rows), wave = side * (0.05 + r * 0.02), amp = side * (0.012 + r * 0.004);
      const shift = rnd() * wave;
      let d = `M ${box.x - wave * 2} ${box.y + box.h + 2} L ${box.x - wave * 2} ${top}`;
      for (let x = box.x - wave * 2 - shift; x < box.x + box.w + wave; x += wave) d += ` Q ${x + wave / 2} ${top - amp * 2} ${x + wave} ${top}`;
      page.path(d + ` L ${box.x + box.w + wave * 2} ${box.y + box.h + 2} Z`, { fill: mix(near, deep, r / (rows - 1)) });
    }
    const bx = box.x + box.w * (0.62 + rnd() * 0.22), by = horizon + side * 0.035, s = side * 0.11;
    S.shape(page, [[bx - s * 0.6, by], [bx + s * 0.6, by], [bx + s * 0.38, by + s * 0.24], [bx - s * 0.4, by + s * 0.24]], { fill: deep });
    S.shape(page, [[bx - s * 0.04, by - s * 0.04], [bx - s * 0.04, by - s * 0.95], [bx + s * 0.45, by - s * 0.04]], { fill: '#ffffff' });
    S.shape(page, [[bx - s * 0.1, by - s * 0.04], [bx - s * 0.1, by - s * 0.72], [bx - s * 0.42, by - s * 0.04]], { fill: '#f4a259' });
    for (let i = 0; i < 4; i++) gull(page, box.x + rnd() * box.w, box.y + box.h * (0.08 + rnd() * 0.22), side * (0.02 + rnd() * 0.015), deep);
  }

  const BAUHAUS = [['#e63946', '#1d3557', '#f1c453', '#a8dadc'], ['#ff6b6b', '#4a4e9d', '#ffd166', '#f4f1de'], ['#2a9d8f', '#264653', '#e9c46a', '#e76f51']];
  function bauhaus(page, box, o) {
    const rnd = o.rnd, colors = BAUHAUS[o.month % 3];
    const cell = Math.min(box.w, box.h) / (box.w > box.h * 1.6 || box.h > box.w * 1.6 ? 2 : 3);
    const cols = Math.ceil(box.w / cell), rows = Math.ceil(box.h / cell), w = box.w / cols, h = box.h / rows;
    page.rect(box.x, box.y, box.w, box.h, { fill: '#f6f1e4' });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = box.x + c * w, y = box.y + r * h, a = colors[Math.floor(rnd() * 4)];
      let b = colors[Math.floor(rnd() * 4)];
      if (b === a) b = colors[(colors.indexOf(a) + 1) % 4];
      const kind = Math.floor(rnd() * 7), turn = Math.floor(rnd() * 4);
      if (kind !== 6) page.rect(x, y, w, h, { fill: a });
      const corner = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      const [p, q, s] = [corner[turn], corner[(turn + 1) % 4], corner[(turn + 3) % 4]];
      if (kind === 0) page.circle(x + w / 2, y + h / 2, Math.min(w, h) * 0.34, { fill: b });
      else if (kind === 1) S.shape(page, [p, q, s], { fill: b });
      else if (kind === 2) page.path(`M ${p[0]} ${p[1]} L ${q[0]} ${q[1]} C ${q[0] + (s[0] - p[0]) * 0.552} ${q[1] + (s[1] - p[1]) * 0.552} ${s[0] + (q[0] - p[0]) * 0.552} ${s[1] + (q[1] - p[1]) * 0.552} ${s[0]} ${s[1]} Z`, { fill: b });
      else if (kind === 3) { page.circle(x + w / 2, y + h / 2, Math.min(w, h) * 0.38, { fill: b }); page.circle(x + w / 2, y + h / 2, Math.min(w, h) * 0.17, { fill: a }); }
      else if (kind === 4) for (let i = 0; i < 3; i++) page.rect(x, y + h * (0.14 + i * 0.3), w, h * 0.13, { fill: b });
      else if (kind === 5) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) page.circle(x + (w * (i + 0.5)) / 4, y + (h * (j + 0.5)) / 4, Math.min(w, h) * 0.045, { fill: b });
    }
  }

  function star(page, x, y, r, fill) {
    const k = r * 0.18;
    page.path(`M ${x} ${y - r} Q ${x + k} ${y - k} ${x + r} ${y} Q ${x + k} ${y + k} ${x} ${y + r} Q ${x - k} ${y + k} ${x - r} ${y} Q ${x - k} ${y - k} ${x} ${y - r} Z`, { fill });
  }
  function night(page, box, o) {
    const rnd = o.rnd, side = Math.min(box.w, box.h);
    const corners = o.place === 'corners';
    if (!corners) {
      sky(page, box, '#0f1838', '#33407a');
      for (let i = 0; i < 3; i++) {   // faint clouds of the Milky Way, each in three soft rings
        const x = box.x + rnd() * box.w, y = box.y + rnd() * box.h * 0.6, r = side * (0.25 + rnd() * 0.22), fill = ['#5b4b9a', '#2c6e8f', '#8a4b80'][i];
        for (const [k, alpha] of [[1.25, 0.05], [0.95, 0.06], [0.62, 0.07]]) S.blob(page, x, y, r * k, { fill, alpha }, rnd);
      }
      for (let i = 0; i < 160; i++) page.circle(box.x + rnd() * box.w, box.y + rnd() * box.h * 0.85, side * (0.0016 + rnd() * rnd() * 0.005), { fill: '#ffffff', alpha: 0.45 + rnd() * 0.55 });
      for (let i = 0; i < 12; i++) star(page, box.x + rnd() * box.w, box.y + rnd() * box.h * 0.7, side * (0.012 + rnd() * 0.02), '#ffe9a8');
      const points = [];
      let x = box.x + box.w * (0.1 + rnd() * 0.3), y = box.y + box.h * (0.18 + rnd() * 0.2);
      for (let i = 0; i < 6; i++) { points.push([x, y]); x += box.w * (0.05 + rnd() * 0.07); y += box.h * (rnd() - 0.45) * 0.2; }
      points.forEach(([px, py], i) => { if (i) page.line(points[i - 1][0], points[i - 1][1], px, py, { stroke: '#c9d4ff', sw: side * 0.0025, alpha: 0.55 }); star(page, px, py, side * 0.014, '#ffffff'); });
    }
    const mx = box.x + box.w * (corners ? 0.93 : 0.8), my = box.y + (corners ? side * 0.075 : box.h * 0.24), r = side * (corners ? 0.05 : 0.12);
    page.path(`M ${mx} ${my - r} C ${mx - r * 1.35} ${my - r} ${mx - r * 1.35} ${my + r} ${mx} ${my + r} C ${mx - r * 0.62} ${my + r * 0.55} ${mx - r * 0.62} ${my - r * 0.55} ${mx} ${my - r} Z`, { fill: '#ffe9a8' });
    if (corners) { for (let i = 0; i < 9; i++) star(page, box.x + box.w * (0.7 + rnd() * 0.29), box.y + side * (0.02 + rnd() * 0.11), side * (0.006 + rnd() * 0.01), '#e8b84a'); return; }
    ['#1b2450', '#10173a'].forEach((fill, i) => {
      const base = box.y + box.h * (0.8 + i * 0.09), points = [[box.x - 2, box.y + box.h + 2], [box.x - 2, base]];
      for (let k = 1; k < 6; k++) points.push([box.x + (box.w * k) / 6, base + (rnd() - 0.55) * box.h * 0.14]);
      points.push([box.x + box.w + 2, base], [box.x + box.w + 2, box.y + box.h + 2]);
      S.smooth(page, points, { fill });
    });
  }

  return { mountains, sea, bauhaus, night };
});
