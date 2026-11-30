/*
  make-yours.js - the "(05) Make yours" tool.
  Five sliders (height, belly, belly position, neck, lip) and a glaze choice make a shape,
  which js/main.js shows on the big 3D pot. The tool also:
  - gives the pot a name and a number that follow from its shape (same shape, same number),
  - has a "Surprise me" button that picks random values that still look good,
  - saves a PNG picture of the pot (rendered by js/scene/piece-viewer.js),
  - lets you turn the pot by dragging over it.
  Without WebGL, the pot is drawn as a flat outline instead, and everything else still works.
*/

import { glazes, findGlaze } from '../scene/glazes.js';
import { buildSilhouettePath, completeShape } from '../scene/vase-shape.js';
import { clamp, lerp, padNumber, randomBetween } from '../utils/helpers.js';

// What each slider controls, its range in 3D units (1.0 = 30 cm), and how its value is written.
const sliderSettings = {
  height: {
    inputId: 'sliderHeight',
    min: 0.33,
    max: 1.33,
    format: (value) => Math.round(value * 30) + ' cm'
  },
  bellyWidth: {
    inputId: 'sliderBelly',
    min: 0.12,
    max: 0.42,
    format: (value) => 'Ø ' + Math.round(value * 60) + ' cm'
  },
  bellyPosition: {
    inputId: 'sliderBellyPosition',
    min: 0.2,
    max: 0.7,
    format: (value) => Math.round(value * 100) + '% up'
  },
  neckWidth: {
    inputId: 'sliderNeck',
    min: 0.03,
    max: 0.3,
    format: (value) => 'Ø ' + Math.round(value * 60) + ' cm'
  },
  lipFlare: {
    inputId: 'sliderLip',
    min: 0,
    max: 0.08,
    format: (value) => '+' + (value * 30).toFixed(1) + ' cm'
  }
};

// Turn the slider values (0 to 100) into a complete shape for vase-shape.js.
function shapeFromSliders(sliderValues) {
  const shape = {};
  Object.entries(sliderSettings).forEach(([key, settings]) => {
    shape[key] = lerp(settings.min, settings.max, sliderValues[key] / 100);
  });
  // The foot follows the belly: a wide pot needs a wider foot to stand well.
  shape.footWidth = clamp(shape.bellyWidth * 0.58, 0.08, 0.22);
  shape.wallThickness = 0.02;
  shape.footRing = 1;
  shape.throwingLines = 0.7;
  shape.lumpiness = 0;
  return completeShape(shape);
}

/*
  Give the pot a name, the way a potter would describe it in a price list:
  a size word, the glaze, and what kind of pot it is. For example "Tall Cobalt bottle".
*/
export function namePot(shape, glaze) {
  let kind = 'vase';
  if (shape.neckWidth < 0.07) {
    kind = 'bottle';
  } else if (shape.height < 0.55 && shape.neckWidth >= shape.bellyWidth * 0.85) {
    kind = shape.bellyWidth > 0.24 ? 'bowl' : 'beker';
  } else if (shape.neckWidth > 0.17) {
    kind = 'jar';
  }

  let size = '';
  if (shape.height > 1.05) {
    size = 'Tall';
  } else if (shape.bellyWidth > 0.33 && shape.height < 0.8) {
    size = 'Wide';
  } else if (shape.bellyWidth < 0.18) {
    size = 'Slim';
  } else if (shape.height < 0.5) {
    size = 'Little';
  } else if (shape.bellyPosition > 0.55) {
    size = 'Top-heavy';
  } else {
    size = 'Round';
  }

  return size + ' ' + glaze.name + ' ' + kind;
}

// A number from 0001 to 9999 that depends on the shape and glaze, so it feels like a real catalogue number.
export function numberPot(sliderValues, glaze) {
  const text = Object.values(sliderValues).map((value) => Math.round(value)).join('-') + glaze.code;
  let hash = 7;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % 9973;
  }
  return padNumber(hash + 1, 4);
}

