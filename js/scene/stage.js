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
import { createEmbers, createHeatShimmer, flickerAt } from './kiln-fire.js';

// Camera settings. The camera looks straight ahead; the pot group is tilted towards it instead,
// which keeps the maths for "put the pot inside this box on the page" simple.
const cameraDistance = 10;
const cameraFieldOfView = 30;
const potTilt = 0.24; // radians, about 14 degrees: enough to look into the pot

// The size of the "composition" (pot plus wheel) in 3D units, used to fit it inside an anchor box.
// Its height depends on the pot: a tall pot needs more room than a lump (see fitComposition).
// For sections with settings.fitPot (Design your own), the box is fitted to the pot itself instead.
const wheelCompositionWidth = 1.6;
const compositionBottom = -0.22;

// The small turntable base the pot stands on in "Design your own": its height in 3D units.
const baseHeight = 0.05;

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
  A round texture for the top of the wheel head. It is drawn on a 2D canvas:
  - dark cast aluminium, with hundreds of fine turned rings (the "brushed" look of a lathe-cut head),
  - two bat-pin holes, like on a real wheel, so you can clearly see how fast it spins,
  - streaks and spatters of wet clay (slip) left behind by earlier pots.
*/
function createWheelTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const centre = size / 2;

  // Base metal: a little lighter in the middle, darker towards the edge
  const base = context.createRadialGradient(centre, centre, 0, centre, centre, centre);
  base.addColorStop(0, '#5a5550');
  base.addColorStop(0.7, '#47423e');
  base.addColorStop(1, '#383431');
  context.fillStyle = base;
  context.fillRect(0, 0, size, size);

  // Brushed metal: very fine rings, each a slightly different brightness
  for (let radius = 4; radius < centre; radius += 1.6) {
    const light = Math.random() > 0.5;
    context.strokeStyle = (light ? 'rgba(255, 248, 238, ' : 'rgba(10, 8, 6, ') + (0.02 + Math.random() * 0.05) + ')';
    context.lineWidth = 0.8 + Math.random();
    context.beginPath();
    context.arc(centre, centre, radius, 0, Math.PI * 2);
    context.stroke();
  }

  // Wet clay residue: long curved smears that follow the spinning direction
  context.lineCap = 'round';
  for (let index = 0; index < 34; index += 1) {
    const radius = 70 + Math.random() * (centre - 110);
    const start = Math.random() * Math.PI * 2;
    const length = 0.15 + Math.random() * 1.1;
    context.strokeStyle = 'rgba(150, 128, 106, ' + (0.18 + Math.random() * 0.35) + ')';
    context.lineWidth = 3 + Math.random() * 16;
    context.beginPath();
    context.arc(centre, centre, radius, start, start + length);
    context.stroke();
  }

  // A few thick, wetter blobs of slip, and small dried spatters
  for (let index = 0; index < 70; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 90 + Math.random() * (centre - 120);
    const blobSize = Math.random() < 0.15 ? 6 + Math.random() * 9 : 1.5 + Math.random() * 3;
    context.fillStyle = 'rgba(176, 154, 130, ' + (0.25 + Math.random() * 0.45) + ')';
    context.beginPath();
    context.ellipse(centre + Math.cos(angle) * radius, centre + Math.sin(angle) * radius, blobSize * 1.6, blobSize, angle + Math.PI / 2, 0, Math.PI * 2);
    context.fill();
  }

  // Two bat-pin holes, opposite each other. They are the clearest "rotating marks".
  [0.2, 0.2 + Math.PI].forEach((angle) => {
    const x = centre + Math.cos(angle) * centre * 0.72;
    const y = centre + Math.sin(angle) * centre * 0.72;
    context.fillStyle = '#141210';
    context.beginPath();
    context.arc(x, y, 15, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(255, 245, 230, 0.35)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y, 17, Math.PI * 0.9, Math.PI * 1.9);
    context.stroke();
  });

  // A thin pencil line from the middle outwards, the kind potters draw to check centring
  context.strokeStyle = 'rgba(230, 220, 205, 0.45)';
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(centre + 40, centre + 6);
  context.lineTo(centre + centre * 0.94, centre + 26);
  context.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/*
  A soft dark blot, darkest in the middle: a "contact shadow". Laid flat under an object,
  it makes the object look like it really rests on the surface instead of floating.
*/
function createContactShadowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(20, 14, 10, 0.75)');
  gradient.addColorStop(0.45, 'rgba(20, 14, 10, 0.4)');
  gradient.addColorStop(1, 'rgba(20, 14, 10, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// A flat plane with the contact shadow texture on it, lying on the ground.
function createContactShadow(opacity) {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: createContactShadowTexture(), transparent: true, depthWrite: false, opacity })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.userData.baseOpacity = opacity;
  return shadow;
}

