// Task pages for Slop Wheel (wheel/index.html, wheel/js/*.js): a random name picker on the wheel, and the other tools,
// each opened on its tab (?tool=teams|coin|dice|number: wheel/js/main.js reads it). Every step matches the app as it is.
// The facts only: the words are in the SEO tables, shared/seo/i18n/<code>/task-wheel.js (keys seo.task.*),
// joined by index.mjs (shared/seo/i18n.mjs). '@<key>' is the text of that key. Rules: shared/seo/i18n/README.md.
export const TASKS = [
  { app: 'wheel', slug: 'random-name-picker' },
  { app: 'wheel', slug: 'team-generator', query: 'tool=teams' },
  { app: 'wheel', slug: 'flip-a-coin', query: 'tool=coin' },
  { app: 'wheel', slug: 'dice-roller', query: 'tool=dice' },
  { app: 'wheel', slug: 'random-number-generator', query: 'tool=number' },
];