export function initMakeYours({ onShapeChange, viewer, nudgeRotation, hasWebGL }) {
  const nameElement = document.getElementById('makerName');
  const swatchHolder = document.getElementById('makerSwatches');
  const stageArea = document.getElementById('makeStage');
  const sliderValues = {};
  let glaze = findGlaze('GL-07');

  // ---------- Sliders ----------

  // Show the value next to a slider and colour the track up to the handle.
  function updateSliderLook(key) {
    const settings = sliderSettings[key];
    const input = document.getElementById(settings.inputId);
    const output = document.getElementById(settings.inputId + 'Value');
    const realValue = lerp(settings.min, settings.max, sliderValues[key] / 100);
    output.textContent = settings.format(realValue);
    input.style.setProperty('--fill', input.value + '%');
    input.setAttribute('aria-valuetext', settings.format(realValue));
  }

  // Show the value you are changing next to the pot ("HEIGHT 32 CM"), and fade it out after a moment.
  const readout = document.getElementById('makerReadout');
  let readoutTimer = null;
  function showReadout(key) {
    const settings = sliderSettings[key];
    const label = document.querySelector('label[for="' + settings.inputId + '"]').textContent;
    readout.textContent = label + ' ' + settings.format(lerp(settings.min, settings.max, sliderValues[key] / 100));
    readout.classList.add('is-visible');
    window.clearTimeout(readoutTimer);
    readoutTimer = window.setTimeout(() => readout.classList.remove('is-visible'), 1400);
  }

  Object.entries(sliderSettings).forEach(([key, settings]) => {
    const input = document.getElementById(settings.inputId);
    sliderValues[key] = Number(input.value);
    updateSliderLook(key);
    input.addEventListener('input', () => {
      sliderValues[key] = Number(input.value);
      updateSliderLook(key);
      showReadout(key);
      changed();
    });
  });

  // ---------- Glaze swatches (real radio buttons, styled as colour dots) ----------

  glazes.forEach((item) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'maker-swatch';
    const id = 'makerGlaze' + item.code.replace('-', '');
    wrapper.innerHTML = `
      <input type="radio" name="makerGlaze" id="${id}" value="${item.code}" ${item.code === glaze.code ? 'checked' : ''}>
      <label for="${id}" style="--glaze-colour: ${item.colour}">
        <span class="maker-swatch__dot" aria-hidden="true"></span>
        <span class="maker-swatch__code mono">${item.name}</span>
      </label>
    `;
    swatchHolder.append(wrapper);
  });

  swatchHolder.addEventListener('change', (event) => {
    glaze = findGlaze(event.target.value);
    changed();
  });

  // ---------- Name, number and the flat drawing ----------

  function currentShape() {
    return shapeFromSliders(sliderValues);
  }

  function updateName() {
    const shape = currentShape();
    nameElement.querySelector('.make__number').textContent = 'No. ' + numberPot(sliderValues, glaze);
    nameElement.querySelector('.make__title').textContent = '“' + namePot(shape, glaze) + '”';
  }

  // Without WebGL, draw the pot as a flat outline in its glaze colour.
  function drawFlatPot() {
    const path = buildSilhouettePath(currentShape(), 400, 500, 0.12);
    stageArea.innerHTML = `
      <svg class="stage-fallback" viewBox="0 0 400 500" aria-hidden="true">
        <ellipse cx="200" cy="456" rx="110" ry="8" fill="#2B211B" opacity="0.12"/>
        <path d="${path}" fill="${glaze.colour}" stroke="#2B211B" stroke-opacity="0.4" stroke-width="1.2"/>
      </svg>`;
  }

  function changed() {
    updateName();
    if (!hasWebGL) {
      drawFlatPot();
    }
    if (onShapeChange) {
      onShapeChange();
    }
  }

  // ---------- Surprise me ----------

  // Random values, kept inside ranges that give a pot you would actually want on a shelf.
  function surprise() {
    const target = {
      height: randomBetween(15, 95),
      bellyWidth: randomBetween(25, 85),
      bellyPosition: randomBetween(15, 70),
      neckWidth: randomBetween(5, 75),
      lipFlare: randomBetween(0, 80)
    };
    // A narrow neck on a tall pot looks best with a lower belly.
    if (target.neckWidth < 25 && target.height > 60) {
      target.bellyPosition = Math.min(target.bellyPosition, 45);
    }
    glaze = glazes[Math.floor(Math.random() * glazes.length)];
    document.getElementById('makerGlaze' + glaze.code.replace('-', '')).checked = true;

    // Slide the handles to their new place, so you can see what changed.
    const start = { ...sliderValues };
    const tweenState = { amount: 0 };
    const applyAmount = () => {
      Object.keys(sliderSettings).forEach((key) => {
        sliderValues[key] = lerp(start[key], target[key], tweenState.amount);
        document.getElementById(sliderSettings[key].inputId).value = String(Math.round(sliderValues[key]));
        updateSliderLook(key);
      });
      changed();
    };
    if (window.gsap && document.documentElement.classList.contains('has-motion')) {
      window.gsap.to(tweenState, { amount: 1, duration: 0.9, ease: 'power3.inOut', onUpdate: applyAmount });
    } else {
      tweenState.amount = 1;
      applyAmount();
    }
  }

  document.getElementById('surpriseButton').addEventListener('click', surprise);

  // ---------- Save image ----------

  // Draw the pot picture plus a small caption into one PNG, and download it.
  async function saveImage() {
    const width = 1200;
    const height = 1500;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.fillStyle = '#F4EFE6';
    context.fillRect(0, 0, width, height);

    const piece = { shape: currentShape(), glaze: glaze.code };
    if (viewer) {
      const image = new Image();
      image.src = viewer.renderImage(piece, { width, height: 1300, background: true, type: 'image/png' });
      await image.decode();
      context.drawImage(image, 0, 0, width, 1300);
    } else {
      const path = new Path2D(buildSilhouettePath(piece.shape, width, 1300, 0.16));
      context.fillStyle = glaze.colour;
      context.fill(path);
    }

    // Caption: number, name, and the studio, in the site's fonts.
    const number = 'No. ' + numberPot(sliderValues, glaze);
    const title = '“' + namePot(piece.shape, glaze) + '”';
    context.fillStyle = '#2B211B';
    context.fillRect(70, 1300, width - 140, 1);
    context.font = '500 22px "IBM Plex Mono", monospace';
    context.fillStyle = '#6E6458';
    context.fillText(number.toUpperCase() + '  ·  ' + glaze.code, 70, 1350);
    context.textAlign = 'right';
    context.fillText('STUDIO DRAAI  ·  AMSTERDAM-NOORD', width - 70, 1350);
    context.textAlign = 'left';
    context.font = '400 64px Zodiak, Georgia, serif';
    context.fillStyle = '#2B211B';
    context.fillText(title, 66, 1432);

    const link = document.createElement('a');
    link.download = 'studio-draai-' + number.replace('No. ', 'no-') + '.png';
    link.href = canvas.toDataURL('image/png');
    document.body.append(link);
    link.click();
    link.remove();
  }

  document.getElementById('saveImageButton').addEventListener('click', saveImage);

  // ---------- Drag to turn the pot ----------

  let isDragging = false;
  let lastX = 0;
  let lastTime = 0;

  stageArea.addEventListener('pointerdown', (event) => {
    if (!nudgeRotation) {
      return;
    }
    isDragging = true;
    lastX = event.clientX;
    lastTime = event.timeStamp;
    stageArea.classList.add('is-dragging');
    document.getElementById('cursor').classList.add('is-dragging');
    stageArea.setPointerCapture(event.pointerId);
  });

  stageArea.addEventListener('pointermove', (event) => {
    if (!isDragging) {
      return;
    }
    const movement = event.clientX - lastX;
    const seconds = Math.max((event.timeStamp - lastTime) / 1000, 0.001);
    lastX = event.clientX;
    lastTime = event.timeStamp;
    // Turn the pot with the finger, and remember the speed so it keeps turning a bit after letting go.
    nudgeRotation(movement * 0.012, clamp((movement * 0.012) / seconds, -12, 12));
  });

  function stopDragging() {
    isDragging = false;
    stageArea.classList.remove('is-dragging');
    document.getElementById('cursor').classList.remove('is-dragging');
  }

  stageArea.addEventListener('pointerup', stopDragging);
  stageArea.addEventListener('pointercancel', stopDragging);

  changed();

  return {
    getLook: () => ({ shape: currentShape(), glaze, morphSpeed: 10 }),
    refresh: changed
  };
}
