/* Slop Wheel: the other pickers, each drawn in its tab of the view with the result large and said to screen readers (the
 * live line under it), and kept in the history. Every draw is from core/random.js (the browser's secure generator).
 *   coin()     the panel's number of coins: heads or tails each, and the count of each this visit
 *   dice()     N dice with S sides plus a number: each die (a six shows its pips) and the total
 *   number()   numbers from min to max, both included: N of them, no repeats when chosen, sorted when chosen
 * WH.tools.run(tool) runs one by name (teams: js/teams.js); last(tool) is the latest result's text (Copy result), and
 * paint() draws the tabs again after a language change. A thrown Error says what is wrong in plain words. */
(function (g) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const S = () => g.WH.state.get();
  const num = (n) => (g.SlopI18n ? g.SlopI18n.num(n) : String(n));
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const R = () => g.WH.rng();
  const results = {}, tally = { heads: 0, tails: 0 };
  const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };

  /** Replays the show-in animation on a result box (none with reduced motion: the CSS leaves it out). */
  function bump(box) { void box.offsetWidth; box.classList.add('is-new'); }
  function say(tool, text) { $('wh-live-' + tool).textContent = text; }

  function coin() {
    const n = S().coins, flips = R().coins(n);
    for (const f of flips) tally[f]++;
    results.coin = { flips };
    paintCoin();
    bump($('wh-coin-out'));
    const h = flips.filter((f) => f === 'heads').length, words = flips.map((f) => t('wheel.coin.' + f));
    const text = n === 1 ? words[0] : t('wheel.coin.many', { list: words.join(', '), heads: h, tails: n - h });
    say('coin', text); g.WH.history.add('coin', text);
    return text;
  }
  function paintCoin() {
    const r = results.coin, box = $('wh-coin-out');
    box.classList.remove('is-new');   // a redraw (a setting changed) does not play the new result's pop again
    box.replaceChildren(...(r ? r.flips : ['heads']).map((f) => {
      const c = el('div', 'wh-coin' + (r ? ' is-' + f : ' is-idle'));
      c.append(el('span', 'wh-coin-face', r ? t('wheel.coin.' + f) : t('wheel.coin.ready')));
      return c;
    }));
    $('wh-coin-tally').textContent = tally.heads + tally.tails ? t('wheel.coin.tally', { heads: tally.heads, tails: tally.tails }) : '';
  }

  function dice() {
    const d = S().dice, rolls = R().dice(d.count, d.sides), sum = rolls.reduce((a, b) => a + b, 0), total = sum + d.plus;
    results.dice = { rolls, sides: d.sides, plus: d.plus, total };
    paintDice();
    bump($('wh-dice-out'));
    const what = `${d.count}d${d.sides}${d.plus ? (d.plus > 0 ? '+' : '') + d.plus : ''}`;   // i18n-ignore: dice notation
    const text = rolls.length === 1 && !d.plus ? t('wheel.dice.one', { what, n: rolls[0] }) : t('wheel.dice.sum', { what, rolls: rolls.join(' + ') + (d.plus ? (d.plus > 0 ? ' + ' : ' − ') + Math.abs(d.plus) : ''), total });
    say('dice', text); g.WH.history.add('dice', text);
    return text;
  }
  function die(value, sides) {
    const b = el('div', 'wh-die');
    if (sides === 6 && value) {
      b.classList.add('is-pips');
      for (let i = 1; i <= 9; i++) b.append(el('span', PIPS[value].includes(i) ? 'wh-pip' : 'wh-pip is-off'));
    } else {
      b.append(el('span', 'wh-die-n', value ? num(value) : '?'));
      b.append(el('span', 'wh-die-s', 'd' + sides));   // i18n-ignore: dice notation
    }
    b.setAttribute('role', 'img');
    b.setAttribute('aria-label', value ? t('wheel.dice.die', { n: value, sides }) : t('wheel.dice.ready'));
    return b;
  }
  function paintDice() {
    const r = results.dice, d = S().dice;
    $('wh-dice-out').classList.remove('is-new');
    $('wh-dice-out').replaceChildren(...(r ? r.rolls.map((v) => die(v, r.sides)) : Array.from({ length: Math.min(d.count, 6) }, () => die(0, d.sides))));
    $('wh-dice-total').textContent = r ? t('wheel.dice.total', { total: num(r.total) }) : '';
  }

  function number() {
    const r = S().range;
    let list;
    try { list = R().numbers(r.min, r.max, r.count, { unique: r.unique }); } catch (e) {
      if (e.code === 'too_few') throw new Error(t('wheel.num.too_few', { n: num(e.n), min: num(Math.min(r.min, r.max)), max: num(Math.max(r.min, r.max)) }));
      throw new Error(t('wheel.num.empty'));
    }
    if (r.sorted) list.sort((a, b) => a - b);
    results.number = { list };
    paintNumber();
    bump($('wh-num-out'));
    const text = list.map(num).join(', ');
    say('number', t('wheel.num.said', { list: text }));
    g.WH.history.add('number', text);
    return text;
  }
  function paintNumber() {
    const r = results.number, box = $('wh-num-out');
    box.classList.remove('is-new');
    box.classList.toggle('is-many', !!r && r.list.length > 1);
    box.replaceChildren(...(r ? r.list : [null]).map((v) => el('span', 'wh-num' + (v == null ? ' is-idle' : ''), v == null ? '?' : num(v))));
  }

  const RUN = { coin, dice, number };
  function run(tool) {
    if (tool === 'teams') return g.WH.teams.make();
    if (tool === 'wheel') return g.WH.wheel.spin();
    return RUN[tool]();
  }
  /** The latest result of a tool as text, for Copy result ('' before the first). */
  function last(tool) {
    const r = results[tool];
    if (tool === 'teams') return g.WH.teams.text();
    if (!r) return '';
    if (tool === 'coin') return r.flips.map((f) => t('wheel.coin.' + f)).join(', ');
    if (tool === 'dice') return r.rolls.join(' + ') + (r.plus ? (r.plus > 0 ? ' + ' : ' − ') + Math.abs(r.plus) : '') + ' = ' + r.total;
    return r.list.join(', ');
  }
  const paint = () => { paintCoin(); paintDice(); paintNumber(); };
  g.WH = g.WH || {};
  g.WH.tools = { run, coin, dice, number, last, paint, has: (tool) => (tool === 'teams' ? !!g.WH.teams.text() : !!results[tool]) };
})(window);
