// Task pages for Slop Collage (collage/): a photo collage, one for Instagram and one to print. Every step matches the app
// as it is (collage/index.html, collage/js/*.js). The app reads ?size=<page size> and ?layout=<layout id> or ?n=<photos>
// (collage/js/main.js) to start with them chosen. Shape in index.mjs.
// The facts only: the words are in the SEO tables, shared/seo/i18n/<code>/task-collage.js (keys seo.task.*),
// joined by index.mjs (shared/seo/i18n.mjs). '@<key>' is the text of that key. Rules: shared/seo/i18n/README.md.
export const TASKS = [
  { app: 'collage', slug: 'photo-collage-maker' },
  { app: 'collage', slug: 'instagram-collage', query: 'size=portrait' },
  { app: 'collage', slug: 'print-photo-collage', query: 'size=a4' },
];
