// Slop Diagram's core: the document and its .json file (diagram/js/core/model.js), the boxes' geometry (geom.js), links
// that go around boxes (route.js, connect.js), the layout (layout.js), undo and redo (history.js), the words in a box
// (text.js), the SVG export with the diagram inside it (svg.js) and the PNG chunk that carries it (pngmeta.js).
// Covers: diagram/js/core/model.js, diagram/js/core/geom.js, diagram/js/core/route.js, diagram/js/core/connect.js, diagram/js/core/layout.js
// Covers: diagram/js/core/history.js, diagram/js/core/text.js, diagram/js/core/svg.js, diagram/js/core/pngmeta.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { M, G, R, C, T, L, H, V, PNG, SY, sample } from './diagram-env.mjs';

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const orthogonal = (pts) => pts.every((p, i) => !i || Math.abs(p.x - pts[i - 1].x) < 0.01 || Math.abs(p.y - pts[i - 1].y) < 0.01);

test('the .json file: written and read back the same; anything else is refused with a code the page words', () => {
  const { d } = sample();
  const back = M.parse(M.serialize(d));
  assert.deepEqual(back, d);
  assert.throws(() => M.parse('not json'), (e) => e.code === 'not_json');
  assert.throws(() => M.parse('{"hello":1}'), (e) => e.code === 'not_diagram');
  assert.throws(() => M.parse('{"format":"other","nodes":[]}'), (e) => e.code === 'not_diagram');
  assert.throws(() => M.parse('{"format":"slop-diagram","version":9,"nodes":[]}'), (e) => e.code === 'newer');
  assert.throws(() => M.normalize({ nodes: new Array(1001).fill({}) }), (e) => e.code === 'too_big');
});

test('a loose file is cleaned: shapes, colours, sizes and sides checked, repeated ids renamed, links to nowhere dropped', () => {
  const d = M.normalize({ title: '  ', nodes: [{ id: 'x', shape: 'star', w: 2, fill: '#ABC', stroke: 'red' }, { id: 'x', key: 'end', x: 'a' }, { id: 'y', h: 99999 }],
    edges: [{ from: 'x', to: 'y', line: 'wavy', head: 'up', fromSide: 'left', toSide: 'inside' }, { from: 'x', to: 'nowhere' }] });
  assert.equal(d.title, 'Untitled diagram');
  assert.deepEqual(d.nodes.map((n) => [n.id, n.key, n.shape]), [['x', 'A', 'box'], ['n1', 'B', 'box'], ['y', 'C', 'box']]);
  assert.equal(d.nodes[0].w, M.LIMITS.min); assert.equal(d.nodes[0].fill, '#aabbcc'); assert.equal(d.nodes[0].stroke, null);
  assert.equal(d.nodes[2].h, M.LIMITS.max); assert.equal(d.nodes[1].x, 0);
  assert.equal(d.edges.length, 1);
  assert.deepEqual([d.edges[0].line, d.edges[0].head, d.edges[0].fromSide, d.edges[0].toSide], ['solid', 'end', 'left', null]);
});

