/* Slop Unzip: the list of folders and files, drawn as a tree (role=tree, aria-multiselectable: a ticked file is
 * aria-selected) with a tick box per row. Only the rows in sight are in the page (an archive of 100 000 files scrolls as
 * fast as one of ten); the focus stays on the tree and the row in hand is its aria-activedescendant. A search shows the
 * matching files and folders flat, each with its folder. Pointer and keys: tree-keys.js. Classic script; sets
 * window.SlopUnzip.treeView.
 *   mount({ host, rows, onShow(node) })   render()   draw()   at(i) → node   index(node) → i   list() → nodes
 *   move(i, { show })   the row in hand (scrolled into sight; show: also shown in the view)   rowHeight() */
(function (g) {
  'use strict';
  const U = (g.SlopUnzip = g.SlopUnzip || {}), D = U.docs, T = U.tree, K = U.kinds, { t, size, date, el } = U.util;
  const ICONS = {
    folder: '<path d="M3 7.5h6.2l2 2H21v9.5H3z"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
    image: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/>',
    text: '<path d="M6 3h8l4 4v14H6z"/><path d="M9 11h6M9 14.5h6M9 18h4"/>',
    audio: '<path d="M9 17V6l10-2v11"/><circle cx="7" cy="17" r="2.2"/><circle cx="17" cy="15" r="2.2"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
    pdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M8.5 16.5h7M8.5 13h7"/>',
    archive: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v2m0 2v2m0 2v2"/><rect x="10.5" y="13" width="3" height="4" rx="1"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  };
  let host = null, box = null, opts = {}, nodes = [], cursor = -1, pool = [], H = 34;
  const doc = () => D.active();
  const svg = (name) => '<svg class="uz-ic uz-ic-' + name + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">' + ICONS[name] + '</svg>';

  function rowHeight() { const v = parseFloat(g.getComputedStyle(host).getPropertyValue('--uz-row')); return v > 0 ? v : 34; }
  function render() {
    const d = doc();
    H = rowHeight();
    nodes = !d ? [] : d.query ? T.find(d.root, d.query) : T.rows(d.root, d.open, { sort: d.sort, desc: d.desc });
    cursor = d && d.current ? nodes.indexOf(d.current) : -1;
    box.style.height = nodes.length * H + 'px';
    draw();
  }
  function fill(r, n, i) {
    const d = doc(), st = D.state(d, n), flat = !!d.query, icon = n.entry && n.entry.link ? 'link' : K.icon(n);
    r.id = 'uz-row-' + i; r.dataset.i = String(i);
    r.style.transform = 'translateY(' + i * H + 'px)';
    r.setAttribute('aria-level', String(flat ? 1 : n.depth + 1));
    r.setAttribute('aria-selected', String(st === 'all'));
    if (n.dir && !flat) r.setAttribute('aria-expanded', String(d.open.has(n.path))); else r.removeAttribute('aria-expanded');
    r.classList.toggle('is-current', i === cursor);
    r.classList.toggle('is-dir', n.dir);
    r.style.setProperty('--depth', String(flat ? 0 : n.depth));
    const box2 = r.firstChild;
    box2.checked = st === 'all'; box2.indeterminate = st === 'some';
    r.children[1].textContent = n.dir && !flat ? (d.open.has(n.path) ? '▾' : '▸') : '';
    r.children[2].innerHTML = svg(icon);
    const name = r.children[3];
    name.textContent = n.name;
    if (flat && n.parent && n.parent.path) name.append(el('span', { class: 'uz-where' }, ' ' + n.parent.path));
    name.title = n.path;
    r.children[4].textContent = n.dir ? t('unzip.tree.files_n', { n: n.files }) : size(n.entry && n.entry.size >= 0 ? n.entry.size : -1);
    r.children[5].textContent = date(n.time, false);
    const label = (n.dir ? t('unzip.tree.folder_label', { name: n.name, n: n.files }) : t('unzip.tree.file_label', { name: n.name, size: r.children[4].textContent }))
      + (st === 'all' ? ', ' + t('unzip.tree.ticked') : st === 'some' ? ', ' + t('unzip.tree.some_ticked') : '');
    r.setAttribute('aria-label', label);
  }
  function makeRow() {
    const r = el('div', { class: 'uz-row', role: 'treeitem' },
      el('input', { type: 'checkbox', class: 'uz-tick', tabindex: '-1', 'aria-hidden': 'true' }),
      el('span', { class: 'uz-tw', 'aria-hidden': 'true' }), el('span', { class: 'uz-icw' }), el('span', { class: 'uz-name' }),
      el('span', { class: 'uz-size' }), el('span', { class: 'uz-date' }));
    box.append(r);
    return r;
  }
  function draw() {
    if (!host) return;
    const top = host.scrollTop, view = host.clientHeight || 600;
    const first = Math.max(0, Math.floor(top / H) - 6), last = Math.min(nodes.length, Math.ceil((top + view) / H) + 6);
    while (pool.length < last - first) pool.push(makeRow());
    pool.forEach((r, k) => {
      const i = first + k;
      if (i < last) { r.hidden = false; fill(r, nodes[i], i); } else { r.hidden = true; r.removeAttribute('id'); }
    });
    if (cursor >= 0 && cursor < nodes.length) host.setAttribute('aria-activedescendant', 'uz-row-' + cursor); else host.removeAttribute('aria-activedescendant');
  }
  /** Puts row i in hand: scrolled into sight, the document's current node (and shown, with show). */
  function move(i, { show = false } = {}) {
    if (!nodes.length) return;
    cursor = Math.max(0, Math.min(nodes.length - 1, i));
    const y = cursor * H;
    if (y < host.scrollTop) host.scrollTop = y;
    else if (y + H > host.scrollTop + host.clientHeight) host.scrollTop = y + H - host.clientHeight;
    D.setCurrent(doc(), nodes[cursor]);
    draw();
    if (show && opts.onShow) opts.onShow(nodes[cursor]);
  }
  function mount(o) {
    opts = o; host = o.host; box = o.rows;
    host.addEventListener('scroll', () => g.requestAnimationFrame(draw), { passive: true });
    if (g.ResizeObserver) new g.ResizeObserver(() => draw()).observe(host);
  }
  U.treeView = { mount, render, draw, move, at: (i) => nodes[i], index: (n) => nodes.indexOf(n), list: () => nodes, cursor: () => cursor, rowHeight: () => H };
})(window);
