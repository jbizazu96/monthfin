// The phone menu (a <details> in the header) closes by itself as soon as the visitor does
// anything else: taps a link in it, touches or clicks outside it, scrolls the page, moves the
// keyboard focus out of it, turns the phone, or presses Escape. Without this script it still
// opens and closes with its button. No outside requests.
document.querySelectorAll('details.menu').forEach((menu) => {
  // Where the page was when the menu opened: a small nudge (under 10px) doesn't close it.
  let openedAt = 0;
  const close = () => {
    if (menu.open) menu.open = false;
  };
  const outside = (event) => {
    if (menu.open && !menu.contains(event.target)) close();
  };

  menu.addEventListener('toggle', () => {
    if (menu.open) openedAt = window.scrollY;
  });
  menu.addEventListener('click', (event) => {
    if (event.target.closest('a')) close();
  });
  // pointerdown covers a finger starting to scroll (no click happens then), a tap and a click.
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  window.addEventListener(
    'scroll',
    () => {
      if (menu.open && Math.abs(window.scrollY - openedAt) > 10) close();
    },
    { passive: true },
  );
  window.addEventListener('resize', close);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) {
      close();
      menu.querySelector('summary')?.focus();
    }
  });
});
