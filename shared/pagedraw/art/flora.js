// Flower heads, drawn from shapes.js: each is f(page, x, y, radius, rnd, colours), colours from the lightest to the
// darkest. Pure; also module.exports. window.SlopFlora:
//   carnation violet daffodil daisy lily rose sunflower poppy aster marigold chrysanthemum holly blossom bud tulip
//   tiny(page, x, y, r, rnd, colour, eye)     a five-petal filler flower
(function (root, factory) {
  const api = factory(root.SlopArtShapes || (typeof require === 'function' ? require('./shapes.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopFlora = api;
})(typeof window !== 'undefined' ? window : globalThis, function (S) {
  'use strict';
  const { petal, polar, leaf } = S;

  /** A ring of petals. */
  function ring(page, x, y, count, len, width, style, tip, turn = 0, jitter = 0, rnd = Math.random) {
    for (let i = 0; i < count; i++) petal(page, x, y, turn + (i * 360) / count + (rnd() - 0.5) * jitter, len * (1 - rnd() * jitter * 0.006), width, style, tip);
  }
  const dots = (page, x, y, spread, count, r, fill, rnd) => {
    for (let i = 0; i < count; i++) { const [px, py] = polar(x, y, rnd() * 360, Math.sqrt(rnd()) * spread); page.circle(px, py, r * (0.6 + rnd() * 0.6), { fill }); }
  };

  function tiny(page, x, y, r, rnd, colour, eye) {
    ring(page, x, y, 5, r, r * 0.95, { fill: colour }, 'round', rnd() * 72, 8, rnd);
    page.circle(x, y, r * 0.24, { fill: eye || '#f6c544' });
  }
  function daisy(page, x, y, r, rnd, c) {
    const turn = rnd() * 30;
    ring(page, x, y, 14, r, r * 0.3, { fill: c[1] || '#f1ece4' }, 'round', turn + 12, 6, rnd);
    ring(page, x, y, 14, r * 0.94, r * 0.3, { fill: c[0] }, 'round', turn, 6, rnd);
    page.circle(x, y, r * 0.3, { fill: c[2] || '#f4b728' });
    dots(page, x, y, r * 0.25, 14, r * 0.035, '#b97d0d', rnd);
  }
  function blossom(page, x, y, r, rnd, c) {
    const turn = rnd() * 72;
    ring(page, x, y, 5, r, r * 0.86, { fill: c[0] }, 'notch', turn, 5, rnd);
    ring(page, x, y, 5, r * 0.55, r * 0.4, { fill: c[1], alpha: 0.55 }, 'round', turn, 4, rnd);
    for (let i = 0; i < 9; i++) {
      const a = turn + i * 40 + rnd() * 12, [px, py] = polar(x, y, a, r * (0.3 + rnd() * 0.18));
      page.line(x, y, px, py, { stroke: c[2], sw: r * 0.025 });
      page.circle(px, py, r * 0.045, { fill: '#f2b134' });
    }
    page.circle(x, y, r * 0.12, { fill: c[2] });
  }
  function bud(page, x, y, angle, r, c, green) {
    petal(page, x, y, angle - 16, r, r * 0.6, { fill: c[1] }, 'round');
    petal(page, x, y, angle + 16, r, r * 0.6, { fill: c[0] }, 'round');
    leaf(page, x, y, angle - 34, r * 0.7, r * 0.3, { fill: green });
    leaf(page, x, y, angle + 34, r * 0.7, r * 0.3, { fill: green });
  }
  function rose(page, x, y, r, rnd, c) {
    const turn = rnd() * 60;
    ring(page, x, y, 6, r, r * 1.05, { fill: c[3] || c[1] }, 'round', turn, 6, rnd);
    ring(page, x, y, 5, r * 0.78, r * 0.86, { fill: c[1] }, 'round', turn + 34, 6, rnd);
    ring(page, x, y, 5, r * 0.56, r * 0.62, { fill: c[0] }, 'round', turn + 8, 8, rnd);
    ring(page, x, y, 3, r * 0.36, r * 0.42, { fill: c[2] }, 'round', turn + 50, 10, rnd);
    for (let i = 0; i < 3; i++) {   // the curled heart
      const a = turn + i * 120, [ax, ay] = polar(x, y, a, r * 0.17), [bx, by] = polar(x, y, a + 130, r * 0.17), [qx, qy] = polar(x, y, a + 65, r * 0.3);
      page.path(`M ${ax} ${ay} Q ${qx} ${qy} ${bx} ${by}`, { stroke: c[3] || c[1], sw: r * 0.05 });
    }
  }
  function carnation(page, x, y, r, rnd, c) {
    [[1, c[1], 16], [0.76, c[0], 13], [0.52, c[2], 10], [0.3, c[0], 7]].forEach(([k, fill, count], i) => ring(page, x, y, count, r * k, r * k * 0.52, { fill }, 'notch', rnd() * 40 + i * 13, 14, rnd));
  }
  function violet(page, x, y, r, rnd, c) {
    const turn = -90 + (rnd() - 0.5) * 30;
    for (const a of [-42, 42]) petal(page, x, y, turn + a, r, r * 0.86, { fill: c[0] }, 'round');
    for (const a of [-118, 118]) petal(page, x, y, turn + a, r * 0.92, r * 0.78, { fill: c[1] }, 'round');
    petal(page, x, y, turn + 180, r * 1.02, r * 0.98, { fill: c[2] }, 'round');
    for (const a of [160, 180, 200]) { const [px, py] = polar(x, y, turn + a, r * 0.55); page.line(x, y, px, py, { stroke: '#2f2463', sw: r * 0.03 }); }
    page.circle(x, y, r * 0.15, { fill: '#f6c544' });
  }
  function daffodil(page, x, y, r, rnd, c) {
    const turn = rnd() * 60;
    ring(page, x, y, 3, r, r * 0.72, { fill: c[1] }, 'point', turn + 60, 4, rnd);
    ring(page, x, y, 3, r * 0.98, r * 0.72, { fill: c[0] }, 'point', turn, 4, rnd);
    page.circle(x, y, r * 0.38, { fill: c[2] });
    ring(page, x, y, 12, r * 0.4, r * 0.17, { fill: c[2] }, 'round', turn, 8, rnd);
    page.circle(x, y, r * 0.22, { fill: '#d97706' });
  }
  /** Lily of the valley: an arching stalk hung with bells, `r` the length of a bell times three. */
  function lily(page, x, y, r, rnd, c) {
    const lean = rnd() > 0.5 ? 1 : -1;
    const walk = S.stem(page, [x, y + r], [x + lean * r * 1.5, y - r * 0.5], -0.35 * lean, { stroke: c[2], sw: r * 0.06 });
    for (let i = 1; i <= 5; i++) {
      const [px, py] = walk(0.22 + i * 0.15), s = r * (0.34 - i * 0.022), bx = px + lean * r * 0.08, by = py + r * 0.22;
      page.path(`M ${px} ${py} Q ${bx} ${py} ${bx} ${by - s * 0.5}`, { stroke: c[2], sw: r * 0.03 });
      page.path(`M ${bx - s * 0.62} ${by + s * 0.45} C ${bx - s * 0.6} ${by - s * 0.75} ${bx + s * 0.6} ${by - s * 0.75} ${bx + s * 0.62} ${by + s * 0.45} Q ${bx + s * 0.31} ${by + s * 0.2} ${bx} ${by + s * 0.5} Q ${bx - s * 0.31} ${by + s * 0.2} ${bx - s * 0.62} ${by + s * 0.45} Z`, { fill: c[0], stroke: c[1], sw: r * 0.018 });
    }
  }
  function sunflower(page, x, y, r, rnd, c) {
    const turn = rnd() * 20;
    ring(page, x, y, 18, r, r * 0.3, { fill: c[1] }, 'point', turn + 10, 7, rnd);
    ring(page, x, y, 18, r * 0.88, r * 0.3, { fill: c[0] }, 'point', turn, 7, rnd);
    page.circle(x, y, r * 0.46, { fill: c[2] });
    page.circle(x, y, r * 0.34, { fill: c[3] || '#4a2a0f' });
    for (let i = 1; i < 60; i++) { const [px, py] = polar(x, y, i * 137.5, r * 0.055 * Math.sqrt(i)); page.circle(px, py, r * 0.022, { fill: i > 34 ? '#c9872b' : '#8a5a1e' }); }
  }
  function poppy(page, x, y, r, rnd, c) {
    const turn = rnd() * 90;
    ring(page, x, y, 3, r, r * 1.45, { fill: c[2] }, 'round', turn + 60, 8, rnd);
    ring(page, x, y, 3, r * 0.94, r * 1.35, { fill: c[0], alpha: 0.95 }, 'round', turn, 8, rnd);
    ring(page, x, y, 3, r * 0.6, r * 0.9, { fill: c[1], alpha: 0.6 }, 'round', turn + 20, 10, rnd);
    for (let i = 0; i < 16; i++) { const [px, py] = polar(x, y, i * 22.5 + rnd() * 9, r * (0.3 + rnd() * 0.08)); page.line(x, y, px, py, { stroke: '#2b2320', sw: r * 0.022 }); page.circle(px, py, r * 0.035, { fill: '#2b2320' }); }
    page.circle(x, y, r * 0.17, { fill: '#2b2320' });
    page.circle(x, y, r * 0.07, { fill: '#8aa35a' });
  }
  function aster(page, x, y, r, rnd, c) {
    const turn = rnd() * 20;
    ring(page, x, y, 22, r, r * 0.15, { fill: c[2] }, 'round', turn + 8, 9, rnd);
    ring(page, x, y, 20, r * 0.82, r * 0.15, { fill: c[0] }, 'round', turn, 9, rnd);
    ring(page, x, y, 12, r * 0.5, r * 0.13, { fill: c[1] }, 'round', turn + 15, 12, rnd);
    page.circle(x, y, r * 0.2, { fill: '#f2b134' });
    dots(page, x, y, r * 0.16, 10, r * 0.03, '#a86c05', rnd);
  }
  function marigold(page, x, y, r, rnd, c) {
    [[1, c[2], 13], [0.82, c[0], 12], [0.62, c[1], 11], [0.44, c[0], 9], [0.26, c[1], 7]].forEach(([k, fill, count], i) => ring(page, x, y, count, r * k, r * k * 0.66, { fill }, 'round', rnd() * 40 + i * 17, 12, rnd));
    page.circle(x, y, r * 0.08, { fill: c[2] });
  }
  function chrysanthemum(page, x, y, r, rnd, c) {
    [[1, c[2], 24], [0.8, c[0], 20], [0.6, c[1], 16], [0.42, c[3] || c[1], 12], [0.24, c[0], 8]].forEach(([k, fill, count], i) => ring(page, x, y, count, r * k, r * k * 0.2, { fill }, 'round', rnd() * 30 + i * 9, 10, rnd));
  }
  function holly(page, x, y, r, rnd, c) {
    const turn = rnd() * 360;
    for (let i = 0; i < 3; i++) {
      const a = turn + i * 120 + rnd() * 20, len = r * 1.5;
      const at = (u, v) => { const [px, py] = polar(x, y, a, u), [qx, qy] = polar(px, py, a + 90, v); return `${qx} ${qy}`; };
      let d = `M ${at(0, 0)}`;
      for (const s of [1, -1]) {
        const us = s === 1 ? [0.25, 0.5, 0.75, 1] : [0.75, 0.5, 0.25, 0];
        let last = s === 1 ? 0 : 1;
        for (const u of us) { d += ` Q ${at(len * (u + last) / 2, s * r * 0.12)} ${at(len * u, u === 0 || u === 1 ? 0 : s * r * 0.42 * Math.sin(Math.PI * u))}`; last = u; }
      }
      page.path(d + ' Z', { fill: c[i % 2] });
      page.line(x, y, ...polar(x, y, a, len * 0.82), { stroke: '#8fb59c', sw: r * 0.035 });
    }
    for (const [dx, dy] of [[0, -0.2], [-0.22, 0.14], [0.2, 0.16]]) { page.circle(x + dx * r, y + dy * r, r * 0.22, { fill: c[2] }); page.circle(x + dx * r - r * 0.06, y + dy * r - r * 0.06, r * 0.055, { fill: '#ffd9dc' }); }
  }
  function tulip(page, x, y, r, rnd, c) {
    const a = -90 + (rnd() - 0.5) * 24;
    petal(page, x, y + r * 0.6, a - 22, r * 1.45, r * 0.8, { fill: c[1] }, 'point');
    petal(page, x, y + r * 0.6, a + 22, r * 1.45, r * 0.8, { fill: c[2] || c[1] }, 'point');
    petal(page, x, y + r * 0.6, a, r * 1.5, r * 0.95, { fill: c[0] }, 'round');
  }

  return { tiny, daisy, blossom, bud, rose, carnation, violet, daffodil, lily, sunflower, poppy, aster, marigold, chrysanthemum, holly, tulip };
});
