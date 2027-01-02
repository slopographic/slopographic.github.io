// Slop Diagram's text mode: Mermaid flowchart text read (diagram/js/core/mermaid-lex.js, mermaid-parse.js) and written
// (mermaid-write.js), both ways, and the text applied to a drawing that keeps its boxes (sync.js).
// Covers: diagram/js/core/mermaid-lex.js, diagram/js/core/mermaid-parse.js, diagram/js/core/mermaid-write.js, diagram/js/core/sync.js, diagram/js/core/examples.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { M, P, W, SY, EX, LX } from './diagram-env.mjs';

const shapes = (r) => Object.fromEntries(r.nodes.map((n) => [n.key, [n.shape, n.text]]));
const links = (r) => r.edges.map((e) => `${e.from}${e.head === 'both' ? '<' : ''}-${e.line}${e.head === 'none' ? '' : '>'}${e.to}${e.text ? ':' + e.text : ''}`);

test('the header: graph or flowchart and a direction; other diagrams and a missing header are refused in plain words', () => {
  assert.equal(P.parse('graph LR\nA-->B').direction, 'LR');
  assert.equal(P.parse('flowchart TB\nA').direction, 'TD');
  assert.equal(P.parse('flowchart\nA').direction, 'TD');
  assert.equal(P.parse('graph RL; A-->B').edges.length, 1);
  const e1 = P.parse('A --> B').errors[0];
  assert.equal(e1.code, 'header'); assert.equal(e1.line, 1); assert.match(e1.message, /flowchart TD/);
  assert.equal(P.parse('sequenceDiagram\nA->>B: hi').errors[0].code, 'kind');
  assert.equal(P.parse('graph XY\nA').errors[0].code, 'direction');
  assert.deepEqual(P.parse('   \n%% only a comment\n'), { direction: 'TD', title: null, nodes: [], edges: [], errors: [], warnings: [] });
});

test('every node shape, with its text', () => {
  const r = P.parse(['flowchart TD', 'A[Box] --> B(Rounded)', 'C{Decide} --> D((Round))', 'E[(Data)] --> F>A note]', 'G([Stadium]) --> H[[Sub]]',
    'I{{Hex}} --> J[/Lean/]', 'K[\\Other\\] --> L(((Double)))', 'M@{ shape: cyl, label: "Store" } --> N@{ shape: diamond, label: "Q" }', 'O --> P[/Trap\\]'].join('\n'));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(shapes(r), { A: ['box', 'Box'], B: ['rounded', 'Rounded'], C: ['diamond', 'Decide'], D: ['circle', 'Round'], E: ['cylinder', 'Data'],
    F: ['note', 'A note'], G: ['rounded', 'Stadium'], H: ['box', 'Sub'], I: ['diamond', 'Hex'], J: ['box', 'Lean'], K: ['box', 'Other'], L: ['circle', 'Double'],
    M: ['cylinder', 'Store'], N: ['diamond', 'Q'], O: ['box', 'O'], P: ['box', 'Trap'] });
});

test('texts: quotes hold brackets, <br> is a line break, Mermaid’s #codes and markdown marks are read', () => {
  const r = P.parse('graph TD\nA["Say (hi) [now]"] --> B["Two<br>lines"]\nC["He said #quot;yes#quot; #35;1"]\nD["`**bold** text`"]\nE[Å ä ö 🙂]');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(shapes(r), { A: ['box', 'Say (hi) [now]'], B: ['box', 'Two\nlines'], C: ['box', 'He said "yes" #1'], D: ['box', '**bold** text'], E: ['box', 'Å ä ö 🙂'] });
  assert.equal(LX.decode('  "a &amp; b &lt;c&gt;" '), 'a & b <c>');
});

test('every link, with and without text, chains and groups', () => {
  const r = P.parse(['graph LR', 'A --> B', 'A --- C', 'A -.-> D', 'A -.- E', 'A ==> F', 'A === G', 'A <--> H', 'A --o I', 'A --x J', 'A ---> K',
    'B -->|yes| C', 'B -- no --> D', 'B -. maybe .-> E', 'B == sure ==> F', 'B ---|plain| G', 'X --> Y --> Z', 'P & Q --> R & S', 'A ~~~ B', 'A x--x B'].join('\n'));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(links(r), ['A-solid>B', 'A-solidC', 'A-dashed>D', 'A-dashedE', 'A-thick>F', 'A-thickG', 'A<-solid>H', 'A-solid>I', 'A-solid>J', 'A-solid>K',
    'B-solid>C:yes', 'B-solid>D:no', 'B-dashed>E:maybe', 'B-thick>F:sure', 'B-solidG:plain', 'X-solid>Y', 'Y-solid>Z', 'P-solid>R', 'P-solid>S', 'Q-solid>R', 'Q-solid>S', 'A<-solid>B']);
});

