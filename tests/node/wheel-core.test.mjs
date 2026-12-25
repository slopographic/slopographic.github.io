// Slop Wheel's pure modules: the list read from text (weights, left-out lines, problems, CSV and JSON rows), fair
// randomness (no bias, exact weighted chances, shuffles, teams, dice, unique numbers), the wheel's geometry (the slice
// under the pointer, a spin that lands inside the winner's slice, the ticks) and the slice colours (readable ink on each).
// Run: node --test tests/node/wheel-core.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../../wheel/js/core/entries.js');
const R = require('../../wheel/js/core/random.js');
const SP = require('../../wheel/js/core/spin.js');
const P = require('../../wheel/js/core/palette.js');

test('entries: one per line, blank lines skipped, weights by *N or a second column, *0 left out', () => {
  const p = E.parse('Anna\n\n  Ben *3 \nChloe\t2\nDan *0\nEve × 1,5\n*4\n');
  assert.deepEqual(p.entries.map((e) => [e.label, e.weight, e.line]), [['Anna', 1, 0], ['Ben', 3, 2], ['Chloe', 2, 3], ['Eve', 1.5, 5]]);
  assert.deepEqual(p.off, [{ label: 'Dan', line: 4 }]);
  assert.deepEqual(p.problems, [{ line: 6, text: '*4', why: 'no_name' }]);
  assert.equal(E.total(p.entries), 7.5);
  assert.equal(E.parse('Big *5000').entries[0].weight, E.MAX_WEIGHT);
  assert.equal(E.parse('Big *5000').problems[0].why, 'too_heavy');
  assert.equal(E.parse('x'.repeat(300)).entries[0].label.length, E.MAX_LABEL);
  assert.equal(E.parse('Anna\tanna@example.com\tSales').entries[0].label, 'Anna anna@example.com Sales');
});
test('entries: at most MAX_ENTRIES on the wheel, the rest cut and said', () => {
  const p = E.parse(Array.from({ length: E.MAX_ENTRIES + 5 }, (_, i) => 'n' + i).join('\n'));
  assert.equal(p.entries.length, E.MAX_ENTRIES);
  assert.equal(p.cut, true);
});
test('entries: removing and reweighting a line keeps every other line as typed', () => {
  const text = 'Anna\r\nBen *2\n  Chloe  \nBen *2';
  assert.equal(E.removeLine(text, 3), 'Anna\nBen *2\n  Chloe  ');
  assert.equal(E.removeLine(text, 1), 'Anna\n  Chloe  \nBen *2');
  assert.equal(E.setWeight(text, 2, 4), 'Anna\nBen *2\nChloe *4\nBen *2');
  assert.equal(E.setWeight(text, 1, 1), 'Anna\nBen\n  Chloe  \nBen *2');
  assert.equal(E.removeLine(text, 9), text);
});
test('entries: rows from CSV, TSV and JSON files, a header skipped, quotes kept', () => {
  assert.equal(E.fromCsv('name,weight\n"Smith, Jo",2\nAnna,\nBen,1\n'), 'Smith, Jo *2\nAnna\nBen');
  assert.equal(E.fromCsv('Anna\t3\nBen\t1'), 'Anna *3\nBen');
  assert.equal(E.fromCsv('Anna;Stockholm\nBen;Malmö'), 'Anna\nBen');
  assert.equal(E.fromRows([['Anna'], ['  Ben  ', '2'], [''], ['Chloe', 'x']]), 'Anna\nBen *2\nChloe');
});
test('entries: sort by the name (numbers in order), shuffle with the given shuffle', () => {
  assert.equal(E.sortText('b\n\n10 *2\nA\n2', 'en'), '2\n10 *2\nA\nb');
  assert.equal(E.shuffleText('a\nb\n\nc', (l) => l.slice().reverse()), 'c\nb\na');
});

