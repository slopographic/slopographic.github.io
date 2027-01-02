// Covers: shared/pagedraw/page.js, shared/pagedraw/paper.js, shared/pagedraw/art/art.js, shared/pagedraw/art/shapes.js,
// shared/pagedraw/art/flora.js, shared/pagedraw/art/garden.js, shared/pagedraw/art/scenery.js, shared/pagedraw/pdf.js
// The page model (shapes in millimetres), paper sizes, and every drawn artwork in every month.
// Run with: node --test tests/node/pagedraw.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Page = require('../../shared/pagedraw/page.js');
const Paper = require('../../shared/pagedraw/paper.js');
const Shapes = require('../../shared/pagedraw/art/shapes.js');
const Art = require('../../shared/pagedraw/art/art.js');

const broken = (op) => Object.values(op).some((v) => typeof v === 'number' && !Number.isFinite(v)) || (op.t === 'path' && /NaN|undefined|Infinity/.test(op.d));
const balanced = (ops) => ops.reduce((n, o) => (n < 0 ? n : n + (o.t === 'clip' ? 1 : o.t === 'unclip' ? -1 : 0)), 0) === 0;

test('paper sizes turn with the orientation; an own size is held within limits', () => {
  assert.deepEqual(Paper.size('A4', 'portrait'), { w: 210, h: 297 });
  assert.deepEqual(Paper.size('A4', 'landscape'), { w: 297, h: 210 });
  assert.deepEqual(Paper.size('custom', 'portrait', { w: 5000, h: 10 }), { w: 30, h: 2000 });
  assert.deepEqual(Paper.size('nonsense', 'portrait'), { w: 210, h: 297 });
});

test('text is cut with an ellipsis and wrapped to its width', () => {
  const page = Page.create(100, 100, { measure: (s, st) => Array.from(s).length * st.size * 0.5 });
  assert.equal(page.fit('abcdefgh', { size: 2 }, 100), 'abcdefgh');
  assert.equal(page.fit('abcdefgh', { size: 2 }, 5), 'abcd…');
  assert.equal(page.fit('abcdefgh', { size: 2 }, 0), '');
  assert.deepEqual(page.wrap('one two three', { size: 2 }, 7, 3), ['one two', 'three']);
  const two = page.wrap('one two three four', { size: 2 }, 7, 2);
  assert.equal(two.length, 2);
  assert.ok(two[1].startsWith('three') && two[1].endsWith('…'), two[1]);
  assert.ok(page.wrap('春節快樂春節快樂', { size: 2 }, 4, 4).length > 1, 'scripts without spaces break between characters');
  assert.equal(page.text(0, 0, 'x', { max: 0 }), null);
});

test('grey turns every colour, and leaves geometry alone', () => {
  const page = Page.create(100, 100);
  page.rect(1, 2, 3, 4, { fill: '#ff0000', stroke: '#00ff00' });
  page.image(0, 0, 1, 1, { url: 'x' });
  const grey = Page.toGrey(page).ops;
  assert.equal(grey[0].fill, '#4c4c4c');
  assert.equal(grey[0].stroke, '#969696');
  assert.equal(grey[1].grey, true);
  assert.deepEqual([grey[0].x, grey[0].y, grey[0].w, grey[0].h], [1, 2, 3, 4]);
});

test('the same seed draws the same picture', () => {
  const a = Shapes.random(7), b = Shapes.random(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

test('every artwork in every month draws finite shapes, keeps its clips in pairs, and differs month to month', () => {
  assert.ok(Art.STYLES.length >= 8);
  for (const style of Art.STYLES) {
    const seen = new Set();
    for (let month = 1; month <= 12; month++) {
      for (const [box, place] of [[{ x: -3, y: -3, w: 216, h: 130 }, 'banner'], [{ x: 0, y: 0, w: 80, h: 210 }, 'banner'], [{ x: 0, y: 0, w: 210, h: 297 }, 'corners']]) {
        const page = Page.create(210, 297);
        assert.equal(Art.draw(page, style.id, box, { month, place, seed: 2027 }), true);
        assert.ok(page.ops.length > 3, `${style.id} ${month} ${place}`);
        assert.equal(page.ops.filter(broken).length, 0, `${style.id} ${month} ${place}`);
        assert.ok(balanced(page.ops), `${style.id} ${month}`);
        if (place === 'banner' && box.w > 100) seen.add(JSON.stringify(page.ops));
      }
    }
    assert.equal(seen.size, 12, style.id);
  }
  assert.equal(Art.draw(Page.create(10, 10), 'none', { x: 0, y: 0, w: 1, h: 1 }), false);
});
