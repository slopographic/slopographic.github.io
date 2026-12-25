// Task pages for Slop Shrink (shrink/index.html, shrink/js/app/main.js). The app reads ?goal=8|10|25|50 (shrink/js/app/main.js)
// to start with that size goal chosen.
// The facts only: the words are in the SEO tables, shared/seo/i18n/<code>/task-shrink.js (keys seo.task.*), joined by
// index.mjs (shared/seo/i18n.mjs). Rules: shared/seo/i18n/README.md.
export const TASKS = [
  { app: 'shrink', slug: 'compress-video-for-discord', query: 'goal=10' },
  { app: 'shrink', slug: 'compress-video-for-email', query: 'goal=25' },
  { app: 'shrink', slug: 'compress-video-to-8mb', query: 'goal=8' },
];
