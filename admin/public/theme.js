// Runs before the page draws, so a dark-mode visit never flashes white first.
// Keep the key and rule in step with src/theme.ts. (A file, not inline: the CSP allows only 'self'.)
(function () {
  var saved = null;
  try {
    saved = localStorage.getItem('monthfin-admin.theme');
  } catch (e) {}
  var dark =
    saved === 'dark' ||
    (saved !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
