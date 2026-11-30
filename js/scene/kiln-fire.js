/*
  kiln-fire.js - everything that makes the kiln look like real fire.
  - temperatureToGlowColour: the colour hot clay really gives off at a temperature.
  - flickerAt: a calm, irregular flicker, like flames moving behind a spy hole.
  - createEmbers: a few small glowing sparks that drift up while the kiln is hot.
  - createHeatShimmer: a faint wavy haze above the pot at the highest temperatures.
  js/scene/vase.js uses the colour for the pot, js/scene/stage.js adds the embers, the
  shimmer and the flickering light, and js/story/kiln.js colours the page with them.
*/

import * as THREE from 'three';
import { clamp, smoothstep } from '../utils/helpers.js';

/*
  Real kiln colours. Potters judge temperature by eye through the spy hole:
  - below about 550 °C nothing glows at all, the pot just looks dark;
  - around 600 °C a very dark, dull red appears, only visible in a dark room;
  - around 800 °C it is "cherry red";
  - around 1000 °C (bisque) it is bright orange;
  - towards 1240 °C (cone 10) it goes yellow-orange and almost white-yellow.
  Each stop has a colour and a strength (how much light it gives, 0 to 1).
*/
const glowStops = [
  { degrees: 550, colour: new THREE.Color('#2a0400'), strength: 0 },
  { degrees: 600, colour: new THREE.Color('#5c0b02'), strength: 0.12 },
  { degrees: 700, colour: new THREE.Color('#8e1504'), strength: 0.25 },
  { degrees: 800, colour: new THREE.Color('#c0260a'), strength: 0.42 },
  { degrees: 900, colour: new THREE.Color('#e4430f'), strength: 0.58 },
  { degrees: 1000, colour: new THREE.Color('#ff6d1a'), strength: 0.72 },
  { degrees: 1100, colour: new THREE.Color('#ff9a36'), strength: 0.85 },
  { degrees: 1240, colour: new THREE.Color('#ffe2a0'), strength: 1 }
];

/*
  Find the glow at a temperature by blending the two nearest stops above.
  Returns { colour (a THREE.Color), strength (0 to 1) }.
*/
export function temperatureToGlowColour(degrees) {
  const first = glowStops[0];
  const last = glowStops[glowStops.length - 1];
  if (degrees <= first.degrees) {
    return { colour: first.colour.clone(), strength: 0 };
  }
  if (degrees >= last.degrees) {
    return { colour: last.colour.clone(), strength: 1 };
  }
  for (let index = 1; index < glowStops.length; index += 1) {
    const upper = glowStops[index];
    if (degrees <= upper.degrees) {
      const lower = glowStops[index - 1];
      const amount = (degrees - lower.degrees) / (upper.degrees - lower.degrees);
      return {
        colour: lower.colour.clone().lerp(upper.colour, amount),
        strength: lower.strength + (upper.strength - lower.strength) * amount
      };
    }
  }
  return { colour: last.colour.clone(), strength: 1 };
}

/*
  A flicker value around 1 (roughly 0.8 to 1.1) for a time in seconds.
  A few sine waves of unrelated speeds added together never repeat in an obvious way,
  which reads as flames moving, without random jumps.
*/
export function flickerAt(seconds) {
  return (
    0.95 +
    0.07 * Math.sin(seconds * 6.1) +
    0.05 * Math.sin(seconds * 11.7 + 1.3) +
    0.035 * Math.sin(seconds * 23.3 + 2.1)
  );
}

// A small round dot with soft edges, used as the picture for every ember.
function createEmberTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.3, 'rgba(255, 255, 255, 0.6)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/*
  Embers: small sparks that rise slowly around the pot and fade out.
  They only start while the kiln is hot (heat above about 0.5) and stop being made when it
  cools, so the ones in the air simply finish their way up and disappear.
  Additive blending makes them glow; a fading ember turns black, which adds nothing.
