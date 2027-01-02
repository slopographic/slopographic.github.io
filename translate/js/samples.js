/* Slop Translate: the examples of the empty page (a letter, film subtitles, a Markdown note). Each is written in two
 * languages, so the one shown is never already in the language the page translates into. Sample content, not UI words
 * (i18n-ignore). Classic script: SlopTranslate.samples = { pick(id, to) → { name, text, lang } }. */
(function (g) {
  'use strict';
  const T = (g.SlopTranslate = g.SlopTranslate || {});
  const SAMPLES = {
    letter: [
      { lang: 'en', name: 'Letter.txt', text: 'Dear Ms Lindqvist,\n\nThank you for your quick reply. The invoice for March is attached, and the delivery is planned for Monday 14 April.\n\nCould you confirm that someone will be at the warehouse between 8 and 10 in the morning? If that time does not suit you, just tell me and we will find another one.\n\nKind regards,\nDaniel Ortega' },   // i18n-ignore: sample content
      { lang: 'fr', name: 'Lettre.txt', text: 'Chère Madame Lindqvist,\n\nMerci pour votre réponse rapide. Vous trouverez ci-joint la facture de mars, et la livraison est prévue le lundi 14 avril.\n\nPouvez-vous confirmer que quelqu\'un sera à l\'entrepôt entre 8 et 10 heures du matin ? Si cet horaire ne vous convient pas, dites-le-moi et nous en trouverons un autre.\n\nBien cordialement,\nDaniel Ortega' },   // i18n-ignore: sample content
    ],
    srt: [
      { lang: 'en', name: 'The lighthouse.srt', text: '1\n00:00:01,200 --> 00:00:03,800\nWe should have turned back\nwhen the fog came in.\n\n2\n00:00:04,100 --> 00:00:06,000\n<i>Can you see the light?</i>\n\n3\n00:00:06,500 --> 00:00:08,900\n- Over there, to the left!\n- I see it.\n\n4\n00:00:09,300 --> 00:00:12,700\nThe old keeper said it has not\nbeen lit for thirty years.\n\n5\n00:00:13,000 --> 00:00:14,500\nThen who is up there?\n' },   // i18n-ignore: sample content
      { lang: 'es', name: 'El faro.srt', text: '1\n00:00:01,200 --> 00:00:03,800\nDeberíamos haber vuelto\ncuando llegó la niebla.\n\n2\n00:00:04,100 --> 00:00:06,000\n<i>¿Ves la luz?</i>\n\n3\n00:00:06,500 --> 00:00:08,900\n- ¡Allí, a la izquierda!\n- La veo.\n\n4\n00:00:09,300 --> 00:00:12,700\nEl viejo farero dijo que no se\nenciende desde hace treinta años.\n\n5\n00:00:13,000 --> 00:00:14,500\nEntonces, ¿quién está allí arriba?\n' },   // i18n-ignore: sample content
    ],
    md: [
      { lang: 'en', name: 'Release notes.md', text: '# Release notes\n\nThis version makes **exports faster** and fixes two problems.\n\n- Large files now open in half the time.\n- The `Save` button no longer jumps when you scroll.\n- Read more at https://example.com/notes\n\n```\nnpm install --save example\n```\n\n> Thank you to everyone who sent us feedback.\n' },   // i18n-ignore: sample content
      { lang: 'de', name: 'Versionshinweise.md', text: '# Versionshinweise\n\nDiese Version macht **Exporte schneller** und behebt zwei Fehler.\n\n- Große Dateien öffnen sich jetzt in der halben Zeit.\n- Die Schaltfläche `Save` springt beim Scrollen nicht mehr.\n- Mehr dazu unter https://example.com/notes\n\n```\nnpm install --save example\n```\n\n> Danke an alle, die uns Rückmeldungen geschickt haben.\n' },   // i18n-ignore: sample content
    ],
  };
  function pick(id, to) {
    const list = SAMPLES[id] || SAMPLES.letter;
    return list.find((s) => s.lang !== to) || list[0];
  }
  T.samples = { pick, SAMPLES };
})(window);