test('statements on one line with ;, comments, front matter, styles, classes and link styles', () => {
  const r = P.parse(['---', 'title: My flow', '---', 'flowchart TD', '%% a comment', 'A[One]; B[Two] %% trailing', 'A --> B', 'classDef hot fill:#f96,stroke:#333',
    'class A hot', 'C:::hot', 'style B fill:rgb(200, 220, 255),stroke:#00f', 'linkStyle 0 stroke:red', 'click A callback'].join('\n'));
  assert.deepEqual(r.errors, []);
  assert.equal(r.title, 'My flow');
  const byKey = Object.fromEntries(r.nodes.map((n) => [n.key, n]));
  assert.equal(byKey.A.fill, '#ff9966'); assert.equal(byKey.A.stroke, '#333333');
  assert.equal(byKey.C.fill, '#ff9966');
  assert.equal(byKey.B.fill, '#c8dcff'); assert.equal(byKey.B.stroke, '#0000ff');
  assert.equal(r.edges[0].color, '#ff0000');
});

test('mistakes are named with their line, in plain words; subgraphs keep their boxes with a warning', () => {
  const r = P.parse('graph TD\nA --> B\nC[open --> D\nE -->\n--> F\nG -- text\nH ??');
  assert.deepEqual(r.errors.map((e) => [e.line, e.code]), [[3, 'unclosed'], [4, 'link_end'], [5, 'link_start'], [6, 'link_text'], [7, 'unexpected']]);
  assert.match(r.errors[0].message, /“\[” is not closed\. Add “\]”/);
  const s = P.parse('graph TD\nsubgraph one [Group]\nA --> B\nend\nB --> C');
  assert.deepEqual(s.errors, []);
  assert.equal(s.nodes.length, 3);
  assert.deepEqual(s.warnings.map((w) => w.code), ['subgraph']);
  assert.deepEqual(P.parse('graph TD\nend').warnings.map((w) => w.code), ['end']);
});

test('write() then parse() gives the same boxes and links back, whatever the texts hold', () => {
  const d = M.empty('Round trip');
  d.direction = 'LR';
  const texts = ['Plain', 'Has (brackets) [and] {braces}', 'Quote "this"', 'Pipe | and #hash; and #1', 'Two\nlines', 'end', 'Ünïcödé 🙂', '', 'o'];
  const ids = texts.map((tx, i) => M.addNode(d, { shape: M.SHAPES[i % M.SHAPES.length], x: i * 10, y: 0, text: tx, fill: i === 2 ? '#fef08a' : null, stroke: i === 3 ? '#2563eb' : null }).id);
  const combos = [];
  for (const line of M.LINES) for (const head of M.HEADS) combos.push({ line, head });
  combos.forEach((c, i) => M.addEdge(d, ids[i % ids.length], ids[(i + 1) % ids.length], Object.assign({ text: i % 2 ? 'a|b "c"' : '', color: i === 4 ? '#dc2626' : null }, c)));
  const text = W.write(d), r = P.parse(text);
  assert.deepEqual(r.errors, [], text);
  assert.equal(r.direction, 'LR');
  assert.deepEqual(r.nodes.map((n) => [n.key, n.shape, n.text, n.fill, n.stroke]), d.nodes.map((n) => [n.key, n.shape, n.text, n.fill, n.stroke]));
  const key = (id) => M.nodeById(d, id).key;
  assert.deepEqual(r.edges.map((e) => [e.from, e.to, e.line, e.head, e.text, e.color]), d.edges.map((e) => [key(e.from), key(e.to), e.line, e.head, e.text, e.color]));
  assert.match(text, /^flowchart LR\n/);
  assert.match(text, /style C fill:#fef08a,color:#111827/);
});

test('the examples are valid text and lay out without overlapping boxes', () => {
  for (const ex of EX) {
    const r = SY.fromText(ex.text, null);
    assert.deepEqual(r.errors, [], ex.id);
    const ns = r.doc.nodes;
    for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) {
      const a = ns[i], b = ns[j];
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${ex.id}: ${a.key} and ${b.key} overlap`);
    }
  }
});

test('the text applied to a drawing keeps the boxes it already has, places new ones and keeps the links’ routes', () => {
  const first = SY.fromText('flowchart TD\nA[One] --> B[Two]', null).doc;
  M.nodeById(first, first.nodes[0].id).x = 500;
  first.edges[0].route = 'curve';
  const r = SY.fromText('flowchart TD\nA[One again] --> B[Two]\nB --> C[Three]', first);
  assert.deepEqual(r.errors, []);
  const [a, b, c] = r.doc.nodes;
  assert.equal(a.id, first.nodes[0].id); assert.equal(a.x, 500); assert.equal(a.text, 'One again');
  assert.equal(b.x, first.nodes[1].x); assert.equal(b.y, first.nodes[1].y);
  assert.ok(c.y > b.y + b.h, 'the new box goes after its parent, downward');
  assert.equal(r.doc.edges[0].route, 'curve');
  assert.equal(r.doc.edges[0].id, first.edges[0].id);
  const lr = SY.fromText('flowchart LR\nA[One again] --> B[Two]\nB --> C[Three]', r.doc).doc;
  assert.ok(lr.nodes[1].x > lr.nodes[0].x + lr.nodes[0].w && lr.nodes[2].x > lr.nodes[1].x, 'a new direction lays it out again');
  assert.equal(SY.fromText('flowchart TD\nA[', first).doc, null);
});
