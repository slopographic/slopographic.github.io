/* Runs the conversions over a batch. 'each' conversions run once per file, 'combine' ones once for all their files.
 * A failure in one group is recorded against those files and the rest of the batch carries on.
 *   convertAll(conv, items, optsFor, progress, signal)   one conversion over its files; optsFor(item) gives that file's values
 *                                                    (a 'combine' run takes its first file's) or optsFor is a plain object;
 *                                                    signal (an AbortSignal, Cancel) and the progress within a file reach the run
 *   runGroups(groups, optsFor, progress, signal)     every file with its own target and values: optsFor(conv, item); a
 *                                                    route's group (steps) runs step by step (core/chain-run.js), and
 *                                                    progress(done, total, { step, steps, from, to, done, total }) names the step;
 *                                                    in-between files of items with keepMid come back with mid: true
 *   A 'combine' conversion with "One per file" (core/each.js) runs once per file. Every output names the files it came
 *   from (src: their ids), so a run of some files can replace what an earlier run made of them (tool-chain.js).
 *   scopeGroups(groups, ids, isMate)                 the groups cut down to the files with these ids (Convert on one row,
 *                                                    Convert selected); a group keeps its companions (isMate: a model's .mtl)
 *   firstUseGate()                                   the video engine's first-download notice (once) */
import { runChain } from '../core/chain-run.js';
import { kindsOf } from '../core/chain.js';
import { CONVERSIONS } from '../core/catalog.js';
import { eachRun, runOpts } from '../core/each.js';
import { tr } from '../core/i18n.js';

/** A route's group: the kinds along it come from its first file (and its last step's own Format value). */
async function runRoute(g, optsFor, progress, signal) {
  const kinds = kindsOf(g.items[0].kind, g.key, CONVERSIONS, optsFor(g.conv, g.items[0])) || [];
  const steps = g.steps.map((s, i) => ({ conv: s.conv, fmt: s.fmt, to: kinds[i + 1] || s.conv.ext }));
  const res = await runChain(steps, g.items, { optsFor: (c, it) => optsFor(c, it), keep: (it) => !!it.keepMid, progress, signal });
  return { outputs: [...res.outputs, ...res.middles.map((m) => ({ ...m, mid: true }))], errors: res.errors, info: res.info };
}

export async function convertAll(conv, items, optsFor, progress, signal = null) {
  const opts = typeof optsFor === 'function' ? optsFor : () => optsFor || {};
  const outputs = [], errors = [], info = [];
  const each = items.length > 0 && eachRun(conv, opts(items[0]), items.length);
  const groups = conv.mode === 'combine' && !each ? [items] : items.map((i) => [i]);
  for (let g = 0; g < groups.length; g++) {
    if (progress) progress(g, groups.length);
    const inputs = groups[g].map((i) => ({ name: i.name, file: i.file, kind: i.kind })), src = groups[g].map((i) => i.id);
    if (signal && signal.aborted) { errors.push({ ids: src, message: tr('convert.chain.cancelled') }); continue; }   // Cancel: the files not started
    const ctx = { signal, progress: (f) => progress && progress(g + Math.max(0, Math.min(1, Number(f) || 0)), groups.length) };
    try {
      const res = await conv.run(inputs, runOpts(conv, opts(groups[g][0]), each), ctx);
      outputs.push(...res.map((o) => ({ ...o, src })));
      if (res.info) info.push(res.info);
    } catch (e) {
      errors.push({ ids: src, message: signal && signal.aborted ? tr('convert.chain.cancelled') : (e && e.message) || String(e) });
    }
  }
  return { outputs, errors, info };
}

/** groups: [{ conv, items }]. optsFor(conv, item) gives a file's option values for that conversion. progress(done, total) counts runs. */
export async function runGroups(groups, optsFor, progress, signal = null) {
  const all = { outputs: [], errors: [], info: [] };
  const units = (g) => { const c = g.steps ? g.steps[0].conv : g.conv; return c.mode === 'combine' && !eachRun(c, optsFor(c, g.items[0]), g.items.length) ? 1 : g.items.length; };
  const total = groups.reduce((n, g) => n + units(g), 0);
  let done = 0;
  for (const g of groups) {
    const res = g.steps && g.steps.length > 1
      ? await runRoute(g, optsFor, (p) => progress && progress(done + ((p.step - 1) + p.done / p.total) / p.steps * units(g), total, p), signal)
      : await convertAll(g.conv, g.items, (it) => optsFor(g.conv, it), (i) => progress && progress(done + i, total), signal);
    done += units(g);
    all.outputs.push(...res.outputs); all.errors.push(...res.errors); all.info.push(...res.info);
  }
  return all;
}

export function scopeGroups(groups, ids, isMate = () => false) {
  const want = new Set(ids);
  return groups.map((g) => ({ ...g, items: g.items.filter((i) => want.has(i.id) || isMate(i)) }))
    .filter((g) => g.items.some((i) => want.has(i.id)));
}

export { firstUseGate } from '../core/ffmpeg-engine.js';
