/* Slop Translate: which language a text is in, without a model. Used when the browser has no LanguageDetector (and to
 * check what it says on very short texts). Pure, Node-tested (tests/node/translate-core.test.mjs). Classic script:
 * SlopTranslate.detect; also a CommonJS module.
 *   detect(text) → [{ lang, confidence }] best first ([] when there is too little to tell)
 * How: the writing system first (Hangul is Korean, kana Japanese, Cyrillic with і/ї/є Ukrainian…); for Latin script, the
 * share of each language's most common short words plus the letters only some languages use (ß, ñ, å, ł, ř, ş, ő…). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.SlopTranslate = root.SlopTranslate || {}).detect = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  // the most common words of each language, written as in running text (lower case)
  const WORDS = {
    en: 'the and of to a in is it you that he was for on are with as i his they be at one have this from or had by not but what we can',   // i18n-ignore: common words, data
    es: 'de la que el en y a los se del las un por con no una su para es al lo como más pero sus le ya o este sí porque esta',   // i18n-ignore: common words, data
    fr: 'de la le et les des en un du une que est pour qui dans pas au sur ne plus par il se ce sont avec je vous nous',   // i18n-ignore: common words, data
    de: 'der die und in den von zu das mit sich des auf für ist im dem nicht ein eine als auch es an werden aus er hat dass sie nach ich',   // i18n-ignore: common words, data
    it: 'di e il la che in a per un è del non sono le con una della si da al lo gli ma come più anche io nel questo',   // i18n-ignore: common words, data
    pt: 'de a o que e do da em um para é com não uma os no se na por mais as dos como mas ao ele das à seu sua você',   // i18n-ignore: common words, data
    nl: 'de en van het een in is dat op te zijn met voor niet aan er ook als maar om bij dan nog wat ik je we heeft',   // i18n-ignore: common words, data
    sv: 'och i att det som en på är av för med till den har de inte om ett var jag men från vi så kan sig du eller',
    da: 'og i at det er en til på som de med han af for ikke der var mig sig men et har om vi jeg kan hun du',
    nb: 'og i det som er en til på av for med at ikke har de var jeg seg han men et om vi kan hun du deg',
    fi: 'ja on ei se että hän oli ole kun mutta niin tai mitä myös vain jos sen ovat kuin minä sinä me te he tämä',   // i18n-ignore: common words, data
    pl: 'i w nie na się z to że do jest jak o co ale tak po od za już jego czy dla przez są być ja ty',   // i18n-ignore: common words, data
    cs: 'a se na je že v to s z do o jak ale by jsem jsou si k tak už co pro byl jako ve mi bylo',   // i18n-ignore: common words, data
    ro: 'și de în la cu a o pe un să nu că din este care se mai ce sunt pentru dar ca sau eu tu el',
    hu: 'a az és hogy nem is egy ez de van meg el csak már mint még volt vagy ha sem azt ki én te',   // i18n-ignore: common words, data
    tr: 've bir bu da de için ile ne çok ama gibi daha var mi ben sen o ki en kadar olan değil',
    id: 'yang dan di ini itu dengan untuk tidak dari dalam akan pada ada saya kami juga ke bisa atau mereka',   // i18n-ignore: common words, data
    vi: 'và của là có không được trong cho một những người này với đã các để khi đến như tôi bạn',   // i18n-ignore: common words, data
    sw: 'na ya wa kwa za la ni katika kuwa hii yake au lakini sana pia hiyo mimi wewe yeye sisi',   // i18n-ignore: common words, data
    ca: 'de la i el que a en les els per un una del amb no es és al com més però seu',   // i18n-ignore: common words, data
  };
  const SETS = {};
  for (const k in WORDS) SETS[k] = new Set(WORDS[k].split(' '));
  // letters that point at one language or a few (each found letter adds its weight to those languages)
  const LETTERS = [
    [/ß/g, { de: 3 }], [/[äöü]/g, { de: 0.4, sv: 0.3, fi: 0.4, hu: 0.2, tr: 0.2 }], [/ñ/g, { es: 3 }], [/[¿¡]/g, { es: 4 }],
    [/[ãõ]/g, { pt: 3 }], [/ç/g, { pt: 0.8, fr: 0.8, tr: 0.6, ca: 0.8 }], [/[àèù]/g, { fr: 0.6, it: 0.8, ca: 0.6 }], [/[êâîôûœë]/g, { fr: 1.2 }],
    [/å/g, { sv: 1.2, da: 1, nb: 1 }], [/[øæ]/g, { da: 1.5, nb: 1.5 }], [/[ąęłńśźż]/g, { pl: 2.5 }], [/[řěůťď]/g, { cs: 3 }],
    [/[şğı]/g, { tr: 3 }], [/[ăâîșțşţ]/g, { ro: 1.2 }], [/[őű]/g, { hu: 3 }], [/ij/g, { nl: 0.6 }], [/[ëï]/g, { nl: 0.5 }],
    [/[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹđ]/g, { vi: 4 }], [/·l/g, { ca: 3 }],
  ];
  const count = (s, re) => (s.match(re) || []).length;
  /** The writing system's language, or null for Latin script (or no letters). */
  function byScript(s) {
    const n = (re) => count(s, re);
    const total = n(/\p{L}/gu);
    if (!total) return null;
    const share = (k) => k / total;
    const hangul = n(/[가-힯ᄀ-ᇿ]/g), kana = n(/[぀-ヿ]/g), han = n(/[一-鿿㐀-䶿]/g);
    if (share(hangul) > 0.3) return [{ lang: 'ko', confidence: 0.95 }];
    if (kana && share(kana + han) > 0.3) return [{ lang: 'ja', confidence: 0.95 }];
    if (share(han) > 0.3) {
      const trad = n(/[們這說個會來時國學與為對後過還開關見無書車門長語體電話]/g), simp = n(/[们这说个会来时国学与为对后过还开关见无书车门长语体电话]/g);
      return trad > simp ? [{ lang: 'zh-Hant', confidence: 0.8 }, { lang: 'zh', confidence: 0.2 }] : [{ lang: 'zh', confidence: 0.85 }, { lang: 'zh-Hant', confidence: 0.15 }];
    }
    const cyr = n(/[Ѐ-ӿ]/g);
    if (share(cyr) > 0.4) {
      if (n(/[іїєґІЇЄҐ]/g)) return [{ lang: 'uk', confidence: 0.9 }, { lang: 'ru', confidence: 0.1 }];
      if (n(/[ђћџљњјЂЋЏЉЊЈ]/g)) return [{ lang: 'sr', confidence: 0.9 }];
      if (n(/ъ/g) > n(/[ыэ]/g) && !n(/ё/g)) return [{ lang: 'bg', confidence: 0.7 }, { lang: 'ru', confidence: 0.3 }];
      return [{ lang: 'ru', confidence: 0.85 }, { lang: 'uk', confidence: 0.1 }];
    }
    const arab = n(/[؀-ۿ]/g);
    if (share(arab) > 0.4) {
      if (n(/[ٹڈڑںے]/g)) return [{ lang: 'ur', confidence: 0.85 }];
      if (n(/[پچژگ]/g) || n(/ی/g) > n(/ي/g)) return [{ lang: 'fa', confidence: 0.8 }, { lang: 'ar', confidence: 0.2 }];
      return [{ lang: 'ar', confidence: 0.9 }];
    }
    const one = [[/[֐-׿]/g, 'he'], [/[Ͱ-Ͽἀ-῿]/g, 'el'], [/[฀-๿]/g, 'th'], [/[ऀ-ॿ]/g, 'hi'],
      [/[ঀ-৿]/g, 'bn'], [/[஀-௿]/g, 'ta'], [/[ఀ-౿]/g, 'te'], [/[ಀ-೿]/g, 'kn'], [/[઀-૿]/g, 'gu']];
    for (const [re, lang] of one) if (share(n(re)) > 0.4) return [{ lang, confidence: 0.9 }];
    return null;
  }
  function byWords(s) {
    const words = s.toLowerCase().match(/\p{L}+(?:['’]\p{L}+)?/gu) || [];
    if (!words.length) return [];
    const score = {};
    for (const k in SETS) score[k] = 0;
    for (const w of words) for (const k in SETS) if (SETS[k].has(w)) score[k] += 1;
    const low = s.toLowerCase();
    for (const [re, add] of LETTERS) { const c = count(low, re); if (c) for (const k in add) score[k] += add[k] * Math.min(c, 6); }
    // Danish and Norwegian share most words: a few spellings tell them apart
    const has = (list) => list.some((w) => words.indexOf(w) >= 0);
    if (has(['meg', 'deg', 'hva', 'ikkje', 'hvordan', 'noen'])) score.nb += 1.5;
    if (has(['mig', 'dig', 'hvad', 'nogle', 'hvordan', 'nogen'])) score.da += 1.5;
    const list = Object.keys(score).map((lang) => ({ lang, s: score[lang] })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
    if (!list.length) return [];
    const sum = list.reduce((a, x) => a + x.s, 0), cover = Math.min(1, list[0].s / Math.max(3, words.length * 0.25));
    return list.slice(0, 3).map((x) => ({ lang: x.lang, confidence: Math.round((x.s / sum) * cover * 100) / 100 }));
  }
  function detect(text) {
    const s = String(text || '').slice(0, 4000).replace(/https?:\/\/\S+|<[^>]+>|\{[^}]*\}/g, ' ');
    if ((s.match(/\p{L}/gu) || []).length < 2) return [];
    return byScript(s) || byWords(s);
  }
  return { detect, byScript, byWords };
});
