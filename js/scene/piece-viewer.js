/*
  piece-viewer.js - a small second 3D renderer for single pieces.
  It has three jobs:
  1. Render a still picture of every collection piece when the page loads (there are no photos).
  2. Show one piece turning in the side panel when you open it in the collection.
  3. Render a picture of the pot you shaped in "Design your own", for the Save image button.
  It uses the same vase code (vase.js) as the big stage, so a piece looks the same everywhere.
  The main stage (stage.js) keeps its own renderer; this one only draws when it is needed.
*/

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createVase } from './vase.js';
import { completeShape, outsideRadiusAt, profileDetail } from './vase-shape.js';

const backgroundColour = new THREE.Color('#F4EFE6');

// A soft dark blot under the pot, so it stands on the table instead of floating above it.
function createTableShadow() {
  const size = 256;
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = size;
  shadowCanvas.height = size;
  const context = shadowCanvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(30, 20, 14, 0.5)');
  gradient.addColorStop(0.5, 'rgba(30, 20, 14, 0.2)');
  gradient.addColorStop(1, 'rgba(30, 20, 14, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(shadowCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.001;
  return mesh;
}

/*
  A pulled handle for the jug: a tube that follows a curve from the shoulder,
  out and down, back to the lower body. Built in the pot's own coordinates,
  so the glaze rules in the shader (foot, dip line) work on it too.
*/
function createHandleGeometry(shape) {
  const full = completeShape(shape);
  const topHeight = full.height * 0.78;
  const bottomHeight = full.height * 0.36;
  const topRadius = outsideRadiusAt(full, 0.78) - 0.006;
  const bottomRadius = outsideRadiusAt(full, 0.36) - 0.006;
  const reach = Math.max(topRadius, bottomRadius) + full.height * 0.2;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-topRadius, topHeight, 0),
    new THREE.Vector3(-(topRadius + reach) / 2 - 0.03, topHeight + 0.035, 0),
    new THREE.Vector3(-reach, topHeight - 0.04, 0),
    new THREE.Vector3(-reach + 0.01, (topHeight + bottomHeight) / 2 - 0.02, 0),
    new THREE.Vector3(-(bottomRadius + reach) / 2, bottomHeight + 0.01, 0),
    new THREE.Vector3(-bottomRadius, bottomHeight, 0)
  ]);
  const geometry = new THREE.TubeGeometry(curve, 48, 0.018, 12, false);
  // Flatten the round tube a little: real pulled handles are oval, not round.
  geometry.scale(1, 1, 1.5);
  return geometry;
}

