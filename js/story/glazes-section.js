/*
  glazes-section.js - the "(02) Glazes" section.
  It builds the five swatches from js/scene/glazes.js. Picking a swatch (by clicking, or
  by scrolling through the pinned section) calls onGlazeChange, which js/main.js connects
  to the 3D vase so the new glaze rises up the pot like a dip in the bucket.
*/

import { glazes, finishLabel } from '../scene/glazes.js';

export function initGlazesSection({ onGlazeChange, onSwatchClick } = {}) {
  const list = document.getElementById('glazeList');
  const currentLabel = document.getElementById('glazeCurrent');
  let activeIndex = 1;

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
  function selectGlaze(index) {
    if (index === activeIndex && buttons[index].getAttribute('aria-pressed') === 'true') {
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

  list.addEventListener('click', (event) => {
    const button = event.target.closest('.glaze-swatch');
    if (!button) {
      return;
    }
    const index = Number(button.getAttribute('data-glaze-index'));
    selectGlaze(index);
    if (onSwatchClick) {
      onSwatchClick(index);
    }
  });

  selectGlaze(activeIndex);

  return {
    selectGlaze,
    getActiveGlaze: () => glazes[activeIndex],
    getActiveIndex: () => activeIndex
  };
}
