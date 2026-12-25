/* Slop Wheel: the panel's own controls, made once and kept (the panel moves the same nodes between its sections when the
 * tool changes, so an id, a listener or the caret in the list never goes away). Each one writes the state as it changes
 * (the list a moment after the last key, so typing stays quick), and paint(s) puts the state back into them, except into
 * the one being typed in. WH.parts.get() → the controls by name, paint(s), labels() (the words again, a language change). */
(function (g) {
  'use strict';
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const S = () => g.WH.state;
  let P = null, textTimer = 0, dirty = false;   // dirty: typed in the list and not yet in the state
  const keyed = [];   // the label nodes, each with the key of its words
  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const k in attrs) if (attrs[k] != null && attrs[k] !== false) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    n.append(...kids);
    return n;
  }
  const field = (lab, control, note) => {
    const l = el('label', { class: 'sf-field' }, el('span', { class: 'sf-lab' }), control);
    l.firstChild.dataset.key = lab; keyed.push(l.firstChild);
    if (note) l.append(note);
    return l;
  };
  const check = (id, lab) => { const box = el('input', { type: 'checkbox', id }); const l = el('label', { class: 'wh-check' }, box, el('span')); l.lastChild.dataset.key = lab; keyed.push(l.lastChild); return { box, row: l }; };
  const numberIn = (id, min, max) => el('input', { type: 'number', id, min, max, step: '1', inputmode: 'numeric' });
  const SIDES = [4, 6, 8, 10, 12, 20, 100];

  function build() {
    P = {};
    P.title = el('input', { type: 'text', id: 'wh-title', maxlength: '80', autocomplete: 'off', 'data-key-ph': 'wheel.panel.title_ph' });
    P.text = el('textarea', { id: 'wh-entries', rows: '10', spellcheck: 'false', autocomplete: 'off', 'aria-describedby': 'wh-entries-hint wh-count', 'data-key-ph': 'wheel.panel.entries_ph' });
    P.hint = el('p', { class: 'sf-note', id: 'wh-entries-hint' });
    P.count = el('p', { class: 'wh-count', id: 'wh-count', 'aria-live': 'polite' });
    P.tools = el('div', { class: 'wh-list-tools' },
      el('button', { type: 'button', class: 'sui-btn', id: 'wh-examples', 'aria-haspopup': 'menu' }), el('button', { type: 'button', class: 'sui-btn', id: 'wh-shuffle' }),
      el('button', { type: 'button', class: 'sui-btn', id: 'wh-sort' }), el('button', { type: 'button', class: 'sui-btn', id: 'wh-clear' }));
    P.titleField = field('wheel.panel.title', P.title);
    P.textField = field('wheel.panel.entries', P.text);
    P.secs = el('input', { type: 'range', id: 'wh-secs', min: '1', max: '20', step: '1' });
    P.secsOut = el('output', { for: 'wh-secs', id: 'wh-secs-out', class: 'wh-out' });
    P.secsField = field('wheel.panel.seconds', P.secs, P.secsOut);
    P.auto = check('wh-auto-remove', 'wheel.panel.auto_remove');
    P.sound = check('wh-sound', 'wheel.panel.sound');
    P.motion = el('p', { class: 'sf-note', id: 'wh-motion-note' });
    P.mode = el('div', { class: 'sf-seg', role: 'group', id: 'wh-team-mode' },
      el('button', { type: 'button', class: 'sui-btn', 'data-mode': 'teams', 'aria-pressed': 'true' }), el('button', { type: 'button', class: 'sui-btn', 'data-mode': 'size', 'aria-pressed': 'false' }));
    P.teamN = numberIn('wh-team-n', 1, 100);
    P.teamField = field('wheel.panel.teams_n', P.teamN);
    P.plan = el('p', { class: 'sf-note', id: 'wh-teams-plan', 'aria-live': 'polite' });
    P.coins = numberIn('wh-coins-n', 1, 10);
    P.coinsField = field('wheel.panel.coins', P.coins);
    P.diceN = numberIn('wh-dice-n', 1, 20);
    P.sides = el('select', { id: 'wh-dice-sides' }, ...SIDES.map((n) => el('option', { value: String(n) }, 'd' + n)));   // i18n-ignore: dice notation
    P.plus = numberIn('wh-dice-plus', -100, 100);
    P.diceFields = [field('wheel.panel.dice_n', P.diceN), field('wheel.panel.dice_sides', P.sides), field('wheel.panel.dice_plus', P.plus)];
    P.min = el('input', { type: 'number', id: 'wh-min', step: '1', inputmode: 'numeric' });
    P.max = el('input', { type: 'number', id: 'wh-max', step: '1', inputmode: 'numeric' });
    P.numN = numberIn('wh-num-n', 1, 500);
    P.unique = check('wh-unique', 'wheel.panel.unique');
    P.sorted = check('wh-sorted', 'wheel.panel.sort_nums');
    P.rangeFields = [el('div', { class: 'wh-pair' }, field('wheel.panel.min', P.min), field('wheel.panel.max', P.max)), field('wheel.panel.num_n', P.numN)];
    wire();
    labels();
    return P;
  }
  function wire() {
    P.text.addEventListener('input', () => { dirty = true; clearTimeout(textTimer); textTimer = setTimeout(flush, 120); });
    P.text.addEventListener('blur', flush);
    P.title.addEventListener('input', () => S().set({ title: P.title.value }));
    P.secs.addEventListener('input', () => S().set({ seconds: P.secs.value }));
    P.auto.box.addEventListener('change', () => S().set({ removeWinner: P.auto.box.checked }));
    P.sound.box.addEventListener('change', () => S().set({ sound: P.sound.box.checked }));
    P.mode.addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (b) S().set({ teamMode: b.dataset.mode }); });
    P.teamN.addEventListener('change', () => S().set(S().get().teamMode === 'size' ? { size: P.teamN.value } : { teams: P.teamN.value }));
    P.coins.addEventListener('change', () => S().set({ coins: P.coins.value }));
    const dice = () => S().set({ dice: { count: P.diceN.value, sides: P.sides.value, plus: P.plus.value } });
    for (const x of [P.diceN, P.sides, P.plus]) x.addEventListener('change', dice);
    const range = () => S().set({ range: { min: P.min.value, max: P.max.value, count: P.numN.value, unique: P.unique.box.checked, sorted: P.sorted.box.checked } });
    for (const x of [P.min, P.max, P.numN, P.unique.box, P.sorted.box]) x.addEventListener('change', range);
  }
  /** What was typed in the list, into the state now (a spin, teams or a link read the state, never a list half typed). */
  function flush() {
    clearTimeout(textTimer);
    if (!dirty) return;
    dirty = false;
    if (P.text.value !== S().get().text) S().set({ text: P.text.value });
  }
  /** The words of every control (again on a language change). */
  function labels() {
    for (const n of keyed) n.textContent = t(n.dataset.key);
    for (const n of [P.title, P.text]) n.placeholder = t(n.dataset.keyPh);
    P.hint.textContent = t('wheel.panel.entries_hint');
    const [ex, sh, so, cl] = P.tools.children;
    ex.textContent = t('wheel.panel.examples'); sh.textContent = t('wheel.panel.shuffle'); so.textContent = t('wheel.panel.sort'); cl.textContent = t('wheel.panel.clear');
    P.mode.children[0].textContent = t('wheel.panel.mode_teams'); P.mode.children[1].textContent = t('wheel.panel.mode_size');
    P.mode.setAttribute('aria-label', t('wheel.panel.mode'));
  }
  function paint(s) {
    const a = document.activeElement, set = (n, v) => { if (a !== n) n.value = String(v); };
    set(P.title, s.title);
    if (!dirty && P.text.value !== s.text) {   // a change from elsewhere (a removed winner, Sort, Undo): shown even while the caret is in it
      const at = Math.min(P.text.selectionStart || 0, s.text.length);
      P.text.value = s.text;
      if (a === P.text) P.text.setSelectionRange(at, at);
    }
    set(P.secs, s.seconds);
    P.secsOut.textContent = t('wheel.panel.seconds_n', { n: s.seconds });
    P.auto.box.checked = s.removeWinner; P.sound.box.checked = s.sound;
    P.motion.textContent = g.WH.wheel.reduced() ? t('wheel.panel.reduced') : '';
    for (const b of P.mode.children) b.setAttribute('aria-pressed', String(b.dataset.mode === s.teamMode));
    P.teamField.firstChild.textContent = t(s.teamMode === 'size' ? 'wheel.panel.size_n' : 'wheel.panel.teams_n');
    P.teamN.min = s.teamMode === 'size' ? '1' : '2'; P.teamN.max = s.teamMode === 'size' ? '100' : '50';
    set(P.teamN, s.teamMode === 'size' ? s.size : s.teams);
    set(P.coins, s.coins);
    set(P.diceN, s.dice.count); set(P.plus, s.dice.plus);
    if (!P.sides.querySelector(`option[value="${s.dice.sides}"]`)) P.sides.append(el('option', { value: String(s.dice.sides) }, 'd' + s.dice.sides));   // i18n-ignore: dice notation
    P.sides.value = String(s.dice.sides);
    set(P.min, s.range.min); set(P.max, s.range.max); set(P.numN, s.range.count);
    P.unique.box.checked = s.range.unique; P.sorted.box.checked = s.range.sorted;
  }
  g.WH = g.WH || {};
  g.WH.parts = { get: () => P || build(), paint: (s) => P && paint(s), labels: () => P && labels(), flush: () => P && flush() };
})(window);
