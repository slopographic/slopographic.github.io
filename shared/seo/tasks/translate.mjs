// Task pages for Slop Translate (translate/index.html, translate/js/main.js). The app reads ?from= and ?to= (language
// codes) to start with those languages chosen; these pages leave them to the visitor's own language.
// The facts only: the words are in the SEO tables, shared/seo/i18n/<code>/task-translate.js (keys seo.task.*),
// joined by index.mjs (shared/seo/i18n.mjs). Rules: shared/seo/i18n/README.md.
export const TASKS = [
  { app: 'translate', slug: 'translate-subtitles' },
  { app: 'translate', slug: 'translate-text-offline' },
  { app: 'translate', slug: 'translate-markdown' },
];
