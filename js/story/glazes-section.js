/*
  glazes-section.js - the "(02) Glazes" section.
  It builds the five swatches from js/scene/glazes.js. You can pick a glaze in two ways:
  - by scrolling: the section is pinned for a while, and each part of that scroll is one glaze;
  - by clicking a swatch: the glaze changes and the page scrolls to that glaze's part,
    so scrolling and clicking always agree.
  Every change calls onGlazeChange; js/main.js connects that to the 3D vase, where the
  new glaze rises up the pot like a dip in the bucket.
*/

import { glazes, finishLabel, findGlaze } from '../scene/glazes.js';

export function initGlazesSection({ onGlazeChange, scrollToPosition, canPin, isMobile }) {
  const section = document.querySelector('.glazes');
  const list = document.getElementById('glazeList');
  const currentLabel = document.getElementById('glazeCurrent');
  let activeIndex = -1;
  let scrollTrigger = null;
  // The glaze the visitor clicked on themselves (null while they only scrolled).
  let pickedIndex = null;

  glazes.forEach((glaze, index) => {
    const item = document.createElement('li');
    item.innerHTML = `
      <button class="glaze-swatch" type="button" data-glaze-index="${index}" aria-pressed="false" style="--glaze-colour: ${glaze.colour}">
        <span class="glaze-swatch__dot" aria-hidden="true"></span>
        <span class="glaze-swatch__code mono">${glaze.code} · ${finishLabel(glaze)}</span>
        <span class="glaze-swatch__name">${glaze.name}</span>
        <span class="glaze-swatch__line">${glaze.line}</span>
      </button>
    `;
    list.append(item);
  });

  const buttons = Array.from(list.querySelectorAll('.glaze-swatch'));

  // Mark one glaze as chosen, update the label, and tell the 3D vase.
  function selectGlaze(index, { force = false } = {}) {
    if (index === activeIndex && !force) {
      return;
    }
    activeIndex = index;
    buttons.forEach((button, buttonIndex) => {
      button.setAttribute('aria-pressed', buttonIndex === index ? 'true' : 'false');
    });
    const glaze = glazes[index];
    currentLabel.textContent = glaze.code + ' ' + glaze.name + ' · ' + finishLabel(glaze);
    if (onGlazeChange) {
      onGlazeChange(glaze);
    }
  }

  // Which glaze belongs to a scroll progress between 0 and 1? Five equal parts.
  function glazeIndexAtProgress(progress) {
    return Math.min(glazes.length - 1, Math.floor(progress * glazes.length));
  }

  if (canPin) {
    scrollTrigger = window.ScrollTrigger.create({
      trigger: section,
      start: 'top top',
      end: () => '+=' + Math.round(window.innerHeight * (isMobile ? 2.2 : 3)),
      pin: true,
      anticipatePin: 1,
      onUpdate: (trigger) => selectGlaze(glazeIndexAtProgress(trigger.progress))
    });
  }

  list.addEventListener('click', (event) => {
    const button = event.target.closest('.glaze-swatch');
    if (!button) {
      return;
    }
    const index = Number(button.getAttribute('data-glaze-index'));
    pickedIndex = index;
    selectGlaze(index);

    // Scroll to the middle of this glaze's part of the pinned section.
    if (scrollTrigger && scrollToPosition) {
      const partLength = (scrollTrigger.end - scrollTrigger.start) / glazes.length;
      scrollToPosition(scrollTrigger.start + partLength * (index + 0.5));
    }
  });

  selectGlaze(canPin ? 0 : 1);

  return {
    selectGlaze,
    getActiveGlaze: () => glazes[activeIndex],
    // For the kiln: the clicked glaze, or Celadon (glossy, and the studio favourite) by default.
    getChosenGlaze: () => (pickedIndex === null ? findGlaze('GL-04') : glazes[pickedIndex]),
    getActiveIndex: () => activeIndex
  };
}
