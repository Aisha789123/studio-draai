/*
  kiln.js - the "(03) Two days in the fire" section.
  The section is dark (see css/sections.css), and while you scroll (it is pinned) the kiln goes through
  a real firing schedule. The scroll is split into four parts:
    1. Bisque firing: the bare clay pot heats up to 1000 °C and starts to glow.
    2. Glazing: the kiln cools, and the pot gets dipped in (still chalky) glaze.
    3. Glaze firing: up to 1240 °C, cone 10. The glaze melts into glass.
    4. Cooling: the glow fades and the finished glaze appears.
  This file updates the big temperature number, the hour counter and the timeline, and
  tells js/main.js what the pot should look like (glaze, heat, firing) at every moment.
*/

import { clamp, inverseLerp, lerp, padNumber, smoothstep, prefersReducedMotion } from '../utils/helpers.js';
import { temperatureToGlowColour, flickerAt } from '../scene/kiln-fire.js';

const roomTemperature = 20;
const bisqueTemperature = 1000;
const glazeTemperature = 1240;

// Where each part of the story starts and ends, as a fraction of the scroll (0 to 1).
const parts = {
  bisque: { start: 0, end: 0.27 },
  glazing: { start: 0.27, end: 0.37 },
  glaze: { start: 0.37, end: 0.7 },
  cooling: { start: 0.7, end: 1 }
};

// How many hours each firing takes, for the hour counter.
const hours = { bisque: 9, glaze: 11, cooling: 36 };

/*
  Work out everything about the kiln at a given scroll progress:
  the temperature, which part we are in, how far into that part, and what the pot looks like.
*/
function kilnStateAtProgress(progress) {
  const p = clamp(progress, 0, 1);

  if (p < parts.bisque.end) {
    // Heating up slowly at first, then faster (like a real firing curve)
    const amount = inverseLerp(parts.bisque.start, parts.bisque.end, p);
    return {
      part: 'bisque',
      partProgress: amount,
      temperature: lerp(roomTemperature, bisqueTemperature, Math.pow(amount, 1.3)),
      hour: amount * hours.bisque,
      glazed: false,
      firing: 1
    };
  }

  if (p < parts.glazing.end) {
    // The kiln cools down, the pot comes out and gets dipped in raw glaze.
    const amount = inverseLerp(parts.glazing.start, parts.glazing.end, p);
    return {
      part: 'glazing',
      partProgress: amount,
      temperature: lerp(bisqueTemperature, roomTemperature, smoothstep(0, 0.6, amount)),
      hour: hours.bisque,
      glazed: amount > 0.5,
      firing: 0
    };
  }

  if (p < parts.glaze.end) {
    const amount = inverseLerp(parts.glaze.start, parts.glaze.end, p);
    const temperature = lerp(roomTemperature, glazeTemperature, Math.pow(amount, 1.15));
    return {
      part: 'glaze',
      partProgress: amount,
      temperature,
      hour: amount * hours.glaze,
      glazed: true,
      // The glaze melts in the last stretch before the top temperature.
      firing: smoothstep(1150, 1240, temperature)
    };
  }

  // Cooling: fast at first, then slower and slower.
  const amount = inverseLerp(parts.cooling.start, parts.cooling.end, p);
  return {
    part: 'cooling',
    partProgress: amount,
    temperature: lerp(glazeTemperature, 60, 1 - Math.pow(1 - amount, 2.2)),
    hour: hours.glaze + amount * hours.cooling,
    glazed: true,
    firing: 1
  };
}

// Visible glow starts around 550 °C (dull red) and is brightest at the top temperature.
function heatFromTemperature(temperature) {
  return smoothstep(520, glazeTemperature, temperature);
}

