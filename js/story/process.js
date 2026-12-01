/*
  process.js - the "How a vase is made" scroll story.
  The section is pinned (it stays on screen) while you scroll, and the scroll position
  moves the clay through six steps, from a rough lump to a trimmed vase. Each step has a
  shape (numbers for js/scene/vase-shape.js), a wheel speed and how wet the clay is.
  Between two steps the shape morphs smoothly; the text and progress line follow along.
  js/main.js asks this file for the "look" of the pot whenever this section is on screen.
*/

import { clamp, lerp, padNumber, smoothstep } from '../utils/helpers.js';
import { mixShapes, completeShape } from '../scene/vase-shape.js';

// The six steps. spin is the wheel speed (radians per second), wetness 0 (dry) to 1 (soaking).
export const processSteps = [
  {
    name: 'Wedging',
    spin: 0.5,
    wetness: 0.55,
    shape: {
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
    }
  },
  {
    name: 'Centering',
    spin: 3.4,
    wetness: 0.9,
    shape: {
      height: 0.36,
      footWidth: 0.34,
      bellyWidth: 0.355,
      bellyPosition: 0.28,
      neckWidth: 0,
      lipFlare: 0,
      wallThickness: 0.2,
      lumpiness: 0,
      footRing: 0,
      throwingLines: 0.3
    }
  },
  {
    name: 'Opening',
    spin: 2.8,
    wetness: 0.9,
    shape: {
      height: 0.4,
      footWidth: 0.34,
      bellyWidth: 0.36,
      bellyPosition: 0.38,
      neckWidth: 0.25,
      lipFlare: 0.01,
      wallThickness: 0.11,
      lumpiness: 0,
      footRing: 0,
      throwingLines: 0.5
    }
  },
  {
    name: 'Pulling',
    spin: 2.2,
    wetness: 0.85,
    shape: {
      height: 0.86,
      footWidth: 0.22,
      bellyWidth: 0.225,
      bellyPosition: 0.45,
      neckWidth: 0.205,
      lipFlare: 0.008,
      wallThickness: 0.03,
      lumpiness: 0,
      footRing: 0,
      throwingLines: 1
    }
  },
  {
    name: 'Shaping',
    spin: 1.7,
    wetness: 0.8,
    shape: {
      height: 0.95,
      footWidth: 0.18,
      bellyWidth: 0.3,
      bellyPosition: 0.42,
      neckWidth: 0.1,
      lipFlare: 0.04,
      wallThickness: 0.022,
      lumpiness: 0,
      footRing: 0,
      throwingLines: 1
    }
  },
  {
    name: 'Trimming',
    spin: 1.2,
    wetness: 0.1,
    shape: {
      height: 0.93,
      footWidth: 0.16,
      bellyWidth: 0.3,
      bellyPosition: 0.42,
      neckWidth: 0.1,
      lipFlare: 0.045,
      wallThickness: 0.02,
      lumpiness: 0,
      footRing: 1,
      throwingLines: 1
    }
  }
];

// The finished vase: the last step. The glazes and kiln sections use it too.
export const finishedVaseShape = completeShape(processSteps[processSteps.length - 1].shape);

/*
  Turn the scroll progress (0 to 1) into a look for the pot.
  The progress is cut into five stretches, one between each pair of steps. Inside a stretch,
  the shape holds still at the start and end and morphs in the middle (smoothstep), so every
  step gets a moment where you can look at it.
*/
function lookAtProgress(progress) {
  const stretchCount = processSteps.length - 1;
  const position = clamp(progress, 0, 1) * stretchCount;
  const fromIndex = Math.min(Math.floor(position), stretchCount - 1);
  const toIndex = fromIndex + 1;
  const withinStretch = position - fromIndex;
  const morph = smoothstep(0.2, 0.8, withinStretch);

  const from = processSteps[fromIndex];
  const to = processSteps[toIndex];
  return {
    shape: mixShapes(completeShape(from.shape), completeShape(to.shape), morph),
    spin: lerp(from.spin, to.spin, morph),
    wetness: lerp(from.wetness, to.wetness, morph),
    activeIndex: morph < 0.5 ? fromIndex : toIndex
  };
}

/*
  Start the scroll story.
  options:
    stageSettings - the settings object of the "process" stage anchor (we change its spin)
    onLookChange - called when the shape or wetness changes, so main.js can update the pot
    isMobile, reducedMotion - to choose a shorter or no pinned scroll
*/
export function initProcess({ stageSettings, onLookChange, isMobile, reducedMotion }) {
  const section = document.querySelector('.process');
  const steps = Array.from(section.querySelectorAll('.process-step'));
  const counter = document.getElementById('processCounter');
  const bar = document.getElementById('processBar');
  let currentLook = lookAtProgress(0);
  let shownIndex = -1;

  // Show one step's text, hide the others.
  function showStep(index) {
    if (index === shownIndex) {
      return;
    }
    shownIndex = index;
    steps.forEach((step, stepIndex) => {
      const isActive = stepIndex === index;
      step.classList.toggle('is-active', isActive);
      step.setAttribute('aria-hidden', isActive ? 'false' : 'true');
    });
    counter.textContent = padNumber(index + 1, 2) + ' / ' + padNumber(steps.length, 2);
  }

  function setProgress(progress) {
    currentLook = lookAtProgress(progress);
    stageSettings.spin = currentLook.spin;
    bar.style.transform = 'scaleX(' + Math.max(progress, 0.02) + ')';
    showStep(currentLook.activeIndex);
    onLookChange();
  }

  const canPin = !reducedMotion && window.gsap && window.ScrollTrigger;

  if (!canPin) {
    // No pinning: show all steps as a list, and the pot as a finished, still vase.
    section.classList.add('is-static');
    steps.forEach((step) => step.removeAttribute('aria-hidden'));
    currentLook = {
      shape: finishedVaseShape,
      spin: 0,
      wetness: 0,
      activeIndex: steps.length - 1
    };
    return {
      getLook: () => currentLook
    };
  }

  section.classList.remove('is-static');
  showStep(0);

  // Pin the section and turn its scroll distance into progress from 0 to 1.
  // About half a screen of scrolling per step, so all six steps fit in a few calm seconds.
  // Phones get a shorter scroll, so the story does not feel endless with a thumb.
  window.ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: () => '+=' + Math.round(window.innerHeight * (isMobile ? 2.2 : 3.1)),
    pin: true,
    scrub: true,
    anticipatePin: 1,
    onUpdate: (trigger) => setProgress(trigger.progress)
  });

  return {
    getLook: () => currentLook
  };
}
