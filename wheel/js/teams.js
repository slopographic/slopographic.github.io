/* Slop Wheel: the team generator. The entries (the same list as the wheel; weights do not count here, and a line left
 * out with *0 stays out) are shuffled with the secure generator and dealt into teams, so team sizes differ by one at
 * most: either a number of teams, or a number of people per team (the panel's choice). Each team is a card with its
 * members; Copy result gives "Team 1: Anna, Ben" lines. WH.teams.make(), text(), paint(). */
(function (g) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (g.SlopI18n ? g.SlopI18n.t(k, v) : k);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  let made = null;   // [[label]]

  function make() {
    if (g.WH.parts) g.WH.parts.flush();
    const s = g.WH.state.get(), people = g.WH.state.parsed().entries.map((e) => e.label);
    if (people.length < 2) throw new Error(t('wheel.teams.need'));
    const opt = s.teamMode === 'size' ? { size: s.size } : { teams: s.teams };
    if (s.teamMode !== 'size' && s.teams > people.length) throw new Error(t('wheel.teams.too_many', { teams: s.teams, n: people.length }));
    made = g.WH.rng().teams(people, opt);
    paint();
    const box = $('wh-teams-out');
    void box.offsetWidth; box.classList.add('is-new');
    const text = made.map((m, i) => `${t('wheel.teams.name', { n: i + 1 })}: ${m.join(', ')}`).join(' · ');
    $('wh-live-teams').textContent = t('wheel.teams.said', { n: made.length });
    g.WH.history.add('teams', text, s.title);
    return text;
  }
  const text = () => (made ? made.map((m, i) => `${t('wheel.teams.name', { n: i + 1 })}: ${m.join(', ')}`).join('\n') : '');
  function paint() {
    const box = $('wh-teams-out'), n = g.WH.state.parsed().entries.length, s = g.WH.state.get();
    const k = g.SlopWheel.random.teamCount(n, s.teamMode === 'size' ? { size: s.size } : { teams: s.teams });
    const low = Math.floor(n / k), high = Math.ceil(n / k);
    g.WH.parts.get().plan.textContent = n < 2 ? t('wheel.teams.need') : t(low === high ? 'wheel.teams.plan_even' : 'wheel.teams.plan', { n, teams: k, low, high });
    box.classList.remove('is-new');   // a redraw (a setting changed) does not play the new result's pop again
    if (!made) { box.replaceChildren(); return; }
    box.replaceChildren(...made.map((m, i) => {
      const card = el('section', 'wh-team');
      const h = el('h3', 'wh-team-h', t('wheel.teams.name', { n: i + 1 }));
      h.append(el('span', 'wh-team-n', t('wheel.teams.count', { n: m.length })));
      const ul = el('ul', 'wh-team-list');
      ul.append(...m.map((x) => el('li', null, x)));
      card.append(h, ul);
      return card;
    }));
  }
  g.WH = g.WH || {};
  g.WH.teams = { make, text, paint, made: () => made };
})(window);
