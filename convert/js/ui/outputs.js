/* The converted files (the results list): one row per file with its own Download, and with two or more a checkbox on each,
 * Select all, "Download selected (N) as zip" (a single selected file downloads as itself) and "Download all as zip".
 * Runs add up: Convert (all files) starts the list again; Convert on one row and Convert selected add what they made, and
 * what they made replaces the earlier results made from exactly the same files (converting a file again replaces its
 * result rather than piling up copies; a result of other files stays). Names stay unique (io/files.js uniqueName).
 *   installOutputs(Tool)   tool.clearOutputs(), addOutputs(list, keep), renderResults(), pickOut(output | null, on),
 *                          picked(), zipAll(list), zipPicked()
 *   wireOutputs(tool)      the buttons of the results' head (in the constructor) */
import { h } from './dom.js';
import { tr } from '../core/i18n.js';
import { fmtSize, uniqueName, saveBlob } from '../io/files.js';
import { writeZip } from '../io/zip.js';

let lone = 0;
/** The files an output was made from, as a key ('3,5'); an output that does not say is its own. */
const keyOf = (o) => (o.src && o.src.length ? [...o.src].sort((a, b) => a - b).join(',') : `?${++lone}`);

/** The head: Select all and Download selected follow the picks; the rows follow them too (no redraw, so focus stays). */
function paintPicks(ui, outputs) {
  const n = outputs.filter((o) => o.picked).length, many = outputs.length > 1;
  ui.pickBox.hidden = !many;
  ui.pickAll.checked = many && n === outputs.length;
  ui.pickAll.indeterminate = n > 0 && n < outputs.length;
  ui.zipSel.hidden = !many || !n;
  ui.zipSel.textContent = n === 1 ? tr('convert.tool.dl_sel_one') : tr('convert.tool.zip_sel', { n });
  [...ui.outList.children].forEach((li, i) => li.classList.toggle('cv-selected', !!(outputs[i] && outputs[i].picked)));
}

export function drawResults(ui, outputs, onPick) {
  ui.results.hidden = !outputs.length;
  ui.zip.hidden = outputs.length < 2;
  const many = outputs.length > 1;
  ui.outList.classList.toggle('cv-picks', many);
  ui.outList.replaceChildren(...outputs.map((o) => {
    const box = many ? h('input', { type: 'checkbox', class: 'cv-out-check', checked: !!o.picked, 'aria-label': tr('convert.row.select', { name: o.name }) }) : null;
    if (box) box.addEventListener('change', () => onPick(o, box.checked));
    return h('li', { class: 'cv-out-item' }, box,
      h('span', { class: 'cv-file-name', text: o.name }),
      h('span', { class: 'cv-file-meta', text: fmtSize(o.blob.size) + (o.mid ? ' · ' + tr('convert.tool.in_between') : '') }),
      h('a', { class: 'cv-btn cv-small cv-primary', href: o.url, download: o.name }, tr('ui.download')));
  }));
  paintPicks(ui, outputs);
}

export function installOutputs(Tool) {
  Object.assign(Tool.prototype, {
    clearOutputs() {
      for (const o of this.outputs) URL.revokeObjectURL(o.url);
      this.outputs = [];
      this.ui.outList.replaceChildren();
      this.ui.results.hidden = true;
      if (this.side) this.side.paint();
    },
    /** keep: add to the list (a run of some files), replacing what was made from the same files; else start it again. */
    addOutputs(list, keep = false) {
      if (!keep) this.clearOutputs();
      const fresh = new Set(list.map(keyOf)), stay = this.outputs.filter((o) => !fresh.has(keyOf(o)));
      for (const o of this.outputs) if (!stay.includes(o)) URL.revokeObjectURL(o.url);
      const taken = new Set(stay.map((o) => o.name));
      this.outputs = [...stay, ...list.map((o) => ({ name: uniqueName(o.name, taken), blob: o.blob, url: URL.createObjectURL(o.blob), src: o.src || [], ...(o.mid ? { mid: true } : {}) }))];
    },
    renderResults() { drawResults(this.ui, this.outputs, (o, on) => this.pickOut(o, on)); if (this.side) this.side.paint(); },
    /** Picks one result (or every one, o null) for Download selected. */
    pickOut(o, on) {
      for (const x of o ? [o] : this.outputs) x.picked = !!on;
      // the rows are not drawn again: the Convert dialog's Save and Open in… stay on them (shared/convert/results.js)
      this.ui.outList.querySelectorAll('.cv-out-check').forEach((b, i) => { if (this.outputs[i]) b.checked = !!this.outputs[i].picked; });
      paintPicks(this.ui, this.outputs);
    },
    picked() { return this.outputs.filter((o) => o.picked); },
    async zipAll(list = this.outputs) {
      if (!list.length) return;
      this.setStatus(tr('convert.tool.zipping'));
      const z = await writeZip(list.map((o) => ({ path: o.name, data: o.blob })));
      saveBlob(z, 'slop-convert.zip');
      this.setStatus(tr('convert.tool.zip_ready'));
    },
    /** Download selected: one file as itself, several as one zip. */
    zipPicked() {
      const p = this.picked();
      if (p.length === 1) { saveBlob(p[0].blob, p[0].name); return Promise.resolve(); }
      return this.zipAll(p);
    },
  });
}

export function wireOutputs(tool) {
  const ui = tool.ui;
  ui.zip.addEventListener('click', () => tool.zipAll());
  ui.zipSel.addEventListener('click', () => tool.zipPicked());
  ui.pickAll.addEventListener('change', () => tool.pickOut(null, ui.pickAll.checked));
}
