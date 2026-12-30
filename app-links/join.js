// monthfin.app/join/<code>, opened without the app: show the code from the address (letters and
// numbers of an invite code only) and the page in French when the browser is in French.
(function () {
  var match = /^\/join\/([23456789A-HJKMNP-Z]{6})\/?$/i.exec(location.pathname);
  if (match) document.getElementById('code').textContent = match[1].toUpperCase();
  var fr = /^fr\b/i.test(navigator.language || '');
  if (!fr) return;
  document.documentElement.lang = 'fr';
  document.title = 'Rejoindre un budget MonthFin';
  var items = document.querySelectorAll('[data-fr]');
  for (var i = 0; i < items.length; i++) items[i].textContent = items[i].getAttribute('data-fr');
})();
