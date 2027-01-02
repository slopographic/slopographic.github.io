// Task pages for Slop Compress (compress/): PNG with fewer colours, JPEG photos, and a TinyPNG alternative. The app reads
// ?format=, ?png=, ?quality=, ?kb=, ?resize= with ?size= and ?meta= (compress/js/app/main.js fromAddress), so each page opens
// it set up for the task. Every step matches the app as it is (compress/index.html, compress/js/app/*.js). Shape in index.mjs.
// The facts only: the words are in the SEO tables, shared/seo/i18n/<code>/task-compress.js (keys seo.task.*), joined by
// index.mjs (shared/seo/i18n.mjs). Rules: shared/seo/i18n/README.md.
export const TASKS = [
  { app: 'compress', slug: 'compress-png', query: 'format=png&png=lossy' },
  { app: 'compress', slug: 'compress-jpeg', query: 'format=jpeg' },
  { app: 'compress', slug: 'tinypng-alternative' },
];