*/
export function createEmbers(count) {
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));

  const material = new THREE.PointsMaterial({
    size: 0.03,
    map: createEmberTexture(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;

  // Each ember: where it started, how fast it rises, how long it lives, and its own warmth.
  const embers = [];
  for (let index = 0; index < count; index += 1) {
    embers.push({ alive: false, age: 0, life: 1, x: 0, y: 0, z: 0, speed: 0, sway: 0, warmth: 0 });
  }

  // Start one ember at a random spot around the lower half of the pot.
  function spawn(ember, potHeight) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.12 + Math.random() * 0.45;
    ember.alive = true;
    ember.age = 0;
    ember.life = 2.2 + Math.random() * 2.2;
    ember.x = Math.sin(angle) * radius;
    ember.z = Math.cos(angle) * radius;
    ember.y = Math.random() * potHeight * 0.6;
    ember.speed = 0.14 + Math.random() * 0.2;
    ember.sway = Math.random() * Math.PI * 2;
    ember.warmth = Math.random();
  }

  /*
    Move every ember for one frame.
    heat: 0 to 1, scale: how big the pot is drawn (the dots must grow with it),
    potHeight: so the sparks rise from around the pot, elapsed: seconds since the start.
  */
  function update(deltaSeconds, { heat, scale, potHeight, elapsed }) {
    const making = heat > 0.5;
    // About as many embers in the air as the heat allows: a few, never a firework.
    const wanted = Math.floor(count * smoothstep(0.5, 1, heat));
    let aliveCount = 0;

    embers.forEach((ember, index) => {
      if (!ember.alive && making && aliveCount < wanted && Math.random() < deltaSeconds * 2) {
        spawn(ember, potHeight);
      }
      const base = index * 3;
      if (!ember.alive) {
        colours[base] = 0;
        colours[base + 1] = 0;
        colours[base + 2] = 0;
        return;
      }
      aliveCount += 1;
      ember.age += deltaSeconds;
      ember.y += ember.speed * deltaSeconds;
      const swayX = Math.sin(elapsed * 1.3 + ember.sway) * 0.04;
      positions[base] = ember.x + swayX;
      positions[base + 1] = ember.y;
      positions[base + 2] = ember.z;

      // Fade in quickly, glow, then fade out at the end of its life
      const lifeLeft = 1 - ember.age / ember.life;
      const brightness = clamp(Math.min(ember.age * 4, lifeLeft * 2.5), 0, 1);
      colours[base] = brightness;
      colours[base + 1] = brightness * (0.35 + 0.35 * ember.warmth);
      colours[base + 2] = brightness * 0.08;

      if (lifeLeft <= 0) {
        ember.alive = false;
      }
    });

    points.visible = aliveCount > 0;
    material.size = 0.03 * scale;
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }

  return { points, update };
}

/*
  Heat shimmer: above a very hot pot the air wobbles. We fake it with a see-through plane
  above the pot, with thin wavy bands of warm light that drift upwards. The bands are
  drawn by a tiny shader and added on top (additive), at very low strength, so it reads
  as moving air rather than as an object.
*/
export function createHeatShimmer() {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uStrength;
      void main() {
        // Soft edges on all sides, strongest just above the pot
        float edges = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x)
          * smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
        // Wavy bands that rise: a sine over the height, bent sideways by a slower sine
        float bend = sin(vUv.x * 9.0 + uTime * 1.4) * 1.6 + sin(vUv.x * 23.0 - uTime * 2.1) * 0.4;
        float wave = sin(vUv.y * 44.0 - uTime * 3.2 + bend);
        float bands = smoothstep(0.8, 1.0, wave);
        float alpha = bands * edges * uStrength;
        // Keep alpha low: the canvas is see-through, and the warm glow of the page shines through it.
        gl_FragColor = vec4(vec3(1.0, 0.62, 0.3), alpha);
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.8), material);
  mesh.visible = false;
  mesh.renderOrder = 2;

  // strength: 0 (nothing) to 1. potHeight puts the haze just above the lip.
  function update(elapsed, strength, potHeight) {
    material.uniforms.uTime.value = elapsed;
    material.uniforms.uStrength.value = strength * 0.06;
    mesh.visible = strength > 0.01;
    mesh.position.y = potHeight + 0.42;
  }

  return { mesh, update };
}
