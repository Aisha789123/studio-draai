/*
  loader.js - the loading screen with the small turning wheel and the 000 to 100 counter.
  The counter moves up on its own while the page gets ready, but it only reaches 100
  when js/main.js calls finish(): after the fonts and the 3D scene are ready, or after
  at most a few seconds, so the loader can never get stuck.
  The look of the loader is in css/layout.css.
*/

import { padNumber } from '../utils/helpers.js';

export function createLoader() {
  const loader = document.getElementById('loader');
  const counter = document.getElementById('loaderCount');
  const progress = { value: 0 };
  let climbTween = null;

  function showValue() {
    counter.textContent = padNumber(progress.value, 3);
  }

  // Count slowly towards 85 while we wait. The last part is saved for when everything is ready.
  if (window.gsap) {
    climbTween = window.gsap.to(progress, {
      value: 85,
      duration: 2.4,
      ease: 'power2.out',
      onUpdate: showValue
    });
  }

  return {
    // Count to 100, then fade the loader away. Resolves when it is gone.
    finish() {
      return new Promise((resolve) => {
        const hide = () => {
          progress.value = 100;
          showValue();
          loader.classList.add('is-done');
          window.setTimeout(resolve, 500);
        };
        if (!window.gsap) {
          hide();
          return;
        }
        if (climbTween) {
          climbTween.kill();
        }
        window.gsap.to(progress, {
          value: 100,
          duration: 0.45,
          ease: 'power1.in',
          onUpdate: showValue,
          onComplete: hide
        });
      });
    }
  };
}
