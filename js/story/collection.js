/*
  collection.js - the "Work" section: the grid of six pieces and the side panel.
  It builds the grid from js/data/pieces.js. The pictures are not photos: when 3D works,
  js/scene/piece-viewer.js renders every piece from its shape numbers; when it does not,
  we draw a flat SVG outline from the same numbers (see buildSilhouettePath).
  Clicking a piece opens the side panel with its details and, if possible, the pot turning in 3D.
*/

import { pieces, formatPrice } from '../data/pieces.js';
import { findGlaze } from '../scene/glazes.js';
import { buildSilhouettePath } from '../scene/vase-shape.js';

let pieceViewer = null;

// A flat picture of a piece as an SVG image, used when there is no WebGL.
export function buildFallbackImage(piece, width = 800, height = 1000) {
  const glaze = findGlaze(piece.glaze);
  const path = buildSilhouettePath(piece.shape, width, height, 0.2);
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
      <rect width="100%" height="100%" fill="#F4EFE6"/>
      <ellipse cx="${width / 2}" cy="${height * 0.81}" rx="${width * 0.26}" ry="${height * 0.018}" fill="#2B211B" opacity="0.12"/>
      <path d="${path}" fill="${glaze.colour}" stroke="#2B211B" stroke-opacity="0.35" stroke-width="1.5"/>
    </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// Text for the screen reader and for search engines, describing the picture.
function describePiece(piece) {
  const glaze = findGlaze(piece.glaze);
  return piece.title + ', a ' + piece.type.toLowerCase() + ' in ' + glaze.name + ' glaze, ' + piece.size;
}

function buildPieceItem(piece) {
  const glaze = findGlaze(piece.glaze);
  const item = document.createElement('li');
  item.className = 'piece' + (piece.sold ? ' piece--sold' : '');
  item.setAttribute('data-reveal', '');

  item.innerHTML = `
    <button class="piece__button" type="button" data-piece="${piece.id}" aria-haspopup="dialog">
      <span class="piece__figure">
        <img class="piece__image" src="${buildFallbackImage(piece)}" alt="${describePiece(piece)}" width="800" height="1000" loading="lazy" decoding="async">
        ${piece.sold ? '<span class="piece__tag piece__tag--sold mono">Sold</span>' : ''}
        <span class="piece__number mono">Piece ${piece.number}</span>
      </span>
      <span class="piece__caption">
        <span class="piece__title">${piece.title} <em>— ${glaze.name}</em></span>
        <span class="piece__price">${formatPrice(piece.price)}</span>
        <span class="piece__specs mono">${piece.size} · ${piece.clay} · ${glaze.code}</span>
        <span class="piece__more mono"><span>${piece.sold ? 'Sold · see details' : 'View piece'} &rarr;</span></span>
      </span>
    </button>
  `;
  return item;
}

let reducedMotionPreferred = false;

// Called with a ready-made message when someone wants to reserve or ask about a piece.
let askAboutPiece = null;

export function initCollection({ viewer, reducedMotion = false, onAskAbout = null } = {}) {
  pieceViewer = viewer || null;
  askAboutPiece = onAskAbout;
  reducedMotionPreferred = reducedMotion;
  const grid = document.getElementById('workGrid');
  pieces.forEach((piece) => {
    grid.append(buildPieceItem(piece));
  });
  setUpPanel();
}

// Swap the flat SVG pictures for pictures rendered by the 3D code, one by one.
// Between two pictures we give the browser a moment, so scrolling stays smooth.
export async function renderCollectionImages(renderImage) {
  for (const piece of pieces) {
    const image = document.querySelector(`[data-piece="${piece.id}"] .piece__image`);
    if (!image) {
      continue;
    }
    // Match the picture to the shape of its frame (most are 4:5, one is wider).
    const frame = image.parentElement.getBoundingClientRect();
    const aspect = frame.width > 0 && frame.height > 0 ? frame.width / frame.height : 0.8;
    const height = 1000;
    const width = Math.round(height * aspect);
    await waitForIdle();
    const dataUrl = renderImage(piece, { width, height });
    if (dataUrl) {
      image.width = width;
      image.height = height;
      image.src = dataUrl;
    }
  }
}

// Wait until the browser has a quiet moment (or at most a short while).
function waitForIdle() {
  return new Promise((resolve) => {
    if (window.requestIdleCallback) {
      window.requestIdleCallback(() => resolve(), { timeout: 300 });
    } else {
      window.setTimeout(resolve, 60);
    }
  });
}

function setUpPanel() {
  const panel = document.getElementById('piecePanel');
  const view = document.getElementById('piecePanelView');
  const image = document.getElementById('piecePanelImage');
  const closeButton = document.getElementById('piecePanelClose');
  let lastButton = null;

  function fillPanel(piece) {
    const glaze = findGlaze(piece.glaze);
    document.getElementById('piecePanelNumber').textContent = 'Piece ' + piece.number + (piece.sold ? ' · Sold' : ' · Available');
    document.getElementById('piecePanelTitle').textContent = piece.title + ' — ' + glaze.name;
    document.getElementById('piecePanelNote').textContent = piece.note;
    document.getElementById('piecePanelPrice').textContent = formatPrice(piece.price);

    const specs = [
      ['Type', piece.type],
      ['Size', piece.size],
      ['Clay', piece.clay],
      ['Glaze', glaze.code + ' ' + glaze.name + ', ' + glaze.finish],
      ['Fired', 'Gas kiln, cone 10, 1240 °C']
    ];
    const specList = document.getElementById('piecePanelSpecs');
    specList.innerHTML = '';
    specs.forEach(([label, value]) => {
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value;
      specList.append(term, detail);
    });

    const action = document.getElementById('piecePanelAction');
    // The button leads to the contact form, with a message already written for you.
    if (piece.sold) {
      action.textContent = 'Ask about a similar one';
      action.dataset.message = 'Hi Noor, ' + piece.title + ' (no. ' + piece.number + ') is sold. Will you make something like it again?';
    } else {
      action.textContent = 'Reserve this piece';
      action.dataset.message = 'Hi Noor, I would like to reserve ' + piece.title + ' (no. ' + piece.number + ').';
    }

    // Start with the still picture; the live 3D view (if any) is placed on top of it.
    const gridImage = document.querySelector(`[data-piece="${piece.id}"] .piece__image`);
    image.src = gridImage ? gridImage.src : buildFallbackImage(piece);
    image.alt = describePiece(piece);
  }

  function openPanel(pieceId, button) {
    const piece = pieces.find((item) => item.id === pieceId);
    if (!piece) {
      return;
    }
    lastButton = button;
    fillPanel(piece);
    panel.classList.remove('is-closing');
    panel.showModal();
    document.body.classList.add('panel-open');
    if (pieceViewer) {
      pieceViewer.showLive(view, piece, { reducedMotion: reducedMotionPreferred });
    }
  }

  // Slide the panel out, then really close it.
  function closePanel() {
    if (!panel.open) {
      return;
    }
    panel.classList.add('is-closing');
    window.setTimeout(() => {
      panel.close();
    }, 420);
  }

  // Runs on every close, also when the Escape key closes the dialog.
  panel.addEventListener('close', () => {
    panel.classList.remove('is-closing');
    document.body.classList.remove('panel-open');
    if (pieceViewer) {
      pieceViewer.hideLive();
    }
    if (lastButton) {
      lastButton.focus();
    }
  });

  document.getElementById('workGrid').addEventListener('click', (event) => {
    const button = event.target.closest('[data-piece]');
    if (button) {
      openPanel(button.getAttribute('data-piece'), button);
    }
  });

  closeButton.addEventListener('click', closePanel);

  // Reserve / ask: close the panel, then let main.js fill in the contact form and scroll to it.
  document.getElementById('piecePanelAction').addEventListener('click', (event) => {
    if (!askAboutPiece) {
      return;
    }
    event.preventDefault();
    const message = event.currentTarget.dataset.message;
    lastButton = null;
    closePanel();
    window.setTimeout(() => askAboutPiece(message), 450);
  });

  panel.addEventListener('click', (event) => {
    if (event.target === panel) {
      closePanel();
    }
  });
}
