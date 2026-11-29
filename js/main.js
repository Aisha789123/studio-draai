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
import { createStage, isWebGLAvailable } from './scene/stage.js';
import { createVase } from './scene/vase.js';
import { buildSilhouettePath } from './scene/vase-shape.js';
import { isMobileScreen, prefersReducedMotion } from './utils/helpers.js';

// How the wheel and the spinning behave in each section (see data-stage in index.html).
// wheel: 1 shows the potter's wheel, 0 puts the pot on the floor. spin: turning speed in radians per second.
const stageSections = {
  hero: { wheel: 1, spin: 1.3 },
  process: { wheel: 1, spin: 2.4 },
  glazes: { wheel: 0, spin: 0.35 },
  kiln: { wheel: 0, spin: 0.16 },
  make: { wheel: 0, spin: 0.3 }
};

// The lump of clay in the hero, straight out of the bag.
const lumpShape = {
  height: 0.4,
  footWidth: 0.3,
  bellyWidth: 0.34,
  bellyPosition: 0.3,
  neckWidth: 0,
  lipFlare: 0,
  wallThickness: 0.2,
  lumpiness: 1,
  footRing: 0,
  throwingLines: 0
};

// Scroll to an element. Later this uses smooth scrolling from Lenis.
function scrollToElement(target) {
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Without WebGL: put a flat drawing of a vase in every stage anchor instead of the 3D pot.
function showFallbackDrawings() {
  document.body.classList.add('no-webgl');
  const path = buildSilhouettePath({ height: 0.95, bellyWidth: 0.3, neckWidth: 0.1, lipFlare: 0.04 }, 400, 500, 0.12);
  document.querySelectorAll('[data-stage]').forEach((anchor) => {
    anchor.innerHTML = `
      <svg class="stage-fallback" viewBox="0 0 400 500" aria-hidden="true">
        <ellipse cx="200" cy="456" rx="110" ry="8" fill="#2B211B" opacity="0.12"/>
        <path d="${path}" fill="#B9A792" stroke="#2B211B" stroke-opacity="0.4" stroke-width="1.2"/>
      </svg>`;
  });
}

// Build the 3D stage and the pot. Returns null when 3D is not possible.
function setUpStage({ isMobile, reducedMotion }) {
  if (!isWebGLAvailable()) {
    return null;
  }
  try {
    const canvas = document.getElementById('stageCanvas');
    const stage = createStage(canvas, { sections: stageSections, isMobile, reducedMotion });
    const vase = createVase({ isMobile });
    stage.potHolder.add(vase.mesh);
    vase.setShape(lumpShape, { instant: true });
    vase.setWetness(0.6);
    stage.onFrame((deltaSeconds) => vase.update(deltaSeconds));
    return { stage, vase };
  } catch (error) {
    return null;
  }
}

function start() {
  const isMobile = isMobileScreen();
  const reducedMotion = prefersReducedMotion();

  initHeader({ scrollTo: scrollToElement });
  initCollection();
  initWorkshops();
  initNewsletter();
  initGlazesSection();

  // The process steps show as a simple list until the scroll story takes over.
  document.querySelector('.process').classList.add('is-static');

  const scene = setUpStage({ isMobile, reducedMotion });
  if (scene) {
    scene.stage.start();
  } else {
    showFallbackDrawings();
  }

  document.getElementById('loader').classList.add('is-done');
}

start();
