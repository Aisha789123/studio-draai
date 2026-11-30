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
  Set up all reveals. Returns playHero(), which js/main.js calls when the loader has gone:
  then the hero headline slides in, followed by the small details around it.
*/
export function initReveals() {
  const { gsap, ScrollTrigger } = window;

  // Split headlines. The hero one waits for the loader (see playHero below); the others wait for scrolling.
  const heroHeadline = document.querySelector('.hero [data-split]');
  splitIntoLines(heroHeadline);
  document.querySelectorAll('[data-split]').forEach((element) => {
    if (element === heroHeadline) {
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

  // The collection pictures open up from the bottom, like a blind going up.
  ScrollTrigger.batch('.piece__figure', {
    start: 'top 88%',
    once: true,
    onEnter: (batch) => {
      gsap.fromTo(
        batch,
        { clipPath: 'inset(100% 0% 0% 0%)' },
        { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.3, ease: 'power4.inOut', stagger: 0.15, clearProps: 'clipPath' }
      );
    }
  });

  // Thin divider lines draw themselves from left to right.
  document.querySelectorAll('.workshop-list, .noor__grid, .visit__grid, .hero__bottom').forEach((element) => {
    element.classList.add('has-line-reveal');
    ScrollTrigger.create({
      trigger: element,
      start: 'top 92%',
      once: true,
      onEnter: () => element.classList.add('is-line-revealed')
    });
  });

  // Hide the hero details until playHero() runs.
  gsap.set('.hero__meta p, .hero__intro, .scroll-hint', { opacity: 0, y: 14 });

  // Numbers count up once, when they come into view.
  document.querySelectorAll('[data-count]').forEach((element) => {
    ScrollTrigger.create({
      trigger: element,
      start: 'top 90%',
      once: true,
      onEnter: () => countUp(element)
    });
  });

  return {
    playHero() {
      revealHeadline(heroHeadline, 0);
      gsap.to('.hero__meta p, .hero__intro, .scroll-hint', {
        opacity: 1,
        y: 0,
        duration: 1.1,
        ease: 'power3.out',
        delay: 0.45,
        stagger: 0.07
      });
    }
  };
}