test('box names run A … Z, AA …; removing a box takes its links', () => {
  assert.deepEqual([0, 25, 26, 27, 701, 702].map(M.keyFor), ['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  const { d, b } = sample();
  assert.deepEqual(M.remove(d, [b.id]), { nodes: 1, edges: 2 });
  assert.equal(d.edges.length, 0);
});

test('ports sit on the outline: a diamond’s at its corners, a circle’s on the circle, a box’s spread along a side', () => {
  const dia = { x: 0, y: 0, w: 100, h: 60, shape: 'diamond' }, cir = { x: 0, y: 0, w: 80, h: 80, shape: 'circle' }, box = { x: 0, y: 0, w: 100, h: 50, shape: 'box' };
  assert.deepEqual(G.portPoint(dia, 'bottom', 0.9), { x: 50, y: 60 });
  assert.deepEqual(G.portPoint(dia, 'right'), { x: 100, y: 30 });
  const p = G.portPoint(cir, 'top', 0.36);
  assert.ok(Math.abs(Math.hypot(p.x - 40, p.y - 40) - 40) < 0.01, 'on the circle');
  assert.ok(Math.abs(G.portPoint(box, 'top', 0).x - 18) < 0.01 && G.portPoint(box, 'top', 0).y === 0);
  const q = G.boundaryPoint(dia, { x: 300, y: 300 });
  assert.ok(Math.abs(Math.abs(q.x - 50) / 50 + Math.abs(q.y - 30) / 30 - 1) < 1e-9, 'a straight link ends on the diamond');
  assert.deepEqual(G.autoSides({ x: 0, y: 0, w: 50, h: 50 }, { x: 0, y: 200, w: 50, h: 50 }), ['bottom', 'top']);
  assert.deepEqual(G.autoSides({ x: 300, y: 0, w: 50, h: 50 }, { x: 0, y: 20, w: 50, h: 50 }), ['left', 'right']);
});

test('align and spread out', () => {
  const ns = [{ id: 'a', x: 10, y: 0, w: 40, h: 20 }, { id: 'b', x: 100, y: 50, w: 60, h: 40 }, { id: 'c', x: 300, y: 10, w: 20, h: 20 }];
  assert.deepEqual([...G.align(ns, 'left').values()].map((p) => p.x), [10, 10, 10]);
  assert.deepEqual([...G.align(ns, 'right').values()].map((p) => p.x), [280, 260, 300]);
  assert.deepEqual([...G.align(ns, 'middle').values()].map((p) => p.y), [35, 25, 35]);
  const sp = G.distribute(ns, 'h');
  assert.deepEqual(['a', 'b', 'c'].map((id) => sp.get(id).x), [10, 145, 300]);   // gaps of 95 between them
  assert.equal(G.distribute(ns.slice(0, 2), 'h').size, 0);
  assert.equal(G.nearest(ns, ns[0], 'right').id, 'b');
  assert.equal(G.nearest(ns, ns[0], 'left'), null);
});

test('a link goes around a box in its way, in horizontal and vertical runs, from port to port', () => {
  const a = { x: 0, y: 0, w: 100, h: 50 }, b = { x: 0, y: 300, w: 100, h: 50 }, wall = { x: -60, y: 140, w: 220, h: 60 };
  const pa = { x: 50, y: 50 }, pb = { x: 50, y: 300 };
  const pts = R.route(pa, 'bottom', pb, 'top', a, b, [a, b, wall]);
  assert.deepEqual(pts[0], pa); assert.deepEqual(pts[pts.length - 1], pb);
  assert.ok(orthogonal(pts), JSON.stringify(pts));
  assert.ok(!R.crosses(pts, wall), 'not through the box in the way');
  assert.ok(!R.crosses(pts.slice(1, -1), a) && !R.crosses(pts.slice(1, -1), b), 'not back through its own boxes');
  const free = R.route(pa, 'bottom', pb, 'top', a, b, [a, b]);
  assert.deepEqual(free, [pa, pb], 'nothing in the way: one straight run');
  const el = R.elbow({ x: 100, y: 25 }, 'right', { x: 300, y: 125 }, 'left', { x: 0, y: 0, w: 100, h: 50 }, { x: 300, y: 100, w: 100, h: 50 }, 16);
  assert.ok(orthogonal(el) && el.length === 4);
});

test('the links of a diagram: ports spread along a shared side, arrow heads by kind, a loop for a link to itself', () => {
  const d = M.empty();
  const top = M.addNode(d, { x: 200, y: 0, w: 140, h: 60 });
  const kids = [0, 200, 400].map((x) => M.addNode(d, { x, y: 200, w: 140, h: 60 }));
  kids.forEach((k, i) => M.addEdge(d, top.id, k.id, { head: ['end', 'both', 'none'][i] }));
  M.addEdge(d, kids[0].id, kids[0].id);
  const geo = C.geometry(d);
  const starts = d.edges.slice(0, 3).map((e) => geo.get(e.id).pts[0]);
  assert.ok(starts.every((p) => p.y === 60) && starts[0].x < starts[1].x && starts[1].x < starts[2].x, 'three ports along the bottom, in order');
  assert.deepEqual(d.edges.map((e) => geo.get(e.id).arrows.length), [1, 2, 0, 1]);
  assert.ok(d.edges.slice(0, 3).every((e) => orthogonal(geo.get(e.id).pts)));
  assert.ok(geo.get(d.edges[3].id).pts.length >= 4, 'a loop');
  for (const e of d.edges) assert.match(geo.get(e.id).d, /^M[\d.-]+ [\d.-]+/);
  const cache = new Map();
  C.geometry(d, { cache });
  const n = cache.size;
  C.geometry(d, { cache });
  assert.equal(cache.size, n, 'the same diagram routes from the cache');
});

test('the layered layout: each rank after the one before, nothing overlapping, loops survived, every direction', () => {
  const r = SY.fromText('flowchart TD\nA --> B\nA --> C\nB --> D\nC --> D\nD --> A\nD --> E\nF', null).doc;
  const at = (k) => M.byKey(r, k);
  assert.ok(at('B').y > at('A').y + at('A').h && at('D').y > at('B').y + at('B').h && at('E').y > at('D').y);
  for (let i = 0; i < r.nodes.length; i++) for (let j = i + 1; j < r.nodes.length; j++) assert.ok(!overlap(r.nodes[i], r.nodes[j]), `${r.nodes[i].key} ${r.nodes[j].key}`);
  const lr = SY.tidy(r, 'LR');
  assert.ok(M.byKey(lr, 'D').x > M.byKey(lr, 'B').x + M.byKey(lr, 'B').w);
  const bt = SY.tidy(r, 'BT');
  assert.ok(M.byKey(bt, 'A').y > M.byKey(bt, 'D').y);
  const place = L.place(Object.assign(M.clone(r), {}), [r.nodes[r.nodes.length - 1].id], 'TD');
  assert.equal(place.size, 1);
});

test('undo and redo: whole copies, steps with the same tag close together are one, a new change clears redo', () => {
  const h = H.create({ limit: 3 });
  const v = (n) => ({ n });
  h.record(v(0), 'a', null, 0);
  h.record(v(1), 'type', 'text', 10); h.record(v(2), 'type', 'text', 20);
  assert.equal(h.size, 2);
  assert.deepEqual(h.undo(v(3)), { doc: { n: 1 }, label: 'type' });
  assert.ok(h.canRedo);
  assert.deepEqual(h.redo(v(1)), { doc: { n: 3 }, label: 'type' });
  h.undo(v(3));
  h.record(v(1), 'b', null, 5000);
  assert.equal(h.canRedo, false);
  for (let i = 0; i < 5; i++) h.record(v(i), 'x' + i, null, 9000 + i * 1000);
  assert.equal(h.size, 3);
  assert.equal(h.undo(v(9)).doc.n, 4);
});

test('the words in a box wrap to its width, and a new box is sized to its text', () => {
  assert.deepEqual(T.wrap('one two three four', T.measure('three four', 14) + 1, 14), ['one two', 'three four']);
  assert.deepEqual(T.wrap('a\nb', 999), ['a', 'b']);
  assert.ok(T.wrap('x'.repeat(80), 100).length > 2, 'a long word is broken');
  assert.deepEqual(T.fitSize('box', 'Hi'), [140, 60]);
  const long = 'A much longer label that needs more than one line to fit, and then one more line again, and one more';
  const [w, h] = T.fitSize('box', long);
  assert.ok(w > 140 && h > 60, `${w} × ${h}`);
  assert.ok(!T.lines({ x: 0, y: 0, w, h, shape: 'box', text: long }).lines.some((l) => l.endsWith('…')), 'all of the text fits in the new box');
  const c = T.fitSize('circle', 'Round');
  assert.equal(c[0], c[1]);
  const box = { x: 0, y: 0, w: 140, h: 44, shape: 'box', text: 'line one\nline two\nline three\nline four' };
  const out = T.lines(box);
  assert.ok(out.lines.length < 4 && out.lines[out.lines.length - 1].endsWith('…'));
});

test('the SVG export: light colours, escaped text, an optional background, and the diagram inside it', () => {
  const { d, a } = sample();
  a.text = 'Start <&> "here"';
  const svg = V.toSvg(d);
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="\d+" height="\d+" viewBox=/);
  assert.match(svg, /Start &lt;&amp;&gt; &quot;here&quot;/);
  assert.match(svg, /<rect [^>]*fill="#ffffff"\/>/);
  assert.match(svg, /stroke-dasharray="7 5"/);
  assert.deepEqual(M.normalize(V.readEmbedded(svg)), d);
  assert.ok(!/<rect x="[\d.-]+" y="[\d.-]+" width="\d+" height="\d+" fill="#ffffff"\/>/.test(V.toSvg(d, { background: null })));
  assert.equal(V.readEmbedded(V.toSvg(d, { embed: false })), null);
  assert.equal(V.readEmbedded('<svg></svg>'), null);
});

test('a PNG carries the diagram in an iTXt chunk with a right CRC, and gives it back', () => {
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 6;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.alloc(5))), chunk('IEND', Buffer.alloc(0))]);
  assert.equal(PNG.crc32(Buffer.from('IEND')), zlib.crc32('IEND'));
  const text = JSON.stringify({ hello: 'åäö 🙂' });
  const out = PNG.add(new Uint8Array(png), 'slop-diagram', text);
  assert.equal(PNG.read(out, 'slop-diagram'), text);
  assert.equal(PNG.read(png, 'slop-diagram'), null);
  const twice = PNG.add(out, 'slop-diagram', '{"n":2}');
  assert.equal(PNG.read(twice, 'slop-diagram'), '{"n":2}');
  assert.equal(twice.length, out.length - Buffer.byteLength(text) + 7, 'the old chunk replaced, not added');
  const b = Buffer.from(out), at = b.indexOf('iTXt') - 4, len = b.readUInt32BE(at);
  assert.equal(b.readUInt32BE(at + 8 + len), zlib.crc32(b.subarray(at + 4, at + 8 + len)));
  assert.throws(() => PNG.add(new Uint8Array([1, 2, 3]), 'k', 'v'));
});
