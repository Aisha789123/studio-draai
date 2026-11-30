/*
  main.js - starts everything in the right order.
  1. The parts that work without any library (lists, forms, header), so the page is
     complete even if a script from the internet fails to load.
  2. Smooth scrolling (Lenis) connected to the scroll animations (GSAP ScrollTrigger).
  3. The 3D stage and the pot, and the sections that control the pot.
  index.html loads only this file; it imports the rest.

  The "look director" below decides what the pot looks like. Every section that has a
  stage anchor (hero, process, glazes, kiln, make) can say which shape, glaze and heat it
  wants. When you scroll into a section, its look is applied to the pot.
*/

import { initHeader } from './story/header.js';
import { initCollection, renderCollectionImages } from './story/collection.js';
import { initWorkshops } from './story/workshops-section.js';
import { initNewsletter } from './story/newsletter.js';
import { initContact } from './story/contact.js';
import { initGlazesSection } from './story/glazes-section.js';
import { initProcess, processSteps, finishedVaseShape } from './story/process.js';
import { initKiln } from './story/kiln.js';
import { initReveals } from './story/reveals.js';
import { initMakeYours } from './story/make-yours.js';
import { createLoader } from './story/loader.js';
import { initCursor } from './story/cursor.js';
import { createStage, isWebGLAvailable } from './scene/stage.js';
import { createVase } from './scene/vase.js';
import { createPieceViewer } from './scene/piece-viewer.js';
import { buildSilhouettePath } from './scene/vase-shape.js';
import { rawClay } from './scene/glazes.js';
import { dampingFactor, hasFinePointer, isMobileScreen, lerp, prefersReducedMotion, wait } from './utils/helpers.js';

// How the wheel and the spinning behave in each section (see data-stage in index.html).
// wheel: 1 shows the potter's wheel, 0 puts the pot on the floor. spin: turning speed in radians per second.
// zoom: show the pot bigger than the anchor box would give it.
// dark: 1 when the section has a dark background, so the light shadows on the floor fade away.
// fitPot: fit the view around the pot itself (any height or width); base: show a turntable base.
// The process section changes its own spin while you scroll.
const stageSections = {
  hero: { wheel: 1, spin: 2.2 },
  process: { wheel: 1, spin: 0.5 },
  glazes: { wheel: 0, spin: 0.35, zoom: 1.2 },
  kiln: { wheel: 0, spin: 0.16, zoom: 1.2, dark: 1 },
  make: { wheel: 0, spin: 0.3, fitPot: 1, base: 1 }
};

// ---------- Smooth scrolling ----------

let lenis = null;

// Connect Lenis (smooth scrolling) to GSAP, so the scroll animations hear every scroll step.
function setUpSmoothScrolling() {
  window.gsap.registerPlugin(window.ScrollTrigger);
  if (!window.Lenis) {
    return;
  }
  lenis = new window.Lenis({ duration: 1.15, smoothWheel: true });
  lenis.on('scroll', window.ScrollTrigger.update);
  pauseScrollingForDialogs();
  window.gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
  });
  window.gsap.ticker.lagSmoothing(0);
}

// While a dialog (piece panel or booking form) is open, the page behind it should not scroll.
function pauseScrollingForDialogs() {
  document.querySelectorAll('dialog').forEach((dialog) => {
    const observer = new MutationObserver(() => {
      if (dialog.open) {
        lenis.stop();
      } else {
        lenis.start();
      }
    });
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  });
}

// Scroll to an element, smoothly when possible.
function scrollToElement(target) {
  if (lenis) {
    lenis.scrollTo(target, { duration: 1.6 });
  } else {
    target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }
}

