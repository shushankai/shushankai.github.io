/* Applies the saved or system colour scheme before first paint so the page
   never flashes. Classic script, served from public/ so every page (including
   the strict-CSP ones) can load it with <script src>. The toggle lives in main.js. */
(function () {
  var stored = null;
  try { stored = localStorage.getItem('sushi-theme'); } catch (e) { /* private mode */ }
  var dark = stored ? stored === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