/*
  The potter's wheel, in two parts:
  - the head: a heavy metal disc that spins. Its top is a flat disc with the texture above;
    its side is a lathe profile with a thin bevel on the top edge and a rounded bottom edge.
  - the splash pan: the tub around the head that catches water and slip. It has a real wall
    thickness, a rolled rim, and is darker and wetter inside, so you can see its depth.
  The head's top is at y = 0: the pot stands there.
*/
function createWheel() {
  const wheel = new THREE.Group();
  const head = new THREE.Group();

  const headTopMaterial = new THREE.MeshStandardMaterial({
    map: createWheelTexture(),
    roughness: 0.42,
    metalness: 0.55,
    transparent: true
  });
  const headTop = new THREE.Mesh(new THREE.CircleGeometry(0.47, 96), headTopMaterial);
  headTop.rotation.x = -Math.PI / 2;
  headTop.receiveShadow = true;

  // Lathe profiles are listed from the bottom up, so Three.js points the surface outwards.
  const headSideProfile = [
    new THREE.Vector2(0.0, -wheelHeadHeight),
    new THREE.Vector2(0.475, -wheelHeadHeight),
    new THREE.Vector2(0.495, -wheelHeadHeight + 0.012),
    new THREE.Vector2(0.5, -0.016),
    new THREE.Vector2(0.497, -0.006), // the bevel: a thin chamfer that catches the light
    new THREE.Vector2(0.488, -0.001),
    new THREE.Vector2(0.47, 0)
  ];
  const headSideMaterial = new THREE.MeshStandardMaterial({ color: '#3b3734', roughness: 0.3, metalness: 0.85, transparent: true });
  const headSide = new THREE.Mesh(new THREE.LatheGeometry(headSideProfile, 96), headSideMaterial);
  headSide.castShadow = true;
  headSide.receiveShadow = true;

  // The short shaft under the head, mostly hidden in the pan.
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.1, 32), headSideMaterial);
  shaft.position.y = -wheelHeadHeight - 0.05;
  head.add(headTop, headSide, shaft);

  // The splash pan: from the bottom outwards, up the outside, over the rolled rim,
  // down the inside wall and across the inside floor to the middle.
  const panProfile = [
    new THREE.Vector2(0.0, -0.205),
    new THREE.Vector2(0.69, -0.205),
    new THREE.Vector2(0.735, -0.18),
    new THREE.Vector2(0.765, -0.1),
    new THREE.Vector2(0.78, -0.055),
    new THREE.Vector2(0.786, -0.04), // rim
    new THREE.Vector2(0.78, -0.028),
    new THREE.Vector2(0.765, -0.026),
    new THREE.Vector2(0.752, -0.036),
    new THREE.Vector2(0.742, -0.06), // inside wall
    new THREE.Vector2(0.71, -0.13),
    new THREE.Vector2(0.67, -0.17),
    new THREE.Vector2(0.6, -0.182), // inside floor
    new THREE.Vector2(0.0, -0.184)
  ];
  const insideFromIndex = 8;
  const panGeometry = new THREE.LatheGeometry(panProfile, 128);

  // Colour every point: light warm grey outside and on the rim, dark wet slip inside.
  const outsideColour = new THREE.Color('#8f857c');
  const insideColour = new THREE.Color('#4a4039');
  const colours = [];
  const pointCount = panProfile.length;
  const vertexCount = panGeometry.attributes.position.count;
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    const profileIndex = vertex % pointCount;
    const colour = profileIndex >= insideFromIndex ? insideColour : outsideColour;
    colours.push(colour.r, colour.g, colour.b);
  }
  panGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));

  const panMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0,
    transparent: true
  });
  const pan = new THREE.Mesh(panGeometry, panMaterial);
  pan.receiveShadow = true;
  pan.castShadow = true;

  wheel.add(pan);
  return { wheel, head, materials: [headTopMaterial, headSideMaterial, panMaterial] };
}

