/*
  main.js - starts everything in the right order.
  First the parts that work without any library (the lists, forms and header), so the page
  is complete even if a script from the internet fails. Then the 3D stage and the scroll
  story are added on top. index.html loads only this file; it imports the rest.
*/

import { initHeader } from './story/header.js';
import { initCollection } from './story/collection.js';
import { initWorkshops } from './story/workshops-section.js';
import { initNewsletter } from './story/newsletter.js';
import { initGlazesSection } from './story/glazes-section.js';

// Scroll to an element. Later this uses smooth scrolling from Lenis.
function scrollToElement(target) {
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function start() {
  initHeader({ scrollTo: scrollToElement });
  initCollection();
  initWorkshops();
  initNewsletter();
  initGlazesSection();

  // The process steps show as a simple list until the scroll story takes over.
  document.querySelector('.process').classList.add('is-static');

  document.getElementById('loader').classList.add('is-done');
}

start();
