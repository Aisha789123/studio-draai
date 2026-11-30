/*
  stage.js - the 3D "studio": renderer, camera, lights, the potter's wheel and the floor.
  There is one WebGL canvas for the whole page, fixed behind the content. Each section has
  an empty box with data-stage="..." (a "stage anchor") in its layout. Every frame we look
  for the anchor that is most on screen, and glide the pot and wheel to that box.
  So the pot follows the page as you scroll, and the layout (CSS) decides where it sits.
  js/scene/vase.js makes the pot itself; js/main.js puts it on this stage.
*/

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, lerp, dampingFactor } from '../utils/helpers.js';

// Camera settings. The camera looks straight ahead; the pot group is tilted towards it instead,
// which keeps the maths for "put the pot inside this box on the page" simple.
const cameraDistance = 10;
const cameraFieldOfView = 30;
const potTilt = 0.24; // radians, about 14 degrees: enough to look into the pot

// The size of the "composition" (pot plus wheel) in 3D units, used to fit it inside an anchor box.
// Its height depends on the pot: a tall pot needs more room than a lump (see fitComposition).
const compositionWidth = 1.6;
const compositionBottom = -0.22;

// How far (in CSS pixels) an anchor box must be outside the window before the pot counts as
// "off screen". It is generous, because the shadow and the kiln glow reach beyond the box.
const offscreenMargin = 260;

// Height of the wheel head. The pot stands on top of it.
const wheelHeadHeight = 0.06;

// Can this browser draw WebGL at all? If not, js/main.js shows flat drawings instead.
export function isWebGLAvailable() {
  try {
    const testCanvas = document.createElement('canvas');
    const context = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    return Boolean(window.WebGLRenderingContext && context);
  } catch (error) {
    return false;
  }
}

/*
  A round texture for the top of the wheel head: dark metal with faint rings and some
  smears of wet clay (slip). Because it has marks, you can actually see the wheel spin.
*/
function createWheelTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const centre = size / 2;

  context.fillStyle = '#3a3532';
  context.fillRect(0, 0, size, size);

  // Faint turned rings, like on a real aluminium wheel head
  for (let radius = 12; radius < centre; radius += 9) {
    context.strokeStyle = 'rgba(255, 245, 230, ' + (0.03 + Math.random() * 0.04) + ')';
    context.lineWidth = 1 + Math.random() * 1.5;
    context.beginPath();
    context.arc(centre, centre, radius, 0, Math.PI * 2);
    context.stroke();
  }

  // Slip smears: short curved strokes in clay colour, following the direction of spinning
  for (let index = 0; index < 26; index += 1) {
    const radius = 60 + Math.random() * (centre - 80);
    const start = Math.random() * Math.PI * 2;
    const length = 0.2 + Math.random() * 0.9;
    context.strokeStyle = 'rgba(185, 167, 146, ' + (0.15 + Math.random() * 0.3) + ')';
    context.lineWidth = 2 + Math.random() * 9;
    context.lineCap = 'round';
    context.beginPath();
    context.arc(centre, centre, radius, start, start + length);
    context.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// A soft round orange glow, drawn on a canvas, used behind the pot in the kiln.
function createGlowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 140, 60, 0.85)');
  gradient.addColorStop(0.35, 'rgba(217, 98, 43, 0.45)');
  gradient.addColorStop(0.7, 'rgba(140, 40, 15, 0.12)');
  gradient.addColorStop(1, 'rgba(80, 20, 5, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/*
  The potter's wheel: a round spinning head on top, and a wide splash pan around it
  (the plastic tub that catches the water and slip).
*/
function createWheel() {
  const wheel = new THREE.Group();

  const headMaterialSide = new THREE.MeshStandardMaterial({ color: '#2d2926', roughness: 0.45, metalness: 0.6, transparent: true });
  const headMaterialTop = new THREE.MeshStandardMaterial({
    map: createWheelTexture(),
    roughness: 0.55,
    metalness: 0.35,
    transparent: true
  });
  const head = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.48, wheelHeadHeight, 96, 1),
    [headMaterialSide, headMaterialTop, headMaterialSide]
  );
  head.position.y = -wheelHeadHeight / 2;
  head.castShadow = true;
  head.receiveShadow = true;

  // The splash pan profile, spun around like a pot: a shallow open tub.
  const panProfile = [
    new THREE.Vector2(0, -0.17),
    new THREE.Vector2(0.62, -0.17),
    new THREE.Vector2(0.69, -0.15),
    new THREE.Vector2(0.73, -0.08),
    new THREE.Vector2(0.74, -0.045),
    new THREE.Vector2(0.765, -0.04),
    new THREE.Vector2(0.775, -0.055),
    new THREE.Vector2(0.76, -0.11),
    new THREE.Vector2(0.7, -0.2),
    new THREE.Vector2(0, -0.2)
  ];
  const panMaterial = new THREE.MeshStandardMaterial({
    color: '#6b6058',
    roughness: 0.7,
    metalness: 0,
    side: THREE.DoubleSide,
    transparent: true
  });
  const pan = new THREE.Mesh(new THREE.LatheGeometry(panProfile, 96), panMaterial);
  pan.receiveShadow = true;
  pan.castShadow = true;

  wheel.add(pan);
  return { wheel, head, materials: [headMaterialSide, headMaterialTop, panMaterial] };
}

