// Flower pictures for each month: 'flowers' (the month's birth flower), 'blossom' (cherry branches), 'botanical'
// (eucalyptus and olive) and 'meadow'. Each fills a rectangle, or dresses two of its corners. Pure; also module.exports.
// window.SlopGarden:  flowers|blossom|botanical|meadow(page, box { x, y, w, h }, { month, rnd, place })
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopArtShapes', './shapes.js'), need('SlopFlora', './flora.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopGarden = api;
})(typeof window !== 'undefined' ? window : globalThis, function (S, F) {
  'use strict';
  const m = (flower, colors, leaf, wash, filler) => ({ flower, colors, leaf, wash, filler });
  const MONTHS = [
    m('carnation', ['#e8899a', '#d4607a', '#b8405f'], ['#7f9f8a', '#5f7f6c'], '#fdf0f2', '#ffffff'),
    m('violet', ['#8f7ad6', '#a996e6', '#6a53b5'], ['#6f9a7a', '#4d7a5c'], '#f3f0fc', '#c9bdf0'),
    m('daffodil', ['#ffd84d', '#ffe98f', '#f59e2e'], ['#7fab62', '#588a48'], '#fbf8e4', '#ffffff'),
    m('daisy', ['#ffffff', '#eee6da', '#f4b728'], ['#79a86b', '#4f8250'], '#e3f0e7', '#f6b8c4'),
    m('lily', ['#ffffff', '#cfdccf', '#4f8a55'], ['#6fa66f', '#437a4b'], '#e7f2ec', '#8fb4ec'),
    m('rose', ['#ee7f92', '#e4576e', '#c23552', '#f6adba'], ['#6d9a6d', '#426c4a'], '#fff0f1', '#ffffff'),
    m('sunflower', ['#f7b500', '#ffd147', '#6b3f17', '#4a2a0f'], ['#6c9a4c', '#46722f'], '#fff5da', '#ffffff'),
    m('poppy', ['#e4442f', '#f0664a', '#c22f22'], ['#8aa862', '#5f8040'], '#fdf0e6', '#8fa8d8'),
    m('aster', ['#9a7ede', '#bda4f0', '#7357bd'], ['#709c6c', '#4a764c'], '#f3f0fb', '#f7d35f'),
    m('marigold', ['#f8941d', '#ffb52e', '#d96c0a'], ['#8a9450', '#616c32'], '#fdf1dd', '#b4532a'),
    m('chrysanthemum', ['#d3764a', '#e89c62', '#a8452c', '#efbe58'], ['#7d8a58', '#56643c'], '#f8ede3', '#efbe58'),
    m('holly', ['#2f6b4c', '#3f8560', '#c4263a'], ['#4d7d60', '#2f5d45'], '#eef3ee', '#ffffff'),
  ];

  /** Leaves fanned around a point, under the flower that goes there. */
  function foliage(page, x, y, r, rnd, greens, count = 5) {
    const turn = rnd() * 360;
    for (let i = 0; i < count; i++) {
      const a = turn + (i * 360) / count + (rnd() - 0.5) * 30, len = r * (1.55 + rnd() * 0.75);
      S.leaf(page, x, y, a, len, len * (0.34 + rnd() * 0.12), { fill: greens[i % 2] }, '#d7e6d2');
    }
  }
  /** A thin curling sprig with small leaves. */
  function sprig(page, x, y, angle, len, rnd, green) {
    const walk = S.stem(page, [x, y], S.polar(x, y, angle, len), (rnd() - 0.5) * 0.5, { stroke: green, sw: Math.max(0.15, len * 0.012) });
    for (let i = 1; i <= 6; i++) {
      const [px, py, a] = walk(i / 7);
      S.leaf(page, px, py, a + (i % 2 ? 46 : -46), len * 0.17 * (1 - i * 0.07), len * 0.07, { fill: green });
    }
    const [ex, ey, ea] = walk(1);
    S.leaf(page, ex, ey, ea, len * 0.12, len * 0.055, { fill: green });
  }
  function bloom(page, month, x, y, r, rnd) {
    const info = MONTHS[month - 1];
    F[info.flower](page, x, y, info.flower === 'lily' ? r * 1.05 : r, rnd, info.colors);
  }
  function washes(page, box, rnd, colors, count) {
    for (let i = 0; i < count; i++) {   // two rings, the inner a little stronger: a wash with a soft edge
      const x = box.x + rnd() * box.w, y = box.y + rnd() * box.h, r = Math.min(box.w, box.h) * (0.14 + rnd() * 0.2), fill = colors[i % colors.length];
      S.blob(page, x, y, r * 1.18, { fill, alpha: 0.06 }, rnd);
      S.blob(page, x, y, r * 0.86, { fill, alpha: 0.08 }, rnd);
    }
  }

  /** One bouquet: its place as fractions of the box, its size as a part of the base radius. */
  function bouquet(page, month, box, spots, base, rnd) {
    const info = MONTHS[month - 1];
    const at = spots.map(([fx, fy, k]) => [box.x + box.w * fx + (rnd() - 0.5) * base * 0.35, box.y + box.h * fy + (rnd() - 0.5) * base * 0.35, base * k]);
    for (const [x, y, r] of at) sprig(page, x, y, rnd() * 360, r * (2.6 + rnd()), rnd, info.leaf[1]);
    for (const [x, y, r] of at) foliage(page, x, y, r, rnd, info.leaf, r > base * 0.7 ? 5 : 3);
    for (const [x, y, r] of at.slice().sort((a, b) => a[2] - b[2])) bloom(page, month, x, y, r, rnd);
    for (const [x, y, r] of at) {
      for (let i = 0; i < 4; i++) {
        const [px, py] = S.polar(x, y, rnd() * 360, r * (1.35 + rnd() * 0.9));
        if (i < 2) F.tiny(page, px, py, r * 0.17, rnd, info.filler);
        else page.circle(px, py, r * 0.07, { fill: info.colors[i % 2] });
      }
    }
  }
  const SPOTS_WIDE = [[0.13, 0.62, 1], [0.25, 0.83, 0.62], [0.055, 0.2, 0.6], [0.33, 0.33, 0.42], [0.86, 0.34, 0.92], [0.955, 0.74, 0.7], [0.74, 0.84, 0.54], [0.66, 0.16, 0.38], [0.49, 0.85, 0.5], [0.52, 0.36, 0.3]];
  const SPOTS_TALL = [[0.24, 0.12, 0.9], [0.72, 0.06, 0.56], [0.08, 0.34, 0.5], [0.82, 0.52, 0.62], [0.3, 0.74, 1], [0.76, 0.86, 0.72], [0.1, 0.94, 0.55], [0.6, 0.34, 0.34]];
  const CORNERS = [[[0.95, 0.04, 0.9], [0.84, 0.01, 0.5], [0.99, 0.15, 0.45]], [[0.06, 0.95, 0.8], [0.18, 0.995, 0.46], [0.01, 0.865, 0.34]]];
  const baseRadius = (box) => Math.min(Math.min(box.w, box.h) * 0.19, Math.max(box.w, box.h) * 0.075);

  function flowers(page, box, o) {
    const info = MONTHS[o.month - 1];
    if (o.place === 'corners') { const base = Math.min(box.w, box.h) * 0.055; for (const c of CORNERS) bouquet(page, o.month, box, c, base, o.rnd); return; }
    page.rect(box.x, box.y, box.w, box.h, { fill: info.wash });
    washes(page, box, o.rnd, [info.colors[0], info.leaf[0], info.filler === '#ffffff' ? info.colors[1] : info.filler], 7);
    bouquet(page, o.month, box, box.w >= box.h ? SPOTS_WIDE : SPOTS_TALL, baseRadius(box), o.rnd);
  }

  function branch(page, from, angle, len, rnd, depth) {
    const to = S.polar(from[0], from[1], angle, len);
    const walk = S.stem(page, from, to, (rnd() - 0.5) * 0.45, { stroke: depth > 1 ? '#6b4a3f' : '#86625a', sw: len * 0.016 * (depth + 0.4) });
    if (depth > 0) for (const t of [0.38, 0.68]) { const [x, y, a] = walk(t); branch(page, [x, y], a + (rnd() > 0.5 ? 1 : -1) * (28 + rnd() * 34), len * (0.42 + rnd() * 0.14), rnd, depth - 1); }
    return walk;
  }
  const SEASON_PINK = [['#fbd0da', '#f19bb0', '#c65a79'], ['#ffffff', '#f7c7d2', '#c65a79'], ['#f8b9c9', '#ec809b', '#b4466a']];
  function blossomBranch(page, from, angle, len, rnd) {
    const points = [];
    const walk = branch(page, from, angle, len, rnd, 2);
    for (let t = 0.2; t <= 1; t += 0.1) { const [x, y, a] = walk(t); points.push([x, y, a]); }
    for (const [x, y, a] of points) {
      const side = rnd() > 0.5 ? 1 : -1, [px, py] = S.polar(x, y, a + side * 90, len * 0.05 * rnd());
      S.leaf(page, x, y, a - side * 60, len * 0.07, len * 0.03, { fill: '#9dbb8c' });
      if (rnd() > 0.2) {
        F.blossom(page, px, py, len * (0.038 + rnd() * 0.036), rnd, SEASON_PINK[Math.floor(rnd() * 3)]);
        if (rnd() > 0.5) F.blossom(page, px + (rnd() - 0.5) * len * 0.11, py + (rnd() - 0.5) * len * 0.11, len * (0.024 + rnd() * 0.022), rnd, SEASON_PINK[Math.floor(rnd() * 3)]);
      }
      else F.bud(page, px, py, a + side * 70, len * 0.035, SEASON_PINK[2], '#8fae7e');
    }
    for (let i = 0; i < 10; i++) { const [x, y] = points[Math.floor(rnd() * points.length)]; F.blossom(page, x + (rnd() - 0.5) * len * 0.22, y + (rnd() - 0.5) * len * 0.22, len * (0.022 + rnd() * 0.02), rnd, SEASON_PINK[Math.floor(rnd() * 3)]); }
  }
  function blossom(page, box, o) {
    const rnd = o.rnd, side = Math.min(box.w, box.h);
    if (o.place === 'corners') {
      blossomBranch(page, [box.x + box.w + side * 0.01, box.y + side * 0.02], 162, side * 0.3, rnd);
      blossomBranch(page, [box.x - side * 0.01, box.y + box.h - side * 0.01], -22, side * 0.2, rnd);
      return;
    }
    page.rect(box.x, box.y, box.w, box.h, { fill: '#fdf1f3' });
    washes(page, box, rnd, ['#f6b8c6', '#cfe0f4', '#fbd9a8'], 8);
    const long = Math.min(Math.max(box.w, box.h) * 0.62, side * 1.5);
    if (box.w >= box.h) { blossomBranch(page, [box.x - 2, box.y + box.h * 0.18], 14, long, rnd); blossomBranch(page, [box.x + box.w + 2, box.y + box.h * 0.82], 196, long * 0.72, rnd); }
    else { blossomBranch(page, [box.x - 2, box.y + box.h * 0.04], 46, long * 0.8, rnd); blossomBranch(page, [box.x + box.w + 2, box.y + box.h * 0.6], 132, long * 0.62, rnd); }
    for (let i = 0; i < 18; i++) S.petal(page, box.x + rnd() * box.w, box.y + rnd() * box.h, rnd() * 360, side * 0.028, side * 0.022, { fill: SEASON_PINK[0][i % 2], alpha: 0.9 }, 'notch');
  }

  const LEAVES = ['#8fae98', '#6f9480', '#a9c2ab', '#7d8f62'];
  function eucalyptus(page, from, angle, len, rnd) {
    const walk = S.stem(page, from, S.polar(from[0], from[1], angle, len), (rnd() - 0.5) * 0.4, { stroke: '#7d8c70', sw: len * 0.009 });
    for (let i = 1; i <= 9; i++) {
      const [x, y, a] = walk(i / 9.6), size = len * 0.105 * (1.15 - i * 0.065);
      for (const s of [1, -1]) {
        const [cx, cy] = S.polar(x, y, a + s * 74, size * 0.95);
        S.blob(page, cx, cy, size * 0.82, { fill: LEAVES[(i + (s > 0 ? 0 : 1)) % 3], alpha: 0.93 }, () => 0.45 + rnd() * 0.12);
        page.line(x, y, cx, cy, { stroke: '#dde8da', sw: len * 0.003 });
      }
    }
  }
  function olive(page, from, angle, len, rnd) {
    const walk = S.stem(page, from, S.polar(from[0], from[1], angle, len), (rnd() - 0.5) * 0.5, { stroke: '#7a7a54', sw: len * 0.008 });
    for (let i = 1; i <= 12; i++) {
      const [x, y, a] = walk(i / 12.6);
      S.leaf(page, x, y, a + (i % 2 ? 38 : -38), len * 0.17 * (1.1 - i * 0.04), len * 0.045, { fill: i % 3 ? '#8d9a6a' : '#66764b' }, '#c9d2ae');
      if (i % 4 === 0) page.circle(...S.polar(x, y, a + 90, len * 0.04), len * 0.018, { fill: '#55603f' });
    }
  }
  function botanical(page, box, o) {
    const rnd = o.rnd, side = Math.min(box.w, box.h), long = Math.min(Math.max(box.w, box.h) * 0.42, side * 1.05);
    if (o.place === 'corners') {
      eucalyptus(page, [box.x + box.w + 1, box.y - 1], 152, side * 0.27, rnd); olive(page, [box.x + box.w + 1, box.y - 1], 122, side * 0.2, rnd);
      eucalyptus(page, [box.x - 1, box.y + box.h + 1], -34, side * 0.19, rnd);
      return;
    }
    page.rect(box.x, box.y, box.w, box.h, { fill: '#f6f3ea' });
    washes(page, box, rnd, ['#c3d3c0', '#e8d9bd', '#bcccd4'], 6);
    const wide = box.w >= box.h, left = [box.x - 2, box.y + box.h * (wide ? 0.95 : 0.3)], right = [box.x + box.w + 2, box.y + box.h * (wide ? 0.05 : 0.7)];
    olive(page, left, -52 + (o.month % 3) * 9, long * 0.95, rnd); eucalyptus(page, left, -18 - (o.month % 4) * 4, long * 1.18, rnd);
    olive(page, right, 128 + (o.month % 3) * 9, long * 0.95, rnd); eucalyptus(page, right, 162 - (o.month % 4) * 4, long * 1.18, rnd);
    olive(page, [box.x + box.w * 0.6, box.y + box.h + 2], -78, long * 0.5, rnd); olive(page, [box.x + box.w * 0.42, box.y - 2], 104, long * 0.4, rnd);
    for (let i = 0; i < 9; i++) F.tiny(page, box.x + box.w * (0.25 + rnd() * 0.5), box.y + (rnd() > 0.5 ? rnd() * 0.22 : 0.78 + rnd() * 0.2) * box.h, side * (0.012 + rnd() * 0.012), rnd, '#ffffff', '#d9b86c');
  }

  const SKIES = ['#e8eef7', '#ece9f7', '#e9f4f6', '#e6f3ee', '#eaf5e4', '#e2f1f8', '#fdf3da', '#fdeede', '#eef0f7', '#fbeede', '#f3ece6', '#e7edf4'];
  const HILLS = [['#dfe8ee', '#c6d6df'], ['#e2e2f0', '#c9c9e2'], ['#cfe3c2', '#aecd98'], ['#c4e0ba', '#9dca93'], ['#bfdca8', '#97c57f'], ['#c3dc9e', '#9cc46f'],
    ['#e6dc97', '#cfc163'], ['#e9d29a', '#d3b466'], ['#d9d59c', '#bcb56d'], ['#e8c592', '#d1a064'], ['#d9c3ae', '#bda088'], ['#e4ecf1', '#c7d8e2']];
  function hills(page, box, rnd, colors) {
    colors.forEach((fill, i) => {
      const top = box.y + box.h * (0.58 + i * 0.14), points = [[box.x - 3, box.y + box.h + 3], [box.x - 3, top]];
      for (let k = 1; k < 6; k++) points.push([box.x + (box.w * k) / 6, top + (rnd() - 0.5) * box.h * 0.16]);
      points.push([box.x + box.w + 3, top], [box.x + box.w + 3, box.y + box.h + 3]);
      S.smooth(page, points, { fill });
    });
  }
  function meadow(page, box, o) {
    const rnd = o.rnd, info = MONTHS[o.month - 1], side = Math.min(box.w, box.h), corners = o.place === 'corners';
    const strip = corners ? { x: box.x, y: box.y + box.h - side * 0.13, w: box.w, h: side * 0.13 } : box;
    if (!corners) {
      page.rect(box.x, box.y, box.w, box.h, { fill: SKIES[o.month - 1] });
      page.circle(box.x + box.w * 0.82, box.y + box.h * 0.24, side * 0.09, { fill: '#ffe39a', alpha: 0.85 });
      hills(page, box, rnd, HILLS[o.month - 1]);
    }
    const count = Math.max(8, Math.round((strip.w / side) * (corners ? 7 : 13)));
    const bottom = strip.y + strip.h + 1;
    for (let i = 0; i < count * 4; i++) {
      const x = strip.x + rnd() * strip.w, h = strip.h * (corners ? 0.25 + rnd() * 0.5 : 0.08 + rnd() * 0.2);
      S.leaf(page, x, bottom, -90 + (rnd() - 0.5) * 38, h, side * 0.012, { fill: info.leaf[i % 2] });
    }
    const r = side * (corners ? 0.022 : 0.052);
    for (let i = 0; i < count; i++) {
      const x = strip.x + ((i + 0.2 + rnd() * 0.6) * strip.w) / count, h = strip.h * (corners ? 0.45 + rnd() * 0.5 : 0.2 + rnd() * 0.32);
      const walk = S.stem(page, [x, bottom], [x + (rnd() - 0.5) * r * 3, bottom - h], (rnd() - 0.5) * 0.24, { stroke: info.leaf[1], sw: r * 0.11 });
      const [lx, ly, a] = walk(0.45);
      S.leaf(page, lx, ly, a + (rnd() > 0.5 ? 48 : -48), r * 1.3, r * 0.45, { fill: info.leaf[0] });
      const [ex, ey] = walk(1), pick = i % 4;
      if (pick === 0 || pick === 2) bloom(page, o.month === 12 || o.month === 5 ? 4 : o.month, ex, ey, r * (0.75 + rnd() * 0.45), rnd);
      else if (pick === 1) F.tiny(page, ex, ey, r * 0.55, rnd, info.filler);
      else F.daisy(page, ex, ey, r * 0.7, rnd, ['#ffffff', '#eee6da', '#f4b728']);
    }
  }

  return { flowers, blossom, botanical, meadow, MONTHS };
});
