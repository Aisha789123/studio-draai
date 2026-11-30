/*
  reveals.js - the calm scroll animations used all over the page.
  - Headlines with data-split slide up word by word, one line after the other.
  - Blocks with data-reveal fade in and move up a little when they scroll into view.
  - Numbers with data-count count up from zero.
  Everything starts when the element comes into view, and runs only once.
  css/motion.css hides these elements at the start, but only when html has .has-motion,
  so without GSAP (or with reduced motion) everything is simply visible.
*/

import { splitIntoLines } from '../utils/split-text.js';

// Slide the words of one headline up, line by line.
function revealHeadline(element, delay = 0) {
  const { gsap } = window;
  const lines = splitIntoLines(element);
  element.classList.add('is-revealed');
  lines.forEach((words, lineIndex) => {
    gsap.from(words, {
      yPercent: 110,
      duration: 1.15,
      ease: 'power4.out',
      delay: delay + lineIndex * 0.11,
      stagger: 0.035
    });
  });
}

// Count a number up from zero, keeping the same number of digits visible at the end.
function countUp(element) {
  const { gsap } = window;
  const target = Number(element.getAttribute('data-count'));
  const counter = { value: 0 };
  gsap.to(counter, {
    value: target,
    duration: 1.8,
    ease: 'power2.out',
    onUpdate: () => {
      element.textContent = String(Math.round(counter.value));
    }
  });
}

/*
  Set up all reveals. heroDelay is when the hero headline should start (after the loader).
  Call refreshRevealTargets() later if new [data-reveal] elements were added to the page.
*/
export function initReveals({ heroDelay = 0 } = {}) {
  const { gsap, ScrollTrigger } = window;

  // Split headlines. The hero one waits for the loader; the others wait for scrolling.
  document.querySelectorAll('[data-split]').forEach((element) => {
    if (element.closest('.hero')) {
      revealHeadline(element, heroDelay);
      return;
    }
    // Split right away, so the words are hidden before they scroll into view.
    splitIntoLines(element);
    ScrollTrigger.create({
      trigger: element,
      start: 'top 88%',
      once: true,
      onEnter: () => revealHeadline(element)
    });
  });

  // Blocks: fade in and move up. Neighbours that appear together get a small stagger.
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 90%',
    once: true,
    onEnter: (batch) => {
      batch.forEach((element) => element.classList.add('is-revealed'));
      gsap.from(batch, {
        opacity: 0,
        y: 36,
        duration: 1.1,
        ease: 'power3.out',
        stagger: 0.12,
        clearProps: 'transform,opacity'
      });
    }
  });

  // Hero details fade in after the headline.
  gsap.from('.hero__meta p, .hero__bottom', {
    opacity: 0,
    duration: 1.2,
    ease: 'power2.out',
    delay: heroDelay + 0.5,
    stagger: 0.08
  });

  // Numbers count up once, when they come into view.
  document.querySelectorAll('[data-count]').forEach((element) => {
    ScrollTrigger.create({
      trigger: element,
      start: 'top 90%',
      once: true,
      onEnter: () => countUp(element)
    });
  });
}
