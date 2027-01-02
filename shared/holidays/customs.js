// Days a Nordic wall calendar carries that are no public holidays: Lucia, the Sundays in Advent, Shrovetide, Mother's Day,
// kanelbullens dag, and the official flag days. Worked out by rule for the years the country tables cover (2024 to 2040).
// A day that is also in another list (the country's table, the Christian set, Mother's Day, the international days) has
// the same English and Swedish name there, so that it prints once. Pure; also module.exports. window.SlopCustoms:
//   days(cc, fromKey, toKey) -> [{ date, en, sv, local, approx, flag? }]    shown with the country's observances
//   flags(cc, fromKey, toKey) -> the same, flag: true                       the official flag days
//   COUNTRIES -> ['SE', 'NO', 'DK', 'FI']      local: the name in the country's own language
// Sources for the flag days (read 1 January 2027):
//   SE förordning (1982:270), as amended by SFS 2023:516; the election is on the second Sunday of September (vallagen 1:3).
//      The day of the election to the European Parliament is a flag day too; the next one is not fixed yet, so it is left out.
//   NO forskrift 21 October 1927 no. 9733 § 4, with the changes the ministry sent out on 19 October 2026, for after the
//      change of king (from 1 January 2027). The King sets the election day, so later ones are estimates.
//   DK lex.dk/officielle_flagdage_i_Danmark (the Ministry of Justice's circular)
//   FI almanakka.helsinki.fi, flag days in 2027: the official ones, and the established ones almanacs mark the same way
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../calendar/grid.js'), need('SlopAstro', './astro.js'), need('SlopDays', './days.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopCustoms = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, A, Days) {
  'use strict';
  const FIRST = 2024, LAST = 2040;
  const SUN = 0, SAT = 6;
  const on = (m, d) => (y) => D.key(y, m, d);
  const easter = (n) => (y) => D.add(A.easter(y), n);
  const nth = (m, weekday, n) => (y) => Days.nth(y, m, weekday, n);
  const from = (m, d, weekday) => (y) => { const k = D.key(y, m, d); return D.add(k, (weekday - D.weekday(k) + 7) % 7); };
  const after = (rule, n) => (y) => D.add(rule(y), n);
  const advent = (n) => (y) => D.add(from(12, 18, SUN)(y), (n - 4) * 7);   // the fourth is the Sunday of 18 to 24 December
  const every4 = (rule, year) => (y) => ((y - year) % 4 === 0 ? rule(y) : null);
  const allSaints = from(10, 31, SAT);   // in Sweden and Finland

  // [rule, English, Swedish, the country's own, { from, to: years, est: an estimate from that year on }]
  const ADVENT = { SE: ['Första advent', 'Andra advent', 'Tredje advent', 'Fjärde advent'],
    NO: ['Første søndag i advent', 'Andre søndag i advent', 'Tredje søndag i advent', 'Fjerde søndag i advent'],
    DK: ['Første søndag i advent', 'Anden søndag i advent', 'Tredje søndag i advent', 'Fjerde søndag i advent'],
    FI: ['1. adventtisunnuntai', '2. adventtisunnuntai', '3. adventtisunnuntai', '4. adventtisunnuntai'] };
  const sundays = (cc) => ADVENT[cc].map((local, i) => [advent(i + 1), `Advent ${i + 1}`, ADVENT.SE[i], local]);

  const DAYS = {
    SE: [
      [on(1, 13), "St Knut's Day", 'Tjugondag Knut'],
      [on(2, 14), "Valentine's Day", 'Alla hjärtans dag'],
      [easter(-47), 'Shrove Tuesday', 'Fettisdagen'],
      [nth(5, SUN, -1), "Mother's Day", 'Mors dag'],
      [on(10, 4), 'Cinnamon Bun Day', 'Kanelbullens dag'],
      [on(10, 31), 'Halloween', 'Halloween'],
      [after(allSaints, 1), "All Souls' Day", 'Alla själars dag'],
      [nth(11, SUN, 2), "Father's Day", 'Fars dag'],
      ...sundays('SE'),
      [on(12, 13), 'Lucia', 'Lucia'],
    ],
    NO: [
      [on(2, 6), 'Sámi National Day', 'Samernas nationaldag', 'Samefolkets dag'],
      [easter(-49), 'Shrove Sunday', 'Fastlagssöndagen', 'Fastelavn'],
      [nth(2, SUN, 2), "Mother's Day", 'Mors dag', 'Morsdag'],
      [on(2, 14), "Valentine's Day", 'Alla hjärtans dag', 'Valentinsdag'],
      [easter(-7), 'Palm Sunday', 'Palmsöndagen', 'Palmesøndag'],
      [easter(-1), 'Holy Saturday', 'Påskafton', 'Påskeaften'],
      [on(5, 8), 'Liberation Day', 'Befrielsedagen', 'Frigjøringsdagen'],
      [easter(48), 'Pentecost Eve', 'Pingstafton', 'Pinseaften'],
      [on(6, 23), "St John's Eve", 'Sankt Hans-afton', 'Sankthansaften'],
      [on(7, 29), 'Olsok', 'Olsok', 'Olsok'],
      [on(10, 31), 'Halloween', 'Halloween', 'Halloween'],
      [nth(11, SUN, 1), "All Saints' Day", 'Alla helgons dag', 'Allehelgensdag'],
      [nth(11, SUN, 2), "Father's Day", 'Fars dag', 'Farsdag'],
      ...sundays('NO'),
      [on(12, 13), 'Lucia', 'Lucia', 'Luciadagen'],
      [on(12, 24), 'Christmas Eve', 'Julafton', 'Julaften'],
      [on(12, 31), "New Year's Eve", 'Nyårsafton', 'Nyttårsaften'],
    ],
    DK: [
      [easter(-49), 'Shrove Sunday', 'Fastlagssöndagen', 'Fastelavn'],
      [on(2, 14), "Valentine's Day", 'Alla hjärtans dag', 'Valentinsdag'],
      [easter(-7), 'Palm Sunday', 'Palmsöndagen', 'Palmesøndag'],
      [on(5, 5), 'Liberation Day', 'Befrielsedagen', 'Befrielsesdagen'],
      [nth(5, SUN, 2), "Mother's Day", 'Mors dag', 'Mors dag'],
      [on(6, 5), "Father's Day", 'Fars dag', 'Fars dag'],
      [on(6, 15), "Valdemar's Day", 'Valdemarsdagen', 'Valdemarsdag'],
      [on(6, 23), "St John's Eve", 'Sankt Hans-afton', 'Sankt Hans aften'],
      [on(10, 31), 'Halloween', 'Halloween', 'Halloween'],
      [on(11, 10), "St Martin's Eve", 'Mårtensafton', 'Mortensaften'],
      ...sundays('DK'),
      [on(12, 13), 'Lucia', 'Lucia', 'Luciadag'],
    ],
    FI: [
      [on(1, 13), "St Knut's Day", 'Tjugondag Knut', 'Nuutinpäivä'],
      [on(2, 6), 'Sámi National Day', 'Samernas nationaldag', 'Saamelaisten kansallispäivä'],
      [on(2, 14), "Valentine's Day", 'Alla hjärtans dag', 'Ystävänpäivä'],
      [easter(-49), 'Shrove Sunday', 'Fastlagssöndagen', 'Laskiaissunnuntai'],
      [easter(-47), 'Shrove Tuesday', 'Fettisdagen', 'Laskiaistiistai'],
      [easter(-7), 'Palm Sunday', 'Palmsöndagen', 'Palmusunnuntai'],
      [on(4, 30), 'Walpurgis Night', 'Valborgsmässoafton', 'Vappuaatto'],
      ...sundays('FI'),
      [on(12, 13), 'Lucia', 'Lucia', 'Lucian päivä'],
      [on(12, 31), "New Year's Eve", 'Nyårsafton', 'Uudenvuodenaatto'],
    ],
  };

  const FLAGS = {
    SE: [
      [on(1, 1), "New Year's Day", 'Nyårsdagen'],
      [on(1, 28), "The King's name day", 'Kungens namnsdag'],
      [on(3, 12), "The Crown Princess's name day", 'Kronprinsessans namnsdag'],
      [easter(0), 'Easter Sunday', 'Påskdagen'],
      [on(4, 30), "The King's birthday", 'Kungens födelsedag'],
      [on(5, 1), 'May Day', 'Första maj'],
      [easter(49), 'Pentecost', 'Pingstdagen'],
      [on(5, 29), "Veterans' Day", 'Veterandagen'],
      [on(6, 6), 'National Day', 'Nationaldagen'],
      [from(6, 20, SAT), 'Midsummer Day', 'Midsommardagen'],
      [on(7, 14), "The Crown Princess's birthday", 'Kronprinsessans födelsedag'],
      [on(8, 8), "The Queen's name day", 'Drottningens namnsdag'],
      [every4(nth(9, SUN, 2), 2026), 'Election day', 'Valdagen'],
      [on(10, 24), 'United Nations Day', 'FN-dagen'],
      [on(11, 6), 'Gustavus Adolphus Day', 'Gustav Adolfsdagen'],
      [on(12, 10), 'Nobel Day', 'Nobeldagen'],
      [on(12, 23), "The Queen's birthday", 'Drottningens födelsedag'],
      [on(12, 25), 'Christmas Day', 'Juldagen'],
    ],
    NO: [
      [on(1, 1), "New Year's Day", 'Nyårsdagen', 'Første nyttårsdag'],
      [on(1, 21), "Princess Ingrid Alexandra's birthday", 'Prinsessan Ingrid Alexandras födelsedag', 'Prinsesse Ingrid Alexandras fødselsdag', { to: 2026 }],
      [on(1, 21), "Crown Princess Ingrid Alexandra's birthday", 'Kronprinsessan Ingrid Alexandras födelsedag', 'Kronprinsesse Ingrid Alexandras fødselsdag', { from: 2027 }],
      [on(2, 6), 'Sámi National Day', 'Samernas nationaldag', 'Samefolkets dag'],
      [on(2, 21), "King Harald's birthday", 'Kung Haralds födelsedag', 'Kong Haralds fødselsdag', { to: 2026 }],
      [easter(0), 'Easter Sunday', 'Påskdagen', 'Første påskedag'],
      [on(5, 1), 'Labor Day', 'Första maj', 'Arbeidernes dag'],
      [on(5, 8), 'Liberation Day', 'Befrielsedagen', 'Frigjøringsdagen'],
      [on(5, 17), 'Constitution Day', 'Norges nationaldag', 'Grunnlovsdag'],
      [easter(49), 'Pentecost', 'Pingstdagen', 'Første pinsedag'],
      [on(6, 7), 'Dissolution of the union, 1905', 'Unionsupplösningen 1905', 'Unionsoppløsningen 1905'],
      [on(7, 4), "Queen Sonja's birthday", 'Drottning Sonjas födelsedag', 'Dronning Sonjas fødselsdag'],
      [on(7, 20), "Crown Prince Haakon's birthday", 'Kronprins Haakons födelsedag', 'Kronprins Haakons fødselsdag', { to: 2026 }],
      [on(7, 20), "King Haakon's birthday", 'Kung Haakons födelsedag', 'Kong Haakons fødselsdag', { from: 2027 }],
      [on(7, 29), 'Olsok', 'Olsok', 'Olsok'],
      [on(8, 19), "Crown Princess Mette-Marit's birthday", 'Kronprinsessan Mette-Marits födelsedag', 'Kronprinsesse Mette-Marits fødselsdag', { to: 2026 }],
      [on(8, 19), "Queen Mette-Marit's birthday", 'Drottning Mette-Marits födelsedag', 'Dronning Mette-Marits fødselsdag', { from: 2027 }],
      [every4(nth(9, 1, 2), 2025), 'Election day', 'Valdagen', 'Stortingsvalg', { est: 2029 }],
      [on(12, 25), 'Christmas Day', 'Juldagen', 'Første juledag'],
    ],
    DK: [
      [on(1, 1), "New Year's Day", 'Nyårsdagen', 'Nytårsdag'],
      [on(2, 5), "Queen Mary's birthday", 'Drottning Marys födelsedag', 'Dronning Marys fødselsdag'],
      [on(2, 6), "Princess Marie's birthday", 'Prinsessan Maries födelsedag', 'Prinsesse Maries fødselsdag'],
      [easter(-2), 'Good Friday', 'Långfredagen', 'Langfredag'],
      [easter(0), 'Easter Sunday', 'Påskdagen', 'Påskedag'],
      [on(4, 9), 'Occupation of Denmark, 1940', 'Ockupationen av Danmark 1940', 'Besættelsesdagen'],
      [on(4, 16), "Queen Margrethe's birthday", 'Drottning Margrethes födelsedag', 'Dronning Margrethes fødselsdag'],
      [on(4, 21), "Princess Isabella's birthday", 'Prinsessan Isabellas födelsedag', 'Prinsesse Isabellas fødselsdag', { from: 2025 }],
      [on(4, 29), "Princess Benedikte's birthday", 'Prinsessan Benediktes födelsedag', 'Prinsesse Benediktes fødselsdag'],
      [easter(39), 'Ascension Day', 'Kristi himmelsfärdsdag', 'Kristi himmelfartsdag'],
      [on(5, 5), 'Liberation Day', 'Befrielsedagen', 'Befrielsesdagen'],
      [easter(49), 'Pentecost', 'Pingstdagen', 'Pinsedag'],
      [on(5, 26), "King Frederik's birthday", 'Kung Frederiks födelsedag', 'Kong Frederiks fødselsdag'],
      [on(6, 5), 'Constitution Day', 'Danmarks grundlagsdag', 'Grundlovsdag'],
      [on(6, 7), "Prince Joachim's birthday", 'Prins Joachims födelsedag', 'Prins Joachims fødselsdag'],
      [on(6, 15), "Valdemar's Day", 'Valdemarsdagen', 'Valdemarsdag'],
      [on(6, 21), 'National Day of Greenland', 'Grönlands nationaldag', 'Grønlands nationaldag'],
      [on(7, 29), 'National Day of the Faroe Islands', 'Färöarnas nationaldag', 'Færøernes nationale festdag'],
      [on(9, 5), "Denmark's Deployed Personnel", 'Danmarks utsända', 'Danmarks udsendte'],
      [on(10, 15), "Crown Prince Christian's birthday", 'Kronprins Christians födelsedag', 'Kronprins Christians fødselsdag'],
      [on(12, 25), 'Christmas Day', 'Juldagen', 'Juledag'],
    ],
    FI: [
      [on(2, 5), 'Runeberg Day', 'Runebergsdagen', 'Runebergin päivä'],
      [on(2, 28), 'Kalevala Day, Finnish Culture Day', 'Kalevaladagen, den finska kulturens dag', 'Kalevalan päivä, suomalaisen kulttuurin päivä'],
      [on(3, 19), 'Minna Canth Day, Day of Equality', 'Minna Canth-dagen, jämställdhetsdagen', 'Minna Canthin päivä, tasa-arvon päivä'],
      [on(4, 9), 'Mikael Agricola Day, Day of the Finnish Language', 'Mikael Agricola-dagen, finska språkets dag', 'Mikael Agricolan päivä, suomen kielen päivä'],
      [every4(nth(4, SUN, 3), 2027), 'Parliamentary election', 'Riksdagsval', 'Eduskuntavaalit'],
      [on(4, 27), "National War Veterans' Day", 'Nationella veterandagen', 'Kansallinen veteraanipäivä'],
      [on(5, 1), 'May Day', 'Första maj', 'Vappu'],
      [on(5, 9), 'Europe Day', 'Europadagen', 'Eurooppa-päivä'],
      [nth(5, SUN, 2), "Mother's Day", 'Mors dag', 'Äitienpäivä'],
      [on(5, 12), 'J. V. Snellman Day, Day of Finnish Heritage', 'Snellmansdagen, finskhetens dag', 'J.V. Snellmanin päivä, suomalaisuuden päivä'],
      [nth(5, SUN, 3), 'Remembrance Day', 'De stupades dag', 'Kaatuneitten muistopäivä'],
      [on(6, 4), 'Defence Forces Flag Day', 'Dagen för försvarets fanfest', 'Puolustusvoimain lippujuhlan päivä'],
      [from(6, 20, SAT), 'Midsummer Day', 'Midsommardagen', 'Juhannuspäivä'],
      [on(7, 6), 'Eino Leino Day, Day of Summer and Poetry', 'Eino Leino-dagen, diktens och sommarens dag', 'Eino Leinon päivä, runon ja suven päivä'],
      [nth(8, SAT, -1), "Finland's Nature Day", 'Finska naturens dag', 'Suomen luonnon päivä'],
      [on(10, 1), 'Miina Sillanpää Day, Day of Civic Participation', 'Miina Sillanpää-dagen, medborgarinflytandets dag', 'Miina Sillanpään ja kansalaisvaikuttamisen päivä'],
      [on(10, 10), 'Aleksis Kivi Day, Day of Finnish Literature', 'Aleksis Kivi-dagen, den finska litteraturens dag', 'Aleksis Kiven päivä, suomalaisen kirjallisuuden päivä'],
      [on(10, 24), 'United Nations Day', 'FN-dagen', 'YK:n päivä'],
      [on(11, 6), 'Finnish Swedish Heritage Day, svenska dagen', 'Svenska dagen, Gustav Adolfsdagen', 'Ruotsalaisuuden päivä, Kustaa Aadolfin päivä'],
      [nth(11, SUN, 2), "Father's Day", 'Fars dag', 'Isänpäivä'],
      [on(11, 20), "Day of Children's Rights", 'Barnkonventionens dag', 'Lapsen oikeuksien päivä'],
      [on(12, 6), 'Independence Day', 'Självständighetsdagen', 'Itsenäisyyspäivä'],
      [on(12, 8), 'Jean Sibelius Day, Day of Finnish Music', 'Sibeliusdagen, den finländska musikens dag', 'Jean Sibeliuksen päivä, suomalaisen musiikin päivä'],
    ],
  };

  function rows(list, start, end, flag) {
    const out = [];
    for (let y = Math.max(FIRST, D.parts(start).y); y <= Math.min(LAST, D.parts(end).y); y++) {
      for (const [rule, en, sv, local, when = {}] of list || []) {
        const date = rule(y);
        if (!date || date < start || date > end || y < (when.from || FIRST) || y > (when.to || LAST)) continue;
        out.push(Object.assign({ date, en, sv, local: local || sv, approx: !!when.est && y >= when.est }, flag ? { flag } : {}));
      }
    }
    return out;
  }
  const flags = (cc, start, end) => rows(FLAGS[cc], start, end, true);
  /** Finland's almanacs print its flag days whether or not one asks for flags. */
  const days = (cc, start, end) => rows(DAYS[cc], start, end).concat(cc === 'FI' ? flags(cc, start, end) : []);

  return { days, flags, COUNTRIES: Object.keys(FLAGS) };
});
