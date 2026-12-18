// The phone menu (a <details> in the header) closes by itself: when a link in it is tapped,
// when someone taps anywhere outside it, or with Escape. Without this script it still opens
// and closes with its button. No outside requests.
document.querySelectorAll('details.menu').forEach((menu) => {
  menu.addEventListener('click', (event) => {
    if (event.target.closest('a')) menu.open = false;
  });
  document.addEventListener('click', (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary')?.focus();
    }
  });
});