// Scroll to a position in pixels from the top of the page.
function scrollToPosition(position) {
  if (lenis) {
    lenis.scrollTo(position, { duration: 1.1 });
  } else {
    window.scrollTo({ top: position, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
}

// ---------- 3D ----------

// Without WebGL: put a flat drawing of a vase in every stage anchor instead of the 3D pot.
function showFallbackDrawings() {
  document.body.classList.add('no-webgl');
  const path = buildSilhouettePath(finishedVaseShape, 400, 500, 0.12);
  document.querySelectorAll('[data-stage]').forEach((anchor) => {
    anchor.innerHTML = `
      <svg class="stage-fallback" viewBox="0 0 400 500" aria-hidden="true">
        <ellipse cx="200" cy="456" rx="110" ry="8" fill="#2B211B" opacity="0.12"/>
        <path d="${path}" fill="#B9A792" stroke="#2B211B" stroke-opacity="0.4" stroke-width="1.2"/>
      </svg>`;
  });
}

// Build the 3D stage, the pot and the small piece viewer. Returns null when 3D is not possible.
function setUpStage({ isMobile, reducedMotion }) {
  if (!isWebGLAvailable()) {
    return null;
  }
  try {
    const canvas = document.getElementById('stageCanvas');
    const stage = createStage(canvas, { sections: stageSections, isMobile, reducedMotion });
    const vase = createVase({ isMobile });
    stage.potHolder.add(vase.mesh);
    const viewer = createPieceViewer();
    return { stage, vase, viewer };
  } catch (error) {
    return null;
  }
}

/*
  The look director. "looks" has one function per section that returns what the pot
  should look like there: { shape, glaze, wetness, heat, firing }.
  - When the active section changes, its look is applied.
  - A section can call refresh(name) when its own look changes (for example while scrolling).
  Wetness, heat and firing are eased every frame, so nothing jumps.
*/
function createLookDirector(stage, vase, looks) {
  const current = { wetness: 0.85, heat: 0, firing: 1, temperature: 20, sweep: 0 };
  let target = { wetness: 0.85, heat: 0, firing: 1, temperature: 20, sweep: 0 };
  let activeName = null;

  function apply(name, { instant = false } = {}) {
    const getLook = looks[name];
    if (!getLook) {
      return;
    }
    const look = getLook();
    vase.setShape(look.shape, { instant, speed: look.morphSpeed || 6 });
    vase.setGlaze(look.glaze || rawClay, { instant });
    target = {
      wetness: look.wetness || 0,
      heat: look.heat || 0,
      firing: look.firing === undefined ? 1 : look.firing,
      temperature: look.temperature || 20,
      sweep: look.sweep || 0
    };
    if (instant) {
      Object.assign(current, target);
    }
  }

  stage.onSectionChange((name) => {
    activeName = name;
    apply(name);
  });

  stage.onFrame((deltaSeconds) => {
    const factor = dampingFactor(4, deltaSeconds);
    current.wetness = lerp(current.wetness, target.wetness, factor);
    // Heat follows quickly: the kiln section drives it directly with the scroll.
    current.heat = lerp(current.heat, target.heat, dampingFactor(10, deltaSeconds));
    current.firing = lerp(current.firing, target.firing, dampingFactor(8, deltaSeconds));
    current.temperature = lerp(current.temperature, target.temperature, dampingFactor(10, deltaSeconds));
    current.sweep = lerp(current.sweep, target.sweep, dampingFactor(10, deltaSeconds));
    vase.setWetness(current.wetness);
    vase.setTemperature(current.temperature);
    vase.setSweep(current.sweep);
    vase.setFiring(current.firing);
    stage.setHeat(current.heat);
    vase.update(deltaSeconds);
    const shape = vase.getShape();
    stage.setSubjectHeight(shape.height, Math.max(shape.footWidth, shape.bellyWidth * 0.8), vase.getWidestRadius());
  });

  return {
    // Re-apply a section's look, but only if that section is the one on screen.
    refresh(name) {
      if (name === activeName) {
        apply(name);
      }
    },
    applyNow(name) {
      activeName = name;
      apply(name, { instant: true });
    }
  };
}

// ---------- Start ----------

// Wait for the web fonts, but never longer than the given time.
function fontsReady(maxWait) {
  if (!document.fonts || !document.fonts.ready) {
    return Promise.resolve();
  }
  return Promise.race([document.fonts.ready, wait(maxWait)]);
}

async function start() {
  const isMobile = isMobileScreen();
  const reducedMotion = prefersReducedMotion();
  const hasMotionLibraries = Boolean(window.gsap && window.ScrollTrigger);
  const useMotion = hasMotionLibraries && !reducedMotion;
  const loader = createLoader();
  const startTime = performance.now();

  if (useMotion) {
    document.documentElement.classList.add('has-motion');
    setUpSmoothScrolling();
  }

  // 1. The 3D stage (or null when the browser cannot do 3D)
  const scene = setUpStage({ isMobile, reducedMotion });
  let director = null;

  // 2. Content that does not need any library
  initHeader({ scrollTo: scrollToElement });
  const contact = initContact();
  initCollection({
    viewer: scene ? scene.viewer : null,
    reducedMotion,
    onAskAbout: (message) => {
      contact.prefill(message);
      scrollToElement(contact.element);
    }
  });
  initWorkshops();
  initNewsletter();

  // 3. The sections that control the pot. Each one reports its look to the director.
  const process = initProcess({
    stageSettings: stageSections.process,
    isMobile,
    reducedMotion: !useMotion,
    onLookChange: () => director && director.refresh('process')
  });

  const glazesSection = initGlazesSection({
    canPin: useMotion,
    isMobile,
    scrollToPosition,
    onGlazeChange: (glaze) => {
      if (director) {
        director.refresh('glazes');
      }
      // Without 3D, colour the flat drawing in the glazes section instead.
      const flatPot = document.querySelector('.glazes__stage .stage-fallback path');
      if (flatPot) {
        flatPot.setAttribute('fill', glaze.colour);
      }
    }
  });

  const kiln = initKiln({
    canPin: useMotion,
    isMobile,
    onLookChange: () => director && director.refresh('kiln')
  });

  const makeYours = initMakeYours({
    hasWebGL: Boolean(scene),
    viewer: scene ? scene.viewer : null,
    nudgeRotation: scene ? scene.stage.nudgeRotation : null,
    onShapeChange: () => director && director.refresh('make')
  });

  if (scene) {
    const heroStep = processSteps[0];
    director = createLookDirector(scene.stage, scene.vase, {
      hero: () => ({
        shape: reducedMotion ? finishedVaseShape : heroStep.shape,
        wetness: reducedMotion ? 0 : 0.85
      }),
      process: () => ({ ...process.getLook(), morphSpeed: 9 }),
      glazes: () => ({ shape: finishedVaseShape, glaze: glazesSection.getActiveGlaze() }),
      kiln: () => {
        const kilnLook = kiln.getLook();
        return {
          shape: finishedVaseShape,
          // The glaze you clicked in the glazes section, or Celadon when you only scrolled past.
          glaze: kilnLook.glazed ? glazesSection.getChosenGlaze() : rawClay,
          heat: kilnLook.heat,
          firing: kilnLook.firing,
          temperature: kilnLook.temperature,
          sweep: kilnLook.sweep
        };
      },
      make: () => makeYours.getLook()
    });
    director.applyNow('hero');
    // Draw one frame now, so the scene is ready (shaders compiled) before the loader goes.
    scene.stage.renderOnce();
    scene.stage.start();
  } else {
    showFallbackDrawings();
    glazesSection.selectGlaze(glazesSection.getActiveIndex(), { force: true });
    // The make-yours tool draws its own flat pot; redraw it over the general fallback.
    makeYours.refresh();
  }

  // 4. Wait for the fonts (they change the line breaks of the headlines), at most about 4 seconds in total.
  await fontsReady(Math.max(3800 - (performance.now() - startTime), 300));

  let hero = null;
  if (useMotion) {
    hero = initReveals();
    window.ScrollTrigger.refresh();
  }
  if (useMotion && hasFinePointer()) {
    initCursor();
  }

  // Draw the collection pictures with the 3D code now, while the loader is still up,
  // so they are ready long before anyone scrolls down to them.
  if (scene) {
    renderCollectionImages(scene.viewer.renderImage);
  }

  // Keep the loader up for at least a short moment, so it does not flash.
  const elapsed = performance.now() - startTime;
  if (elapsed < 900 && !reducedMotion) {
    await wait(900 - elapsed);
  }
  await loader.finish();

  if (hero) {
    hero.playHero();
  }
  if (scene) {
    scene.stage.playIntro();
  }

  // Fonts or pictures can change the page height a little; let the scroll animations measure again.
  if (useMotion) {
    window.setTimeout(() => window.ScrollTrigger.refresh(), 1200);
  }
}

start();
