// Religious and traditional calendars, each its own opt-in set, apart from any country's public holidays. Christian dates
// follow the computus, Jewish, Islamic, Chinese and Persian ones the device's Intl calendars (calendars.js); Hindu,
// Buddhist and Sikh dates come from the country tables (vendor/holidays: India and Thailand), which follow the local
// authorities. Names are English and Swedish. Pure; also module.exports. window.SlopFaiths:
//   SETS -> [{ id, en, sv, packs? }]      packs: country tables the set needs
//   items(id, fromKey, toKey, packs) -> [{ date, en, sv, approx, table? }]   packs: { IN: rows, TH: rows } (SlopHolidays.rows)
//       table: the day's name in the country table it came from
(function (root, factory) {
  const need = (global, file) => root[global] || (typeof require === 'function' ? require(file) : null);
  const api = factory(need('SlopDates', '../calendar/grid.js'), need('SlopAstro', './astro.js'), need('SlopCalendars', './calendars.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SlopFaiths = api;
})(typeof window !== 'undefined' ? window : globalThis, function (D, A, C) {
  'use strict';
  const SETS = [
    { id: 'christian', en: 'Christian (Western)', sv: 'Kristna (västkyrkan)' },
    { id: 'catholic', en: 'Catholic feasts', sv: 'Katolska högtider' },
    { id: 'orthodox', en: 'Orthodox (Julian dates)', sv: 'Ortodoxa (juliansk kalender)' },
    { id: 'jewish', en: 'Jewish', sv: 'Judiska' },
    { id: 'islamic', en: 'Islamic', sv: 'Islamiska' },
    { id: 'hindu', en: 'Hindu', sv: 'Hinduiska', packs: ['IN'] },
    { id: 'buddhist', en: 'Buddhist (Theravada)', sv: 'Buddhistiska (theravada)', packs: ['TH'] },
    { id: 'sikh', en: 'Sikh', sv: 'Sikhiska', packs: ['IN'] },
    { id: 'chinese', en: 'Chinese traditional', sv: 'Kinesiska traditionella' },
    { id: 'persian', en: 'Persian', sv: 'Persiska' },
  ];
  const row = (date, en, sv, approx) => ({ date, en, sv, approx: !!approx });
  const years = (from, to) => { const out = []; for (let y = D.parts(from).y; y <= D.parts(to).y; y++) out.push(y); return out; };
  const md = (y, m, d) => D.key(y, m, d);

  function christian(y) {
    const e = A.easter(y), at = (n, en, sv) => row(D.add(e, n), en, sv);
    const xmas = md(y, 12, 25), advent4 = D.add(xmas, -(D.weekday(xmas) || 7));
    return [row(md(y, 1, 6), 'Epiphany', 'Trettondedag jul'), at(-46, 'Ash Wednesday', 'Askonsdagen'), at(-7, 'Palm Sunday', 'Palmsöndagen'),
      at(-3, 'Maundy Thursday', 'Skärtorsdagen'), at(-2, 'Good Friday', 'Långfredagen'), at(-1, 'Holy Saturday', 'Påskafton'), at(0, 'Easter Sunday', 'Påskdagen'),
      at(1, 'Easter Monday', 'Annandag påsk'), at(39, 'Ascension Day', 'Kristi himmelsfärdsdag'), at(49, 'Pentecost', 'Pingstdagen'),
      at(56, 'Trinity Sunday', 'Heliga trefaldighets dag'), row(md(y, 10, 31), 'Reformation Day', 'Reformationsdagen'),
      row(md(y, 11, 1), "All Saints' Day", 'Allhelgonadagen'),
      ...[1, 2, 3, 4].map((n) => row(D.add(advent4, (n - 4) * 7), `Advent ${n}`, `${['Första', 'Andra', 'Tredje', 'Fjärde'][n - 1]} advent`)),
      row(md(y, 12, 24), 'Christmas Eve', 'Julafton'), row(xmas, 'Christmas Day', 'Juldagen'), row(md(y, 12, 26), "St Stephen's Day", 'Annandag jul')];
  }
  function catholic(y) {
    const e = A.easter(y), f = (m, d, en, sv) => row(md(y, m, d), en, sv);
    return [f(1, 1, 'Mary, Mother of God', 'Guds moders högtid'), f(2, 2, 'Presentation of the Lord', 'Kyndelsmässodagen'),
      f(3, 19, 'Saint Joseph', 'Sankt Josef'), f(3, 25, 'Annunciation', 'Bebådelsedagen'), row(D.add(e, 60), 'Corpus Christi', 'Kristi lekamens fest'),
      row(D.add(e, 68), 'Sacred Heart', 'Jesu hjärtas fest'), f(6, 29, 'Saints Peter and Paul', 'Sankt Petrus och Paulus'),
      f(8, 15, 'Assumption of Mary', 'Marie upptagning'), f(9, 8, 'Nativity of Mary', 'Marie födelse'), f(11, 1, "All Saints' Day", 'Allhelgonadagen'),
      f(11, 2, "All Souls' Day", 'Alla själars dag'), f(12, 8, 'Immaculate Conception', 'Obefläckade avlelsen')];
  }
  function orthodox(y) {
    const e = A.orthodoxEaster(y), at = (n, en, sv) => row(D.add(e, n), en, sv), f = (m, d, en, sv) => row(md(y, m, d), en, sv);
    return [f(1, 7, 'Nativity of Christ', 'Kristi födelse'), f(1, 19, 'Theophany', 'Teofania'), at(-48, 'Clean Monday', 'Rena måndagen'),
      f(4, 7, 'Annunciation', 'Bebådelsen'), at(-7, 'Palm Sunday', 'Palmsöndagen'), at(-2, 'Great and Holy Friday', 'Stora fredagen'),
      at(0, 'Pascha', 'Pascha (påsk)'), at(1, 'Bright Monday', 'Ljusa måndagen'), at(39, 'Ascension', 'Himmelsfärden'), at(49, 'Pentecost', 'Pingsten'),
      f(8, 19, 'Transfiguration', 'Förklaringen'), f(8, 28, 'Dormition of the Theotokos', 'Gudsföderskans insomnande'),
      f(9, 21, 'Nativity of the Theotokos', 'Gudsföderskans födelse'), f(9, 27, 'Exaltation of the Cross', 'Korsets upphöjelse'),
      f(12, 4, 'Entry of the Theotokos', 'Gudsföderskans tempelgång')];
  }

  /** The days of a Hebrew month and day; 'Adar' means the month of Purim: Adar II in a leap year. */
  const hebrew = (from, to, month, day) => C.find('hebrew', from, to, (p) => p.d === day && (p.month === month || (month === 'Adar' && p.month === 'Adar II')));
  function jewish(from, to) {
    const out = [];
    const on = (month, day, en, sv, move) => { for (const k of hebrew(from, to, month, day)) out.push(row(move ? move(k) : k, en, sv)); };
    const shift = (rules) => (k) => D.add(k, rules[D.weekday(k)] || 0);
    on('Shevat', 15, 'Tu BiShvat', 'Tu bishvat'); on('Adar', 14, 'Purim', 'Purim');
    on('Nisan', 15, 'Passover', 'Pesach'); on('Nisan', 21, 'Passover, seventh day', 'Pesach, sjunde dagen');
    on('Nisan', 27, 'Yom HaShoah', 'Jom hashoa', shift({ 5: -1, 0: 1 }));
    on('Iyar', 5, "Yom Ha'atzmaut", 'Jom haatsmaut', shift({ 5: -1, 6: -2, 1: 1 }));
    on('Iyar', 18, 'Lag BaOmer', 'Lag baomer'); on('Sivan', 6, 'Shavuot', 'Shavuot');
    on('Av', 9, "Tisha B'Av", 'Tisha beav', shift({ 6: 1 }));
    on('Tishri', 1, 'Rosh Hashanah', 'Rosh hashana'); on('Tishri', 10, 'Yom Kippur', 'Jom kippur');
    on('Tishri', 15, 'Sukkot', 'Sukkot'); on('Tishri', 22, 'Shemini Atzeret', 'Shemini atseret'); on('Tishri', 23, 'Simchat Torah', 'Simchat tora');
    for (const k of hebrew(from, to, 'Kislev', 25)) out.push(row(k, 'Hanukkah begins', 'Chanukka börjar'), row(D.add(k, 7), 'Hanukkah, last day', 'Chanukka, sista dagen'));
    return out;
  }

  const lunar = (cal, from, to, list, approx) => list.flatMap(([m, d, en, sv]) => C.find(cal, from, to, (p) => p.m === m && p.d === d && !p.leap).map((k) => row(k, en, sv, approx)));
  const ISLAMIC = [[1, 1, 'Islamic New Year', 'Islamiskt nyår'], [1, 10, 'Ashura', 'Ashura'], [3, 12, "Prophet's Birthday (Mawlid)", 'Profetens födelsedag (mawlid)'],
    [7, 27, "Isra and Mi'raj", 'Isra och miraj'], [8, 15, "Mid-Sha'ban", 'Mitten av shaban'], [9, 1, 'Ramadan begins', 'Ramadan börjar'],
    [9, 27, 'Laylat al-Qadr', 'Laylat al-qadr'], [10, 1, 'Eid al-Fitr', 'Eid al-fitr'], [12, 9, 'Day of Arafah', 'Arafatdagen'], [12, 10, 'Eid al-Adha', 'Eid al-adha']];
  const CHINESE = [[1, 1, 'Lunar New Year', 'Kinesiska nyåret'], [1, 15, 'Lantern Festival', 'Lyktfesten'], [5, 5, 'Dragon Boat Festival', 'Drakbåtsfestivalen'],
    [7, 7, 'Qixi Festival', 'Qixifesten'], [7, 15, 'Ghost Festival', 'Spökfesten'], [8, 15, 'Mid-Autumn Festival', 'Midhöstfesten'], [9, 9, 'Double Ninth Festival', 'Dubbelnio-festen']];
  const PERSIAN = [[1, 1, 'Nowruz', 'Nowruz'], [1, 13, 'Sizdah Be-dar', 'Sizdah bedar'], [7, 10, 'Mehregan', 'Mehregan'], [9, 30, 'Yalda Night', 'Yaldanatten']];

  function chinese(from, to) {
    const out = lunar('chinese', from, to, CHINESE);
    for (const y of years(from, to)) {   // two solar terms: Qingming (the sun 15° past the March equinox) and Dongzhi
      const s = A.seasons(y);
      out.push(row(A.dateIn(s[0].time + 15.22 * 86400000, 'Asia/Shanghai'), 'Qingming Festival', 'Qingming (gravsopningsdagen)'),
        row(A.dateIn(s[3].time, 'Asia/Shanghai'), 'Dongzhi (Winter Solstice)', 'Dongzhi (vintersolståndet)'));
    }
    return out;
  }
  function persian(from, to) {
    const out = lunar('persian', from, to, PERSIAN);
    for (const k of C.find('persian', from, D.add(to, 8), (p) => p.m === 1 && p.d === 1)) {
      const wednesday = D.add(k, -(((D.weekday(k) + 4) % 7) || 7));   // the last Wednesday before the new year
      out.push(row(D.add(wednesday, -1), 'Chaharshanbe Suri', 'Chaharshanbe suri'));   // it begins the evening before
    }
    return out;
  }

  // names as the country tables write them in English (India's in Indian English) → the name shown
  const TABLES = {
    hindu: ['IN', [['Makar Sankranti'], ['Basant Panchami / Shri Panchami', 'Vasant Panchami'], ['Maha Shivaratri'], ['Holi'], ['Ram Navami'], ['Rath Yatra'],
      ['Raksha Bandhan'], ['Janmashtami (Vaishnava)', 'Janmashtami'], ['Ganesh Chaturthi / Vinayak Chaturthi', 'Ganesh Chaturthi'], ['Onam'], ['Dussehra'],
      ['Karaka Chaturthi (Karwa Chouth)', 'Karwa Chauth'], ['Diwali (Deepavali)', 'Diwali'], ['Govardhan Puja'], ['Bhai Duj']]],
    buddhist: ['TH', [['Makha Bucha', 'Magha Puja'], ['Visakha Bucha', 'Vesak'], ['Asarnha Bucha', 'Asalha Puja'], ['Buddhist Lent Day', 'Vassa begins']]],
    sikh: ['IN', [["Guru Gobind Singh's Jayanti", 'Guru Gobind Singh Jayanti'], ['Vaisakhi'], ["Guru Nanak's Birthday", 'Guru Nanak Jayanti'],
      ["Guru Tegh Bahadur's Shaheedi Diwas", 'Martyrdom of Guru Tegh Bahadur']]],
  };
  function table(id, from, to, packs) {
    const [cc, names] = TABLES[id];
    const want = new Map(names.map(([a, b]) => [a, b || a]));
    return ((packs && packs[cc]) || []).filter((r) => r.date >= from && r.date <= to && want.has(r.en)).map((r) => Object.assign(row(r.date, want.get(r.en), want.get(r.en), r.est), { table: r.en }));
  }

  function items(id, from, to, packs) {
    let out;
    if (id === 'christian') out = years(from, to).flatMap(christian);
    else if (id === 'catholic') out = years(from, to).flatMap(catholic);
    else if (id === 'orthodox') out = years(from, to).flatMap(orthodox);
    else if (id === 'jewish') out = jewish(from, to);
    else if (id === 'islamic') out = lunar('islamic', from, to, ISLAMIC, true);
    else if (id === 'chinese') out = chinese(from, to);
    else if (id === 'persian') out = persian(from, to);
    else if (TABLES[id]) out = table(id, from, to, packs);
    else return [];
    return out.filter((r) => r.date >= from && r.date <= to).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  return { SETS, items };
});