/*
  Keep the dark curtain exactly behind the kiln section, and light it from behind the pot.
  Every frame we measure where the section is on screen and cut the fixed dark layer to that
  band with clip-path. The section's edge and the dark edge are always the same line, so there
  is never a grey mix. getTemperature tells us how hot it is, for the warm glow behind the pot:
  a radial gradient that grows with the heat and flickers a little, like flames moving.
*/
function followWithCurtain(section, getTemperature) {
  const curtain = document.getElementById('darkCurtain');
  const anchor = section.querySelector('.kiln__stage');
  if (!curtain) {
    return;
  }
  const stillFlames = prefersReducedMotion();
  const startTime = performance.now();
  let lastClip = '';

  function update() {
    const rect = section.getBoundingClientRect();
    const top = Math.max(0, Math.min(window.innerHeight, rect.top));
    const bottom = Math.max(0, Math.min(window.innerHeight, window.innerHeight - rect.bottom));
    const clip = 'inset(' + top.toFixed(1) + 'px 0px ' + bottom.toFixed(1) + 'px 0px)';
    if (clip !== lastClip) {
      curtain.style.clipPath = clip;
      lastClip = clip;
    }
    if (top >= window.innerHeight || bottom >= window.innerHeight) {
      return;
    }

    // The glow: centred a bit below the middle of the pot's box, sized and coloured by the heat.
    const glow = temperatureToGlowColour(getTemperature());
    const flicker = stillFlames ? 1 : flickerAt((performance.now() - startTime) / 1000);
    const box = anchor.getBoundingClientRect();
    const size = Math.max(box.width, box.height) * (0.45 + 0.55 * glow.strength) * (0.95 + 0.05 * flicker);
    curtain.style.setProperty('--glow-x', (box.left + box.width / 2).toFixed(0) + 'px');
    curtain.style.setProperty('--glow-y', (box.top + box.height * 0.6).toFixed(0) + 'px');
    curtain.style.setProperty('--glow-size', size.toFixed(0) + 'px');
    curtain.style.setProperty('--glow-alpha', (glow.strength * 0.55 * flicker).toFixed(3));
    curtain.style.setProperty('--glow-colour', glow.colour.getStyle());
  }

  if (window.gsap) {
    window.gsap.ticker.add(update);
  } else {
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
  }
  update();
}

/*
  The colour of the big temperature number: cream while cold, then warming up to the colour
  of the fire (orange around 1000 °C, yellow at the top). The mixing itself is done in CSS
  (color-mix); here we give it the fire colour and how much of it to use.
*/
function setTemperatureTextColour(element, degrees) {
  const glow = temperatureToGlowColour(Math.max(degrees, 700));
  element.style.setProperty('--temp-glow', glow.colour.getStyle());
  element.style.setProperty('--temp-amount', smoothstep(560, 950, degrees).toFixed(3));
}

export function initKiln({ onLookChange, canPin, isMobile }) {
  const section = document.querySelector('.kiln');
  const temperatureText = document.getElementById('kilnTemp');
  const hourText = document.getElementById('kilnHour');
  const timelineItems = Array.from(document.querySelectorAll('#kilnTimeline li'));
  let state = kilnStateAtProgress(1);
  followWithCurtain(section, () => state.temperature);


  // Update the numbers and the timeline on the page.
  function updateText() {
    const rounded = Math.round(state.temperature / 5) * 5;
    temperatureText.textContent = String(Math.max(rounded, roomTemperature));
    section.style.setProperty('--heat', heatFromTemperature(state.temperature).toFixed(3));
    setTemperatureTextColour(section, state.temperature);

    const labels = {
      bisque: 'Bisque firing · hour ' + padNumber(state.hour, 2),
      glazing: 'Out of the kiln · dipping in glaze',
      glaze: 'Glaze firing · hour ' + padNumber(state.hour, 2) + ' · cone 10',
      cooling: 'Cooling · hour ' + padNumber(state.hour, 2) + ' · door stays shut'
    };
    hourText.textContent = labels[state.part];

    // Each timeline line fills up while its part is happening, and stays full afterwards.
    const order = ['bisque', 'glaze', 'cooling'];
    const currentOrder = state.part === 'glazing' ? 0.5 : order.indexOf(state.part);
    timelineItems.forEach((item, index) => {
      let fill = 0;
      if (index < currentOrder) {
        fill = 1;
      } else if (index === currentOrder) {
        fill = state.partProgress;
      }
      item.style.setProperty('--phase-progress', fill.toFixed(3));
      item.classList.toggle('is-active', index === currentOrder);
    });
  }

  function setProgress(progress) {
    state = kilnStateAtProgress(progress);
    updateText();
    onLookChange();
  }

  if (canPin) {
    window.ScrollTrigger.create({
      trigger: section,
      start: 'top top',
      end: () => '+=' + Math.round(window.innerHeight * (isMobile ? 3 : 4.2)),
      pin: true,
      scrub: true,
      anticipatePin: 1,
      onUpdate: (trigger) => setProgress(trigger.progress)
    });
    setProgress(0);
  } else {
    // No scroll story: show the finished result straight away.
    section.classList.add('is-static');
    setProgress(1);
  }

  return {
    // What the pot looks like right now in the kiln.
    getLook: () => ({
      glazed: state.glazed,
      heat: heatFromTemperature(state.temperature),
      firing: state.firing,
      temperature: state.temperature,
      // The reveal: a soft light sweep over the finished glaze near the end of the cooling.
      sweep: state.part === 'cooling' ? smoothstep(0.55, 0.92, state.partProgress) : 0
    })
  };
}
