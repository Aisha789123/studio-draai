/*
  cursor.js - the small custom cursor and the "magnetic" buttons, for mouse users only.
  The dot follows the mouse with a tiny delay and grows above anything you can click.
  The normal cursor stays visible: this dot is an extra, not a replacement.
  Magnetic buttons lean a few pixels towards the mouse when it comes close.
  js/main.js only starts this on screens with a real mouse and without reduced motion.
*/

// Things the cursor should grow over.
const clickableSelector = 'a, button, label, select, input[type="range"], input[type="radio"], .piece__button, .make__stage';

export function initCursor() {
  const { gsap } = window;
  const cursor = document.getElementById('cursor');

  // quickTo makes a fast, reusable tween: perfect for following the mouse every frame.
  const moveX = gsap.quickTo(cursor, 'x', { duration: 0.35, ease: 'power3.out' });
  const moveY = gsap.quickTo(cursor, 'y', { duration: 0.35, ease: 'power3.out' });

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') {
      return;
    }
    cursor.classList.add('is-visible');
    moveX(event.clientX);
    moveY(event.clientY);
  });

  document.addEventListener('pointerover', (event) => {
    const isClickable = Boolean(event.target.closest(clickableSelector));
    cursor.classList.toggle('is-hovering', isClickable && !event.target.closest('.make__stage'));
  });

  document.documentElement.addEventListener('pointerleave', () => {
    cursor.classList.remove('is-visible');
  });

  initMagneticButtons();
}

// Buttons gently follow the mouse while it is over them, and spring back when it leaves.
function initMagneticButtons() {
  const { gsap } = window;
  document.querySelectorAll('.button').forEach((button) => {
    const strength = 0.22;

    button.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') {
        return;
      }
      const rect = button.getBoundingClientRect();
      const offsetX = event.clientX - (rect.left + rect.width / 2);
      const offsetY = event.clientY - (rect.top + rect.height / 2);
      gsap.to(button, { x: offsetX * strength, y: offsetY * strength, duration: 0.4, ease: 'power3.out' });
    });

    button.addEventListener('pointerleave', () => {
      gsap.to(button, { x: 0, y: 0, duration: 0.8, ease: 'power3.out' });
    });
  });
}