/*
  createStage builds everything and starts nothing yet. Call start() to begin drawing.
  options:
    sections: settings per anchor name, for example { hero: { wheel: 1, spin: 1.4, zoom: 1 } }
    isMobile: lighter settings for phones
    reducedMotion: no spinning and no gliding
*/
export function createStage(canvas, options) {
  const { sections, isMobile, reducedMotion } = options;

  // ---------- Renderer ----------
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(cameraFieldOfView, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0, cameraDistance);

  // Soft reflections from a simple virtual room. This is what makes glossy glazes look like glass.
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const environmentTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environmentTexture;
  pmremGenerator.dispose();

  // ---------- Groups ----------
  // anchorGroup: moved and scaled to sit inside the active anchor box
  //   tiltGroup: leans back a little so we look slightly down into the pot
  //     spinGroup: turns round, holds the wheel head and the pot
  const anchorGroup = new THREE.Group();
  const tiltGroup = new THREE.Group();
  const spinGroup = new THREE.Group();
  tiltGroup.rotation.x = potTilt;
  anchorGroup.add(tiltGroup);
  tiltGroup.add(spinGroup);
  scene.add(anchorGroup);

  // The pot sits in its own group, so it can be lifted onto the wheel or lowered onto the floor.
  const potHolder = new THREE.Group();
  spinGroup.add(potHolder);

  // ---------- Wheel and floor ----------
  const { wheel, head, materials: wheelMaterials } = createWheel();
  tiltGroup.add(wheel);
  spinGroup.add(head);

  // The floor is invisible except for the shadow that falls on it.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 12),
    new THREE.ShadowMaterial({ color: '#2B211B', opacity: 0.2 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.205;
  floor.receiveShadow = true;
  tiltGroup.add(floor);

  // ---------- Lights ----------
  // Like a studio with one big window: a warm key light from the side, and a low soft fill.
  const hemisphereLight = new THREE.HemisphereLight('#fff1e0', '#4a3b30', 0.38);
  scene.add(hemisphereLight);

  const keyLight = new THREE.DirectionalLight('#ffe2c2', 1.3);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 6;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const rimLight = new THREE.DirectionalLight('#dfe6ff', 0.6);
  scene.add(rimLight);

  // Kiln light: an orange light that only shines while the pot is hot.
  const kilnLight = new THREE.PointLight('#ff7a33', 0, 0, 1.6);
  scene.add(kilnLight);

  // Glow behind the pot in the kiln.
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: createGlowTexture(), transparent: true, depthWrite: false, opacity: 0 })
  );
  glow.position.set(0, 0.5, -0.9);
  glow.scale.set(3.4, 3.4, 1);
  glow.renderOrder = -1;
  tiltGroup.add(glow);

  // ---------- State ----------
  const anchors = Array.from(document.querySelectorAll('[data-stage]'));
  const frameCallbacks = [];
  const sectionCallbacks = [];
  const clock = new THREE.Clock();
  let activeSection = null;
  let wheelAmount = 1;
  let heatAmount = 0;
  let spinVelocity = 0;
  let dragVelocity = 0;
  let isRunning = false;
  let frameRequest = null;
  let hasPlacedOnce = false;
  let hasDrawnOffscreen = false;
  const targetPosition = new THREE.Vector3();
  let targetScale = 1;
  const intro = { amount: 1 };
  let compositionHeight = 1.3;
  let subjectHeight = 0.95;

  /*
    Work out how much room the composition needs. The bottom is the splash pan; the top is the
    pot, but never lower than 1.0, so a small lump does not get blown up to fill the whole box.
    The group is then moved down by half that height, so the middle of the composition sits in
    the middle of the anchor box.
  */
  function fitComposition() {
    const top = Math.max(subjectHeight, 1.0) + 0.06;
    compositionHeight = top - compositionBottom;
    tiltGroup.position.y = -(top + compositionBottom) / 2;
  }

  // How many 3D units one CSS pixel is, at the depth of the pot.
  function worldUnitsPerPixel() {
    const visibleHeight = 2 * cameraDistance * Math.tan(THREE.MathUtils.degToRad(cameraFieldOfView / 2));
    return visibleHeight / window.innerHeight;
  }

  /*
    Find the anchor box that is most "on screen" right now: the one whose vertical span
    is closest to the middle of the window. Returns the element and its rectangle.
  */
  function findActiveAnchor() {
    const middle = window.innerHeight / 2;
    let best = null;
    let bestDistance = Infinity;
    for (const anchor of anchors) {
      const rect = anchor.getBoundingClientRect();
      if (rect.height === 0) {
        continue;
      }
      let distance = 0;
      if (middle < rect.top) {
        distance = rect.top - middle;
      } else if (middle > rect.bottom) {
        distance = middle - rect.bottom;
      }
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { element: anchor, rect };
      }
    }
    return best;
  }

  function isBoxOffscreen(rect) {
    return rect.bottom < -offscreenMargin || rect.top > window.innerHeight + offscreenMargin;
  }

  // Work out where the pot should be (in 3D units) to sit in the middle of the anchor box.
  function placeOnAnchor(anchorRect) {
    const unitsPerPixel = worldUnitsPerPixel();
    const centreX = anchorRect.left + anchorRect.width / 2 - window.innerWidth / 2;
    const centreY = anchorRect.top + anchorRect.height / 2 - window.innerHeight / 2;
    targetPosition.set(centreX * unitsPerPixel, -centreY * unitsPerPixel, 0);

    // Fit the composition inside the box, whichever side is tighter.
    const scaleByHeight = (anchorRect.height * unitsPerPixel) / compositionHeight;
    const scaleByWidth = (anchorRect.width * unitsPerPixel) / compositionWidth;
    targetScale = Math.min(scaleByHeight, scaleByWidth);

    // If the box is off screen, jump straight there instead of gliding across the page.
    return isBoxOffscreen(anchorRect);
  }

  // Keep the key light and its shadow box following the pot wherever it goes.
  function updateLights() {
    const scale = anchorGroup.scale.x;
    const base = anchorGroup.position;
    keyLight.position.set(base.x - 3.2 * scale, base.y + 4.2 * scale, base.z + 3 * scale);
    keyLight.target.position.copy(base);
    const shadowCamera = keyLight.shadow.camera;
    const reach = 1.8 * scale;
    if (Math.abs(shadowCamera.right - reach) > 0.01) {
      shadowCamera.left = -reach;
      shadowCamera.right = reach;
      shadowCamera.top = reach;
      shadowCamera.bottom = -reach;
      shadowCamera.near = 0.1;
      shadowCamera.far = 12 * scale + 5;
      shadowCamera.updateProjectionMatrix();
    }
    rimLight.position.set(base.x + 4 * scale, base.y + 1 * scale, base.z - 2 * scale);
    kilnLight.position.set(base.x, base.y - 0.2 * scale, base.z + 1.6 * scale);
  }

  // Show or hide the wheel. It shrinks and sinks away, and the pot moves down onto the floor.
  function updateWheelVisibility(target, factor) {
    wheelAmount = lerp(wheelAmount, target, factor);
    if (Math.abs(wheelAmount - target) < 0.001) {
      wheelAmount = target;
    }
    const visible = wheelAmount > 0.01;
    const eased = wheelAmount * wheelAmount * (3 - 2 * wheelAmount);
    wheel.visible = visible;
    head.visible = visible;
    wheel.scale.setScalar(0.6 + 0.4 * eased);
    head.scale.set(0.6 + 0.4 * eased, 1, 0.6 + 0.4 * eased);
    wheel.position.y = -0.25 * (1 - eased);
    head.position.y = -wheelHeadHeight / 2 - 0.25 * (1 - eased);
    for (const material of wheelMaterials) {
      material.opacity = eased;
    }
    // Lower the pot from the wheel head (y = 0) to the floor
    potHolder.position.y = lerp(floor.position.y + 0.005, 0, eased);
  }

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  // ---------- The frame loop ----------
  function renderFrame() {
    const deltaSeconds = Math.min(clock.getDelta(), 1 / 20);
    const elapsed = clock.elapsedTime;

    fitComposition();
    const active = findActiveAnchor();
    // Is the pot's box completely off screen (with some room for its shadow)?
    const isOffscreen = !active || isBoxOffscreen(active.rect);
    if (active) {
      const sectionName = active.element.getAttribute('data-stage');
      const settings = sections[sectionName] || {};
      const jump = placeOnAnchor(active.rect);
      // Without the wheel, the pot can be shown a little bigger.
      targetScale *= settings.zoom || 1;

      if (sectionName !== activeSection) {
        activeSection = sectionName;
        sectionCallbacks.forEach((callback) => callback(sectionName));
      }

      // Glide towards the target. Jump if far away, or if the visitor prefers no motion.
      const shouldJump = jump || reducedMotion || !hasPlacedOnce;
      const followFactor = shouldJump ? 1 : dampingFactor(7, deltaSeconds);
      anchorGroup.position.lerp(targetPosition, followFactor);
      const nextScale = lerp(anchorGroup.scale.x, targetScale, followFactor);
      anchorGroup.scale.setScalar(nextScale);
      hasPlacedOnce = true;

      updateWheelVisibility(settings.wheel === undefined ? 1 : settings.wheel, shouldJump ? 1 : dampingFactor(3, deltaSeconds));

      // The intro: the clay is dropped onto the wheel from above when the page opens.
      potHolder.position.y += (1 - intro.amount) * 1.6;
      potHolder.rotation.z = (1 - intro.amount) * 0.25;

      // Spinning: ease towards the speed this section wants, plus any push from dragging.
      const wantedSpin = reducedMotion ? 0 : settings.spin || 0;
      spinVelocity = lerp(spinVelocity, wantedSpin, dampingFactor(2, deltaSeconds));
      dragVelocity *= Math.exp(-3 * deltaSeconds);
      spinGroup.rotation.y += (spinVelocity + dragVelocity) * deltaSeconds;
    }

    // Heat: glow behind the pot and an orange light on it.
    glow.material.opacity = clamp(heatAmount, 0, 1) * 0.95;
    glow.visible = heatAmount > 0.002;
    kilnLight.intensity = heatAmount * 9 * anchorGroup.scale.x;
    keyLight.intensity = lerp(1.3, 0.7, clamp(heatAmount * 1.4, 0, 1));

    updateLights();

    frameCallbacks.forEach((callback) => callback(deltaSeconds, elapsed));

    // While the pot is off screen (for example in the collection or workshops), drawing it is
    // wasted work. Draw one last frame to clear it away, then skip drawing until it comes back.
    if (isOffscreen && hasDrawnOffscreen) {
      return;
    }
    hasDrawnOffscreen = isOffscreen;
    renderer.render(scene, camera);
  }

  // When GSAP is there, we draw on its "ticker" (its frame clock), right after smooth scrolling
  // has moved the page. Then the pot and the page always move in the same frame.
  const useGsapTicker = Boolean(window.gsap);

  function loop() {
    if (!isRunning) {
      return;
    }
    renderFrame();
    frameRequest = window.requestAnimationFrame(loop);
  }

  function start() {
    if (isRunning) {
      return;
    }
    isRunning = true;
    clock.getDelta();
    if (useGsapTicker) {
      window.gsap.ticker.add(renderFrame);
    } else {
      frameRequest = window.requestAnimationFrame(loop);
    }
  }

  function stop() {
    isRunning = false;
    if (useGsapTicker) {
      window.gsap.ticker.remove(renderFrame);
    } else if (frameRequest) {
      window.cancelAnimationFrame(frameRequest);
    }
  }

  // Stop drawing when the tab is hidden, to save battery. Start again when it comes back.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  });

  window.addEventListener('resize', resize);

  return {
    renderer,
    scene,
    camera,
    potHolder,
    start,
    renderOnce: renderFrame,

    // Run a function every frame, with the seconds since the last frame.
    onFrame(callback) {
      frameCallbacks.push(callback);
    },

    // Run a function whenever another section's anchor becomes the active one.
    onSectionChange(callback) {
      sectionCallbacks.push(callback);
    },

    getActiveSection() {
      return activeSection;
    },

    // Drop the clay onto the wheel. Only used once, when the loader has gone.
    playIntro() {
      if (!window.gsap || reducedMotion) {
        return;
      }
      window.gsap.fromTo(intro, { amount: 0 }, { amount: 1, duration: 1.5, ease: 'power3.out' });
    },

    // Tell the stage how tall the pot is right now (in 3D units), so it can make room for it.
    setSubjectHeight(height) {
      subjectHeight = height;
    },

    // 0 is cold, 1 is 1240 °C.
    setHeat(amount) {
      heatAmount = amount;
    },

    // Turn the pot by hand (from dragging). The push slowly fades out, like a real wheel.
    nudgeRotation(radians, velocity) {
      spinGroup.rotation.y += radians;
      if (velocity !== undefined) {
        dragVelocity = velocity;
      }
    }
  };
}
