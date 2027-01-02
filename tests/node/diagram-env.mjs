// Slop Diagram's pure modules for the Node tests: diagram/js/core/*.js (UMD modules, each requires the ones it needs,
// as the page loads them in order).
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = (f) => require(`../../diagram/js/core/${f}.js`);
export const M = core('model');
export const G = core('geom');
export const R = core('route');
export const C = core('connect');
export const T = core('text');
export const L = core('layout');
export const LX = core('mermaid-lex');
export const P = core('mermaid-parse');
export const W = core('mermaid-write');
export const SY = core('sync');
export const H = core('history');
export const V = core('svg');
export const PNG = core('pngmeta');
export const EX = core('examples');

/** A small diagram: A → B → C with a decision. */
export function sample() {
  const d = M.empty('Sample');
  const a = M.addNode(d, { shape: 'rounded', x: 0, y: 0, text: 'Start' });
  const b = M.addNode(d, { shape: 'diamond', x: 0, y: 140, text: 'OK?' });
  const c = M.addNode(d, { shape: 'box', x: 220, y: 140, text: 'Fix' });
  M.addEdge(d, a.id, b.id);
  M.addEdge(d, b.id, c.id, { text: 'No', line: 'dashed' });
  return { d, a, b, c };
}