/*
  Small drops of wet clay that fly off the wheel when the lump lands on it.
  They are tiny spheres (one InstancedMesh, so it is a single draw call), thrown outwards
  and along the spinning direction, pulled down by gravity, and they stop in the splash pan.
*/
function createClayDrops(count) {
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#7d6a59', roughness: 0.3, metalness: 0 }),
    count
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  const drops = [];
  for (let index = 0; index < count; index += 1) {
    drops.push({ position: new THREE.Vector3(), velocity: new THREE.Vector3(), size: 0, age: 0, landed: false });
  }
  const helper = new THREE.Object3D();
  let isActive = false;

  // Throw all drops at once, from the edge of the clay.
  function launch() {
    drops.forEach((drop) => {
      const angle = Math.random() * Math.PI * 2;
      const outward = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
      const along = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
      drop.position.copy(outward).multiplyScalar(0.3).setY(0.03 + Math.random() * 0.06);
      drop.velocity
        .copy(outward)
        .multiplyScalar(0.5 + Math.random() * 0.7)
        .addScaledVector(along, 0.6 + Math.random() * 0.6)
        .setY(0.5 + Math.random() * 0.7);
      drop.size = 0.006 + Math.random() * 0.01;
      drop.age = 0;
      drop.landed = false;
    });
    isActive = true;
    mesh.visible = true;
  }

  // Move the drops a little: fall, land in the pan, then fade away.
  function update(deltaSeconds) {
    if (!isActive) {
      return;
    }
    let anyLeft = false;
    drops.forEach((drop, index) => {
      drop.age += deltaSeconds;
      if (!drop.landed) {
        drop.velocity.y -= 4.2 * deltaSeconds;
        drop.position.addScaledVector(drop.velocity, deltaSeconds);
        const distance = Math.hypot(drop.position.x, drop.position.z);
        // Caught by the inside wall or the floor of the splash pan
        if (distance > 0.74 || drop.position.y < -0.18) {
          drop.position.y = Math.max(drop.position.y, -0.18);
          drop.landed = true;
        }
      }
      const fade = drop.landed ? Math.max(0, 1 - (drop.age - 0.6) * 1.2) : 1;
      if (fade > 0) {
        anyLeft = true;
      }
      helper.position.copy(drop.position);
      helper.scale.set(drop.size * fade, drop.size * fade * (drop.landed ? 0.4 : 1), drop.size * fade);
      helper.updateMatrix();
      mesh.setMatrixAt(index, helper.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (!anyLeft) {
      isActive = false;
      mesh.visible = false;
    }
  }

  return { mesh, launch, update };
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

  // The turntable base for "Design your own" (see updateTurntableBase). Its profile has radius 1,
  // and is scaled to the pot's width every frame. Listed from the bottom up, like the wheel.
  const turntableBase = new THREE.Mesh(
    new THREE.LatheGeometry([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.96, 0),
      new THREE.Vector2(1, 0.012),
      new THREE.Vector2(1, baseHeight - 0.012),
      new THREE.Vector2(0.985, baseHeight - 0.002),
      new THREE.Vector2(0.95, baseHeight),
      new THREE.Vector2(0, baseHeight)
    ], 96),
    new THREE.MeshStandardMaterial({ color: '#c9b497', roughness: 0.62, metalness: 0, transparent: true })
  );
  turntableBase.position.y = floor.position.y;
  turntableBase.castShadow = true;
  turntableBase.receiveShadow = true;
  turntableBase.visible = false;
  tiltGroup.add(turntableBase);

  // Soft contact shadows: one under the pot, one under the splash pan on the floor.
  const potContactShadow = createContactShadow(0.55);
  tiltGroup.add(potContactShadow);
  const panContactShadow = createContactShadow(0.35);
  panContactShadow.position.y = floor.position.y + 0.002;
  panContactShadow.scale.setScalar(2.1);
  tiltGroup.add(panContactShadow);

  // The wet clay drops of the intro. They do not spin with the wheel once they are flying.
  const clayDrops = createClayDrops(16);
  tiltGroup.add(clayDrops.mesh);

  // Kiln effects: rising embers, and (not on phones, to keep them light) heat shimmer.
  // Both are skipped entirely for visitors who prefer less motion.
  const embers = reducedMotion ? null : createEmbers(isMobile ? 18 : 34);
  if (embers) {
    tiltGroup.add(embers.points);
  }
  const shimmer = reducedMotion || isMobile ? null : createHeatShimmer();
  if (shimmer) {
    tiltGroup.add(shimmer.mesh);
  }
  const keyLightColour = new THREE.Color('#ffe2c2');
  const fireLightColour = new THREE.Color('#ff8a3d');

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
  let darkAmount = 0;
  let spinVelocity = 0;
  let dragVelocity = 0;
  let isRunning = false;
  let frameRequest = null;
  let hasPlacedOnce = false;
  let hasDrawnOffscreen = false;
  const targetPosition = new THREE.Vector3();
  let targetScale = 1;
  // The intro after the loader. drop: 0 is high above the wheel, 1 is landed.
  // spinUp: 0 is a still wheel, 1 is full speed. squash: how much the landed lump is pressed flat.
  const intro = { drop: 1, spinUp: 1, squash: 0 };
  let compositionHeight = 1.3;
  let subjectHeight = 0.95;
  let subjectFootWidth = 0.3;
  let subjectRadius = 0.3;
  let compositionWidth = wheelCompositionWidth;
  let baseAmount = 0;

  /*
    Work out how much room the composition needs. The bottom is the splash pan; the top is the
    pot, but never lower than 1.0, so a small lump does not get blown up to fill the whole box.
    The group is then moved down by half that height, so the middle of the composition sits in
    the middle of the anchor box.
  */
  function fitComposition(settings, factor) {
    let top = Math.max(subjectHeight, 1.0) + 0.06;
    let bottom = compositionBottom;
    compositionWidth = wheelCompositionWidth;

    // "Design your own": fit the box around the pot and its base, whatever its height and width.
    // The pot is seen slightly from above, so its width also takes a little room up and down.
    if (settings.fitPot) {
      const radius = Math.max(subjectRadius, 0.12);
      const baseRadius = radius * 1.3 + 0.05;
      top = floor.position.y + baseHeight + subjectHeight + 0.06 + radius * 0.3;
      bottom = floor.position.y - 0.04 - baseRadius * 0.28;
      compositionWidth = baseRadius * 2 * 1.2;
    }

    compositionHeight = top - bottom;
    // Slide (not jump) to the new middle, so changing sections or shapes stays smooth.
    tiltGroup.position.y = lerp(tiltGroup.position.y, -(top + bottom) / 2, factor);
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
    head.position.y = -0.25 * (1 - eased);
    for (const material of wheelMaterials) {
      material.opacity = eased;
    }
    // Lower the pot from the wheel head (y = 0) to the floor
    potHolder.position.y = lerp(floor.position.y + 0.005, 0, eased);

    // The contact shadows follow: under the pot wherever it stands, under the pan only with the wheel.
    panContactShadow.visible = visible;
    panContactShadow.material.opacity = panContactShadow.userData.baseOpacity * eased;
    panContactShadow.position.y = floor.position.y + 0.002 - 0.25 * (1 - eased);
    potContactShadow.position.y = potHolder.position.y + 0.002;
  }

  /*
    The turntable base in "Design your own": a low wooden disc a bit wider than the pot, so the pot
    looks like an object on a table. It grows and fades in, and lifts the pot onto its top.
  */
  function updateTurntableBase(target, factor) {
    baseAmount = lerp(baseAmount, target, factor);
    if (Math.abs(baseAmount - target) < 0.001) {
      baseAmount = target;
    }
    turntableBase.visible = baseAmount > 0.01;
    const radius = (Math.max(subjectRadius, 0.12) * 1.3 + 0.05) * (0.85 + 0.15 * baseAmount);
    turntableBase.scale.set(radius, 1, radius);
    turntableBase.material.opacity = baseAmount;
    potHolder.position.y += baseHeight * baseAmount;
    potContactShadow.position.y = potHolder.position.y + 0.002;
  }

  // Make the shadow under the pot as wide as its foot, and fainter while the clay is in the air.
  function updatePotContactShadow() {
    const lift = 1 - intro.drop;
    const width = Math.max(subjectFootWidth, 0.12) * 2.9 * (1 + lift * 0.6);
    potContactShadow.scale.set(width, width, 1);
    potContactShadow.material.opacity = potContactShadow.userData.baseOpacity * (1 - lift) * (1 - lift);
  }

  // The shimmer only shows in the hottest part of the firing (above about 1100 °C).
  function smoothstepHeat(heat) {
    const amount = clamp((heat - 0.75) / 0.25, 0, 1);
    return amount * amount * (3 - 2 * amount);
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

    const active = findActiveAnchor();
    const activeSettings = active ? sections[active.element.getAttribute('data-stage')] || {} : {};
    fitComposition(activeSettings, hasPlacedOnce && !reducedMotion ? dampingFactor(7, deltaSeconds) : 1);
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
      updateTurntableBase(settings.base || 0, shouldJump ? 1 : dampingFactor(4, deltaSeconds));

      // The intro: the clay falls onto the wheel from above, and is pressed a little flat
      // when it lands (wider and lower), before it settles back to its own shape.
      potHolder.position.y += (1 - intro.drop) * 1.8;
      potHolder.rotation.z = (1 - intro.drop) * 0.18;
      potHolder.scale.set(1 + intro.squash * 0.12, 1 - intro.squash * 0.2, 1 + intro.squash * 0.12);
      updatePotContactShadow();

      // On a dark section, the shadows on the floor would look like grey smudges: fade them out,
      // quickly, together with the dark edge of the section.
      darkAmount = lerp(darkAmount, settings.dark || 0, shouldJump ? 1 : dampingFactor(9, deltaSeconds));
      const shadowStrength = 1 - darkAmount;
      floor.material.opacity = 0.2 * shadowStrength;
      potContactShadow.material.opacity *= shadowStrength;
      panContactShadow.material.opacity *= shadowStrength;
      hemisphereLight.intensity = lerp(0.38, 0.22, darkAmount);

      // Spinning: ease towards the speed this section wants, plus any push from dragging.
      // During the intro the wheel starts still and slowly comes up to speed.
      const wantedSpin = reducedMotion ? 0 : (settings.spin || 0) * intro.spinUp;
      spinVelocity = lerp(spinVelocity, wantedSpin, dampingFactor(2, deltaSeconds));
      dragVelocity *= Math.exp(-3 * deltaSeconds);
      spinGroup.rotation.y += (spinVelocity + dragVelocity) * deltaSeconds;
    }

    // Heat: glow behind the pot, a warm flickering light on it, embers and shimmer.
    // The flicker stays still for visitors who prefer less motion.
    const heat = clamp(heatAmount, 0, 1);
    const flicker = reducedMotion ? 1 : flickerAt(elapsed);
    glow.material.opacity = heat * 0.95 * Math.min(flicker, 1);
    glow.visible = heatAmount > 0.002;
    glow.scale.setScalar(3.4 * (0.92 + 0.08 * flicker));
    kilnLight.intensity = heat * 9 * anchorGroup.scale.x * flicker;
    keyLight.intensity = lerp(1.3, 0.7, clamp(heat * 1.4, 0, 1));
    keyLight.color.copy(keyLightColour).lerp(fireLightColour, heat * 0.8);
    if (embers) {
      embers.update(deltaSeconds, { heat, scale: anchorGroup.scale.x, potHeight: subjectHeight, elapsed });
    }
    if (shimmer) {
      shimmer.update(elapsed, smoothstepHeat(heat), subjectHeight);
    }

    updateLights();

    clayDrops.update(deltaSeconds);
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

    /*
      The opening scene, about 2.5 seconds, played once when the loader has gone:
      the wheel spins up from still, the lump falls and lands with a small squash,
      a few wet drops fly off sideways, and the lump settles. The headline reveals at the same time.
    */
    playIntro() {
      if (!window.gsap || reducedMotion) {
        return;
      }
      const { gsap } = window;
      spinVelocity = 0;
      intro.drop = 0;
      intro.spinUp = 0;
      intro.squash = 0;
      const timeline = gsap.timeline();
      timeline.to(intro, { spinUp: 1, duration: 2.5, ease: 'power2.inOut' }, 0);
      timeline.to(intro, { drop: 1, duration: 0.8, ease: 'power2.in' }, 0.15);
      timeline.to(intro, { squash: 1, duration: 0.1, ease: 'power1.out' }, 0.95);
      timeline.call(() => clayDrops.launch(), null, 1.0);
      timeline.to(intro, { squash: 0, duration: 1.1, ease: 'power3.out' }, 1.05);
    },

    // Tell the stage how tall the pot is, how wide its foot is and how wide it is at its widest
    // (in 3D units), so it can make room for it and size the contact shadow and the base.
    setSubjectHeight(height, footWidth, widestRadius) {
      subjectHeight = height;
      if (footWidth !== undefined) {
        subjectFootWidth = footWidth;
      }
      if (widestRadius !== undefined) {
        subjectRadius = widestRadius;
      }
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
