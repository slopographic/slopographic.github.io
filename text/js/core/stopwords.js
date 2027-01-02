/* Slop Text: the common words left out of the keyword list ("the", "och", "der"…), for English, Swedish, German, French and
 * Spanish, and which of those a text is written in. Pure.
 *   LANGS                          the languages with a list
 *   list(lang) → Set               the language's common words, lower case (straight apostrophes)
 *   detect(words) → lang | null    the language whose common words the text uses most: at least 3 of them and 8 % of
 *                                  the words, else null (a list of names, code, a language without a list)
 * The lists are data, not words the page shows: never translated. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.SlopText = root.SlopText || {}).stopwords = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const WORDS = {
    en: 'a about above after again against all also am an and any are aren\'t as at be because been before being below between both but by can can\'t ' + // i18n-ignore: word list
      'cannot could couldn\'t did didn\'t do does doesn\'t doing don\'t down during each few for from further get got had hadn\'t has hasn\'t have haven\'t ' + // i18n-ignore: word list
      'having he he\'d he\'ll he\'s her here here\'s hers herself him himself his how how\'s i i\'d i\'ll i\'m i\'ve if in into is isn\'t it it\'s its itself ' + // i18n-ignore: word list
      'just let\'s may me might more most must mustn\'t my myself no nor not of off on once one only or other ought our ours ourselves out over own same ' + // i18n-ignore: word list
      'shall shan\'t she she\'d she\'ll she\'s should shouldn\'t so some such than that that\'s the their theirs them themselves then there there\'s these ' + // i18n-ignore: word list
      'they they\'d they\'ll they\'re they\'ve this those through to too under until up us very was wasn\'t we we\'d we\'ll we\'re we\'ve were weren\'t what ' + // i18n-ignore: word list
      'what\'s when when\'s where where\'s which while who who\'s whom why why\'s will with won\'t would wouldn\'t you you\'d you\'ll you\'re you\'ve your ' + // i18n-ignore: word list
      'yours yourself yourselves', // i18n-ignore: word list
    sv: 'alla allt andra att av bara blev bli blir då dem den denna deras dess dessa det detta dig din dina ditt du där efter eller en er era ert ett ' + // i18n-ignore: word list
      'finns från får för ha hade han hans har henne hennes hon honom hos hur här i ingen inget inte jag kan kommer kunde man med men mer mig min mina ' + // i18n-ignore: word list
      'mitt mot mycket många ni nu när någon något några och om oss på sedan sig sin sina sitt ska skulle som så till under upp ut utan vad var varför ' + // i18n-ignore: word list
      'vara varit vem vi vid vilka vilken vilket vill vår våra vårt än är åt över även', // i18n-ignore: word list
    de: 'aber als also am an auch auf aus bei bin bis bist da dann das dass dein deine dem den der des dich die dies diese diesem diesen dieser dieses ' + // i18n-ignore: word list
      'dir doch du durch ein eine einem einen einer eines er es euch euer für gegen hat hatte haben hier ich ihm ihn ihr ihre ihrem ihren ihres im in ' + // i18n-ignore: word list
      'ist ja kann können man mehr mein meine mich mir mit nach nicht noch nur ob oder ohne schon sehr sein seine seinem seinen seiner sich sie sind ' + // i18n-ignore: word list
      'so über um und uns unser unter vom von vor war waren was weil wenn wer werden wie wir wird wo wurde zu zum zur zwischen', // i18n-ignore: word list
    fr: 'a ai au aussi aux avec avez avoir avons c\'est car ce ces cet cette comme dans de des donc dont du elle elles en est et été être il ils je la ' + // i18n-ignore: word list
      'le les leur leurs lui ma mais me mes moi mon ne ni nos notre nous on ont ou où par pas plus pour qu\'il que qui quoi sa sans se ses si son ' + // i18n-ignore: word list
      'sont sous sur ta te tes toi ton tous tout toute toutes très tu un une vos votre vous y', // i18n-ignore: word list
    es: 'a al como con cuando de del donde e el ella ellas ellos en entre era es esa esas ese eso esos esta estas este esto estos está están fue ha ' + // i18n-ignore: word list
      'han hay la las le les lo los me mi mis muy más nos no nuestra nuestro o os para pero por porque que qué se ser si sin sobre son su sus sí ' + // i18n-ignore: word list
      'también te todo todos toda todas tu tus tú u un una unas uno unos usted ustedes y ya yo él', // i18n-ignore: word list
  };
  const LANGS = Object.keys(WORDS);
  const sets = {};
  function list(lang) {
    if (!WORDS[lang]) return null;
    return sets[lang] || (sets[lang] = new Set(WORDS[lang].split(' ')));
  }
  /** words: lower-case words (strings). */
  function detect(words) {
    const n = words.length;
    if (!n) return null;
    let best = null, hits = 0;
    for (const lang of LANGS) {
      const s = list(lang);
      let k = 0;
      for (const w of words) if (s.has(w)) k++;
      if (k > hits) { hits = k; best = lang; }
    }
    return hits >= 3 && hits / n >= 0.08 ? best : null;
  }
  return { LANGS, list, detect };
});