export function createPieceViewer() {
  const canvas = document.createElement('canvas');
  canvas.className = 'piece-viewer-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  // No built-in antialiasing: we draw bigger than needed and scale down instead ("supersampling"),
  // which gives smooth edges and works the same on every graphics card.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(24, 0.8, 0.1, 50);

  // Same studio light as the main stage: warm window light from the left, soft fill.
  scene.add(new THREE.HemisphereLight('#fff1e0', '#4a3b30', 0.42));
  const keyLight = new THREE.DirectionalLight('#ffe2c2', 1.35);
  keyLight.position.set(-3, 4.5, 3);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.camera.left = -1.5;
  keyLight.shadow.camera.right = 1.5;
  keyLight.shadow.camera.top = 1.5;
  keyLight.shadow.camera.bottom = -1.5;
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight('#dfe6ff', 0.5);
  rimLight.position.set(4, 1.5, -2);
  scene.add(rimLight);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.ShadowMaterial({ color: '#2B211B', opacity: 0.16 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const tableShadow = createTableShadow();
  scene.add(tableShadow);

  // Room for up to two pots (for the set of two cups). They share one turning group.
  const turntable = new THREE.Group();
  scene.add(turntable);
  const vases = [createVase({ detailLevel: profileDetail.desktop }), createVase({ detailLevel: profileDetail.desktop })];
  vases.forEach((vase) => turntable.add(vase.mesh));
  let handleMesh = null;

  let liveFrame = null;
  let liveContainer = null;
  let dragVelocity = 0;
  let isDragging = false;
  let lastPointerX = 0;
  const clock = new THREE.Clock();

  // Put a piece on the turntable: its shape, glaze, how many, and a handle if it has one.
  function setPiece(piece) {
    const count = piece.count || 1;
    const shape = completeShape(piece.shape);
    let widest = 0;
    for (let height = 0; height <= 1; height += 0.05) {
      widest = Math.max(widest, outsideRadiusAt(shape, height));
    }
    const gap = widest * 0.35;

    vases.forEach((vase, index) => {
      const isUsed = index < count;
      vase.mesh.visible = isUsed;
      if (!isUsed) {
        return;
      }
      vase.setShape(shape, { instant: true });
      vase.setGlaze(piece.glaze, { instant: true });
      vase.setWetness(0);
      vase.setTemperature(20);
      vase.setFiring(1);
      // Two cups stand side by side, one a little behind and turned.
      const offset = count > 1 ? (index === 0 ? -1 : 1) * (widest + gap / 2) : 0;
      vase.mesh.position.set(offset, 0, count > 1 && index === 1 ? -widest * 0.6 : 0);
      vase.mesh.rotation.y = index * 1.7;
    });

    if (handleMesh) {
      handleMesh.removeFromParent();
      handleMesh.geometry.dispose();
      handleMesh = null;
    }
    if (piece.handle) {
      handleMesh = new THREE.Mesh(createHandleGeometry(shape), vases[0].mesh.material);
      handleMesh.castShadow = true;
      vases[0].mesh.add(handleMesh);
    }

    turntable.rotation.y = 0.5;
    const width = count * widest * 2 + (count - 1) * gap;
    // The soft table shadow is a bit wider than the foot, and wider still for two cups.
    tableShadow.scale.set(width * 1.35, Math.max(widest * 2.2, width * 0.6), 1);
    return { width, height: shape.height + 0.03, count };
  }

  // Move the camera so the piece fits nicely in the picture, looking slightly down.
  function frameCamera(size, aspect) {
    camera.aspect = aspect;
    const verticalHalfAngle = THREE.MathUtils.degToRad(camera.fov / 2);
    const fitHeight = (size.height * 1.55) / 2 / Math.tan(verticalHalfAngle);
    const fitWidth = (size.width * 1.3) / 2 / Math.tan(verticalHalfAngle) / aspect;
    const distance = Math.max(fitHeight, fitWidth, 1.2);
    const lookHeight = size.height * 0.46;
    const elevation = 0.24;
    camera.position.set(0, lookHeight + Math.sin(elevation) * distance, Math.cos(elevation) * distance);
    camera.lookAt(0, lookHeight, 0);
    camera.updateProjectionMatrix();
    floor.material.opacity = 0.16;
  }

  /*
    Render one still picture of a piece and return it as an image (a data URL).
    options.width / options.height are the picture size in pixels.
    options.background: true paints the bone colour behind the pot (for the grid).
  */
  function renderImage(piece, { width = 720, height = 900, background = true, tone = null, type = 'image/jpeg' } = {}) {
    const size = setPiece(piece);
    const supersample = 1.5;
    renderer.setPixelRatio(1);
    renderer.setSize(Math.round(width * supersample), Math.round(height * supersample), false);
    scene.background = background ? (tone ? new THREE.Color(tone) : backgroundColour) : null;
    frameCamera(size, width / height);
    renderer.render(scene, camera);

    // Scale the big render down onto a normal 2D canvas; this smooths the edges.
    const output = document.createElement('canvas');
    output.width = width;
    output.height = height;
    const context = output.getContext('2d');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(canvas, 0, 0, width, height);
    return output.toDataURL(type, 0.9);
  }

  // How fast the live view turns, in radians per second (the cards turn a little faster).
  let liveSpin = 0.45;
  let liveMaxPixelRatio = 3;

  // The live loop: turn slowly, and follow the mouse or finger when dragged.
  function renderLive() {
    const deltaSeconds = Math.min(clock.getDelta(), 1 / 20);
    if (!isDragging) {
      dragVelocity *= Math.exp(-2.5 * deltaSeconds);
      turntable.rotation.y += (liveSpin + dragVelocity) * deltaSeconds;
    }
    renderer.render(scene, camera);
    liveFrame = window.requestAnimationFrame(renderLive);
  }

  function resizeLive() {
    if (!liveContainer) {
      return;
    }
    const rect = liveContainer.getBoundingClientRect();
    // At least twice the screen pixels, so the browser's scaling smooths the edges.
    renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio * 1.5, 2), liveMaxPixelRatio));
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
  }

  function onPointerDown(event) {
    isDragging = true;
    lastPointerX = event.clientX;
    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event) {
    if (!isDragging) {
      return;
    }
    const movement = event.clientX - lastPointerX;
    lastPointerX = event.clientX;
    turntable.rotation.y += movement * 0.01;
    dragVelocity = movement * 0.6;
  }

  function onPointerUp() {
    isDragging = false;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  return {
    renderImage,

    /*
      Start showing a piece turning inside a container element: the side panel, or a
      collection card while the mouse is over it. Options:
        tone: paint this background colour (cards), or leave it see-through (panel);
        spin: turning speed; maxPixelRatio: lower for the cards, which are big.
    */
    showLive(container, piece, { reducedMotion = false, tone = null, spin = 0.45, maxPixelRatio = 3 } = {}) {
      if (liveContainer && liveContainer !== container) {
        liveContainer.classList.remove('has-live-view');
      }
      liveContainer = container;
      liveSpin = spin;
      liveMaxPixelRatio = maxPixelRatio;
      dragVelocity = 0;
      container.append(canvas);
      container.classList.add('has-live-view');
      const size = setPiece(piece);
      scene.background = tone ? new THREE.Color(tone) : null;
      resizeLive();
      frameCamera(size, camera.aspect);
      clock.getDelta();
      window.cancelAnimationFrame(liveFrame);
      if (reducedMotion) {
        renderer.render(scene, camera);
      } else {
        renderLive();
      }
      window.addEventListener('resize', resizeLive);
    },

    // Is the live view showing inside this container right now?
    isShowingIn(container) {
      return liveContainer === container;
    },

    // Stop the live view and take the canvas out of the panel.
    hideLive() {
      window.cancelAnimationFrame(liveFrame);
      liveFrame = null;
      window.removeEventListener('resize', resizeLive);
      if (liveContainer) {
        liveContainer.classList.remove('has-live-view');
      }
      canvas.remove();
      liveContainer = null;
    }
  };
}