test('random: int(n) is uniform and never out of range; float in [0, 1)', () => {
  const r = R.create(R.seeded(7)), counts = new Array(6).fill(0), N = 60000;
  for (let i = 0; i < N; i++) counts[r.int(6)]++;
  for (const c of counts) assert.ok(Math.abs(c - N / 6) < N / 6 * 0.05, `uneven: ${counts}`);
  for (let i = 0; i < 1000; i++) { const x = r.float(); assert.ok(x >= 0 && x < 1); }
  for (let i = 0; i < 200; i++) { const x = r.int(2 ** 40); assert.ok(Number.isInteger(x) && x >= 0 && x < 2 ** 40); }
  assert.throws(() => r.int(0));
});
test('random: rejection sampling drops the words that would bias a range', () => {
  // a source that gives the top word first: for n = 3 it is above the largest multiple of 3 and must be drawn again
  const words = [0xFFFFFFFF, 5], r = R.create(() => words.shift());
  assert.equal(r.int(3), 5 % 3);
});
test('random: weighted picks follow the weights exactly; zero never wins', () => {
  const r = R.create(R.seeded(11)), w = [1, 3, 0, 6], counts = [0, 0, 0, 0], N = 50000;
  for (let i = 0; i < N; i++) counts[r.weighted(w)]++;
  assert.equal(counts[2], 0);
  for (const [i, share] of [[0, 0.1], [1, 0.3], [3, 0.6]]) assert.ok(Math.abs(counts[i] / N - share) < 0.012, `index ${i}: ${counts[i] / N}`);
  const f = [0.5, 1.5], c2 = [0, 0];
  for (let i = 0; i < 20000; i++) c2[r.weighted(f)]++;
  assert.ok(Math.abs(c2[1] / 20000 - 0.75) < 0.015);
  assert.throws(() => r.weighted([0, 0]));
});
test('random: shuffle keeps every item; teams differ by one at most; coins and dice in range', () => {
  const r = R.create(R.seeded(3)), list = Array.from({ length: 11 }, (_, i) => i);
  const s = r.shuffle(list);
  assert.deepEqual([...s].sort((a, b) => a - b), list);
  assert.notDeepEqual(s, list);
  const teams = r.teams(list, { teams: 3 });
  assert.equal(teams.length, 3);
  assert.deepEqual(teams.map((x) => x.length).sort(), [3, 4, 4]);
  assert.deepEqual(teams.flat().sort((a, b) => a - b), list);
  assert.deepEqual(r.teams(list, { size: 4 }).map((x) => x.length).sort(), [3, 4, 4]);
  assert.equal(R.teamCount(11, { size: 4 }), 3); assert.equal(R.teamCount(5, { teams: 9 }), 5); assert.equal(R.teamCount(0, { teams: 2 }), 0);
  assert.ok(r.coins(50).every((c) => c === 'heads' || c === 'tails'));
  const d = r.dice(500, 20);
  assert.ok(d.every((x) => Number.isInteger(x) && x >= 1 && x <= 20));
  assert.ok(d.includes(1) && d.includes(20));
});
test('random: numbers in a range, both ends; unique ones never repeat; too few is a plain error', () => {
  const r = R.create(R.seeded(5));
  const all = r.numbers(1, 10, 10, { unique: true });
  assert.deepEqual([...all].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const big = r.numbers(-1e12, 1e12, 300, { unique: true });
  assert.equal(new Set(big).size, 300);
  assert.ok(big.every((x) => x >= -1e12 && x <= 1e12));
  assert.deepEqual(r.numbers(5, 5, 3), [5, 5, 5]);
  assert.deepEqual(r.numbers(9, 7, 1).length, 1);
  assert.throws(() => r.numbers(1, 3, 4, { unique: true }), (e) => e.code === 'too_few' && e.n === 3);
  assert.throws(() => r.numbers(0.2, 0.8, 1), (e) => e.code === 'empty');
});
test('random: the default source is the secure generator', () => {
  const r = R.create();
  const x = r.int(1000);
  assert.ok(x >= 0 && x < 1000);
});

test('spin: slices by weight, the slice under the pointer at any angle', () => {
  const sl = SP.slices([1, 1, 2]);
  assert.equal(sl.length, 3);
  assert.ok(Math.abs(sl[1].end - Math.PI) < 1e-12);
  assert.equal(sl[2].end, SP.TAU);
  assert.equal(SP.at(sl, 0), 0);                      // the first slice starts at the pointer
  assert.equal(SP.at(sl, -0.1), 0);                    // turned back a little: still the first
  assert.equal(SP.at(sl, -Math.PI * 0.75), 1);         // the place under the pointer is 3π/4: the second
  assert.equal(SP.at(sl, 0.1), 2);                     // turned forward: the last slice comes under the pointer
  assert.equal(SP.at([], 0), -1);
});
test('spin: a plan ends inside the winner, off its edges, after the turns asked for', () => {
  const sl = SP.slices([1, 5, 1, 0.2, 3]);
  for (let i = 0; i < sl.length; i++) {
    for (const u of [0, 0.5, 0.999]) {
      const rot = 1.234 + i, sp = SP.plan(sl, i, rot, { turns: 6, u });
      assert.equal(SP.at(sl, sp.to), i);
      assert.ok(sp.to - sp.from >= 6 * SP.TAU && sp.to - sp.from < 7 * SP.TAU);
      const a = SP.mod(-sp.to, SP.TAU), w = sl[i].end - sl[i].start;
      assert.ok(a - sl[i].start >= Math.min(w * 0.15, 0.05) - 1e-9 && sl[i].end - a >= Math.min(w * 0.15, 0.05) - 1e-9);
    }
  }
});
test('spin: the easing starts fast and ends at rest; the ticks count the edges passed', () => {
  assert.equal(SP.ease(0), 0); assert.equal(SP.ease(1), 1);
  assert.ok(SP.ease(0.1) > 0.3 && SP.ease(0.9) > 0.999);
  assert.equal(SP.angleAt({ from: 1, to: 5 }, 1), 5);
  assert.equal(SP.turnsFor(5), 6); assert.equal(SP.turnsFor(1), 2);
  const sl = SP.slices([1, 1, 1, 1]);
  assert.equal(SP.crossed(sl, 0, SP.TAU), 4);
  assert.equal(SP.crossed(sl, 0, 2 * SP.TAU + 0.1), 8);
  assert.equal(SP.crossed(sl, 0.1, Math.PI / 2 + 0.2), 1);
  assert.equal(SP.crossed(sl, 0.1, 0.2), 0);
  assert.equal(SP.crossed(SP.slices([1]), 0, 10), 0);
});

test('palette: every fill has a readable ink (4.5:1 or more), in light and dark themes', () => {
  for (const accent of ['#d4ff3a', '#4f6c00', '#1f6feb', '#ff0000', '#000080', 'nonsense']) {
    for (const dark of [true, false]) {
      const pal = P.palette(accent, dark, 8);
      assert.equal(pal.length, 8);
      assert.equal(new Set(pal.map((x) => x.fill)).size, 8);
      for (const x of pal) assert.ok(P.contrast(x.fill, x.ink) >= 4.5, `${accent} ${dark}: ${x.fill} on ${x.ink}`);
    }
  }
});
test('palette: the last slice never takes the first slice\'s colour', () => {
  assert.equal(P.colourOf(8, 9, 8), 1);
  assert.equal(P.colourOf(7, 9, 8), 7);
  assert.equal(P.colourOf(3, 9, 8), 3);
  assert.equal(P.colourOf(1, 2, 8), 1);
  assert.equal(P.hsl(0, 1, 0.5), '#ff0000');
  assert.deepEqual(P.hexToRgb('#abc'), [170, 187, 204]);
});
