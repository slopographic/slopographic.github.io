/* Slop Unzip for the assistant: SlopCmd commands with arguments, loaded on demand by SlopCmd.prepare() (commands.js).
 * They use the page's own functions, so the page shows what they do: open_archive (a Slop Drive file opens as a tab),
 * list_entries and get_file_text (what is inside, and a text file's words), tick_files (by name or pattern), new_zip
 * and add_files / add_text_file (a new ZIP from Slop Drive files or typed text), remove_files, save_to_drive (the
 * ticked files or everything, into Slop Drive with the folders kept) and download_zip (the new ZIP, or the archive or
 * its ticked files as one ZIP). The state is the open tabs and the one in hand. */
(function () {
  'use strict';
  const C = window.SlopCmd, U = window.SlopUnzip;
  if (!C || !U || C.get('unzip.ai.open-archive')) return;
  const D = U.docs, A = U.actions, add = C.aiAdder('unzip');
  async function driveFiles(q) {
    const H = window.SlopHub, all = await H.list();   // intake-ok: an AI command looks a Drive file up by name or id (a lookup; the person's picker is SlopIntake.fromDrive)
    const hits = [];
    for (const one of String(q).split(',').map((s) => s.trim()).filter(Boolean)) {
      const s = one.toLowerCase(), hit = all.find((f) => f.id === one) || all.find((f) => f.name.toLowerCase() === s) || all.find((f) => f.name.toLowerCase().includes(s));
      if (!hit) throw new Error(`No Slop Drive file “${one}”`);
      const rec = await H.get(hit.id);
      hits.push(new File([rec.blob], rec.name, { type: rec.type || rec.blob.type }));
    }
    return hits;
  }
  const need = (kind) => { const d = D.active(); if (!d || (kind && d.kind !== kind)) throw new Error(kind === 'pack' ? 'No new ZIP: new_zip first' : 'No archive open: open_archive first'); return d; };
  const glob = (p) => new RegExp('^' + String(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
  const match = (d, pattern) => U.tree.filesUnder(d.root).filter((f) => glob(pattern).test(f.path) || glob(pattern).test(f.name));
  const facts = (d) => ({ tab: d.title, kind: d.kind === 'pack' ? 'new ZIP' : d.archive.label, files: d.root.files, size: d.root.size, ticked: d.ticks.size, current: d.current ? d.current.path : null });
  const ENTRY = { name: 'path', type: 'string', required: true, maxLength: 1000, description: 'a path inside the archive, as list_entries gives it' };

  C.register([
    add('open_archive', 'Open an archive', [{ name: 'file', type: 'string', required: true, maxLength: 300, description: 'Slop Drive name or id of a ZIP, RAR, 7z, TAR, GZ…' }], async (a) => {
      const [file] = await driveFiles(a.file);
      const d = await A.openArchive(file);
      return facts(d);
    }, { description: 'Open a ZIP, RAR, 7z, TAR, TAR.GZ, XZ or other archive from Slop Drive as a tab, and say what is in it.', macro: false }),
    add('list_entries', 'List the files in the archive', [{ name: 'folder', type: 'string', maxLength: 1000, description: 'only this folder (a path); everything when empty' }, { name: 'limit', type: 'number', default: 200 }], (a) => {
      const d = need(), base = a.folder ? U.tree.byPath(d.root, a.folder) : d.root;
      if (!base) throw new Error(`No folder “${a.folder}”`);
      return U.tree.filesUnder(base).slice(0, Math.max(1, a.limit || 200)).map((f) => ({ path: f.path, size: f.size, time: f.time ? new Date(f.time).toISOString() : null }));
    }, { description: 'The files in the open archive (or new ZIP), with their sizes and dates.' }),
    add('get_file_text', 'Read a text file in the archive', [ENTRY], async (a) => {
      const d = need(), n = U.tree.byPath(d.root, a.path);
      if (!n || n.dir) throw new Error(`No file “${a.path}”`);
      const b = await U.preview.bytes(d, n, { limit: 200000 });
      return { path: n.path, text: await b.text(), truncated: n.size > 200000 };
    }, { description: 'The first 200 KB of a file in the archive, as text.' }),
    add('tick_files', 'Tick files', [{ name: 'pattern', type: 'string', required: true, maxLength: 300, description: 'a path or name, * and ? as wildcards (*.jpg, Photos/*); "*" ticks all' },
      { name: 'on', type: 'boolean', default: true }], (a) => {
      const d = need(), hits = match(d, a.pattern);
      D.tick(d, hits, a.on !== false);
      return { ticked: d.ticks.size, matched: hits.length };
    }, { description: 'Tick (or untick) the files whose path or name matches, for extract, save_to_drive or download_zip.' }),
    add('new_zip', 'Start a new ZIP', [{ name: 'files', type: 'string', maxLength: 3000, description: 'Slop Drive names or ids, separated by commas (may be empty)' }, { name: 'name', type: 'string', maxLength: 200, default: 'Archive.zip' }], async (a) => {
      const files = a.files ? await driveFiles(a.files) : [];
      A.addToPack(files);
      const d = D.pack();
      if (!files.length) D.activate(d);
      d.pack.name = a.name || 'Archive.zip';
      U.panel.render();
      return facts(d);
    }, { description: 'Start a new ZIP (a tab), with Slop Drive files in it if given.', macro: false }),
    add('add_files', 'Add files to the new ZIP', [{ name: 'files', type: 'string', required: true, maxLength: 3000, description: 'Slop Drive names or ids, separated by commas' }], async (a) => {
      const n = A.addToPack(await driveFiles(a.files));
      return Object.assign({ added: n }, facts(D.pack()));
    }, { description: 'Add Slop Drive files to the new ZIP.', macro: false }),
    add('add_text_file', 'Add a text file to the new ZIP', [{ name: 'path', type: 'string', required: true, maxLength: 300, description: 'its path in the ZIP, folders with /' },
      { name: 'text', type: 'string', required: true, maxLength: 1000000 }], (a) => {
      const f = new File([a.text], a.path.split('/').pop(), { type: 'text/plain' });
      f.slopPath = a.path;
      A.addToPack([f]);
      return facts(D.pack());
    }, { description: 'Put a new text file (UTF-8) in the new ZIP, at a path with folders.' }),
    add('remove_files', 'Take files out of the new ZIP', [{ name: 'pattern', type: 'string', required: true, maxLength: 300, description: 'a path or name, * and ? as wildcards' }], (a) => {
      const d = need('pack'), n = A.remove(match(d, a.pattern));
      return { removed: n, files: d.pack.items.length };
    }, { description: 'Take the matching files out of the new ZIP (Undo brings them back).' }),
    add('save_to_drive', 'Save to Slop Drive', [{ name: 'which', type: 'enum', values: ['ticked', 'all'], default: 'all' }], async (a) => {
      const d = need(), nodes = a.which === 'ticked' && d.ticks.size ? D.ticked(d) : [d.root];
      const n = await U.save.toDrive(d, nodes);
      return n ? `Saved ${n} files to Slop Drive.` : 'Nothing was saved (cancelled or no files).';
    }, { description: 'Save the ticked files, or all of them, into a Slop Drive folder the person picks (folders kept).', macro: false }),
    add('download_zip', 'Download as a ZIP', [{ name: 'which', type: 'enum', values: ['ticked', 'all'], default: 'all' }], async (a) => {
      const d = need();
      if (d.kind === 'pack') { const b = await A.make(); return b ? `Downloaded ${d.pack.name} (${b.size} bytes).` : 'The ZIP was not made.'; }
      const n = await U.extract.zip(d, a.which === 'ticked' && d.ticks.size ? D.ticked(d) : [d.root]);
      return `Downloaded a ZIP of ${n} files.`;
    }, { description: 'Download the new ZIP, or the open archive (or its ticked files) as one ZIP (a RAR or 7z to ZIP).' }),
  ]);
  C.provide({ state: () => ({ app: 'Slop Unzip', tabs: D.all().map(facts), active: D.active() ? facts(D.active()) : null }), checkpoint: () => () => true });
})();
