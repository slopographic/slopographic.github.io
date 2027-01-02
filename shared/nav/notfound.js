// An address that matches no page (/kalender, /sv/merge-pdf) opens the front page's search with those words filled in
// (shared/finder reads ?hp.q=). A missing file (anything with an extension) keeps the 404 page. Loaded by 404.html.
// window.SlopNotFound.search(pathname) -> words | ''; also module.exports.
(function (root) {
  'use strict';
  function search(pathname) {
    let parts;
    try { parts = String(pathname).split('/').filter(Boolean).map((p) => decodeURIComponent(p)); } catch (e) { return ''; }
    if (parts.length > 1 && /^[a-z]{2}(-[a-z]{2})?$/i.test(parts[0])) parts = parts.slice(1);   // a language folder
    if (!parts.length || /\.[a-z0-9]{1,8}$/i.test(parts[parts.length - 1])) return '';
    return parts.join(' ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().slice(0, 60);
  }
  if (typeof module === 'object' && module.exports) module.exports = { search };
  root.SlopNotFound = { search };
  const q = root.location ? search(root.location.pathname) : '';
  if (q) root.location.replace('/?hp.q=' + encodeURIComponent(q) + '#app-finder');
})(typeof window !== 'undefined' ? window : globalThis);
