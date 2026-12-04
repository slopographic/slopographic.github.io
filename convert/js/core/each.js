/* "One file" or "One per file" for a 'combine' conversion (Images to PDF, Add to ZIP). A conversion offers the choice by
 * having OUTPUT among its options (catalog.js); "One per file" runs it once per file instead of once for all of them
 * (ui/run.js convertAll, core/chain-run.js runChain: per original file, so HEIC to JPG then one PDF per photo). The choice is
 * `multi`: shown only when two or more files are on that conversion (ui/file-opts.js, ui/chain-opts.js). Not offered:
 * Merge PDFs (one per file would be the file itself) and the 3D models (every model already gives its own output).
 *   OUTPUT                     the option: key 'output', 'one' (the default) or 'each'
 *   offersEach(conv)           the conversion has the choice
 *   eachRun(conv, opts, n)     true when this run of n files makes one output per file
 *   runOpts(conv, opts, each)  the values for one run, with 'output' set to what the run does
 *   shownSpecs(specs, n)       the options shown for n files on the conversion */
import { tr } from './i18n.js';

const ch = (v, label) => Object.defineProperty([v], 1, { get: label, enumerable: true });
export const OUTPUT = { key: 'output', type: 'select', multi: true, get label() { return tr('convert.opt.output'); }, value: 'one',
  options: [ch('one', () => tr('convert.opt.output_one')), ch('each', () => tr('convert.opt.output_each'))] };

export const offersEach = (conv) => !!conv && conv.mode === 'combine' && (conv.options || []).includes(OUTPUT);
export const eachRun = (conv, opts, n) => offersEach(conv) && n > 1 && !!opts && opts.output === 'each';
/** The values a run gets: 'output' says what this run does, so a lone file never takes "One per file" naming. */
export const runOpts = (conv, opts, each) => (offersEach(conv) ? { ...opts, output: each ? 'each' : 'one' } : opts);

export const shownSpecs = (specs, n) => specs.filter((o) => !o.multi || n > 1);
