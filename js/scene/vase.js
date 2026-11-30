/*
  vase.js - the 3D pot: its mesh, its material, and how it changes.
  The shape comes from js/scene/vase-shape.js (a 2D profile). Here we spin that profile
  around the vertical axis to make a 3D surface, like a lathe. When the shape numbers
  change, we do not build a new mesh: we move the points of the existing one, which is
  much faster and avoids memory leaks.
  The material starts from Three.js' MeshPhysicalMaterial and adds a few studio details:
  tiny iron speckles, an unglazed foot, the "dip" when the glaze changes, the chalky look
  of unfired glaze, and the orange glow in the kiln.
*/

import * as THREE from 'three';
import {
  buildVaseProfile,
  completeShape,
  defaultShape,
  lumpOffset,
  profileDetail,
  profilePointCount,
  shapeKeys
} from './vase-shape.js';
import { finishSettings, findGlaze, rawClay } from './glazes.js';
import { temperatureToGlowColour } from './kiln-fire.js';
import { clamp, dampingFactor } from '../utils/helpers.js';

// Colour of the bare clay at the foot after firing: a bit warmer and darker than raw clay.
const firedClayColour = new THREE.Color('#B48F6E');
const rawClayColour = new THREE.Color(rawClay.colour);


/*
  Make the empty 3D mesh. It has a fixed number of points:
  (profile points) x (points around the circle). Only their positions change later.
*/
function createLatheGeometry(rowCount, radialSegments) {
  const columnCount = radialSegments + 1; // one extra so the seam closes nicely
  const vertexCount = rowCount * columnCount;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));

  // Connect the points into triangles: every little square between two rows and two columns
  // becomes two triangles.
  const indices = [];
  for (let row = 0; row < rowCount - 1; row += 1) {
    for (let column = 0; column < radialSegments; column += 1) {
      const a = row * columnCount + column;
      const b = a + columnCount;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b, b, d, c);
    }
  }
  geometry.setIndex(indices);
  return geometry;
}

/*
  Fill the mesh points from a profile. For every profile point (radius, height) we walk once
  around the circle and place a point at that radius. For a lump of clay, the radius is pushed
  in and out a little depending on the angle, so it is not perfectly round.
*/
function writeProfileToGeometry(geometry, profile, shape, radialSegments) {
  const positions = geometry.attributes.position.array;
  const columnCount = radialSegments + 1;
  let pointer = 0;

  for (let row = 0; row < profile.length; row += 1) {
    const point = profile[row];
    const relativeHeight = point.height / Math.max(shape.height, 0.001);
    for (let column = 0; column < columnCount; column += 1) {
      const angle = (column / radialSegments) * Math.PI * 2;
      const lump = 1 + shape.lumpiness * 0.14 * lumpOffset(angle, relativeHeight);
      const radius = point.radius * lump;
      positions[pointer] = Math.sin(angle) * radius;
      positions[pointer + 1] = point.height * (1 - shape.lumpiness * 0.05 * Math.cos(angle * 2 + 0.5));
      positions[pointer + 2] = Math.cos(angle) * radius;
      pointer += 3;
    }
  }

  geometry.attributes.position.needsUpdate = true;
  geometry.computeVertexNormals();

  // The first and last column are at the same place (the seam). Give them the same normal,
  // otherwise you would see a thin line down the side of the pot.
  const normals = geometry.attributes.normal.array;
  for (let row = 0; row < profile.length; row += 1) {
    const first = row * columnCount * 3;
    const last = (row * columnCount + radialSegments) * 3;
    for (let axis = 0; axis < 3; axis += 1) {
      const average = (normals[first + axis] + normals[last + axis]) / 2;
      normals[first + axis] = average;
      normals[last + axis] = average;
    }
  }
  geometry.attributes.normal.needsUpdate = true;
  geometry.computeBoundingSphere();
}

/*
  Add our studio details to the standard physical material, by inserting small pieces of
  GLSL (shader code) into the shader that Three.js generates. Each piece is explained inline.
*/
function addStudioDetailsToMaterial(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    // Vertex shader: pass the position in the pot's own space to the fragment shader,
    // so the glaze line and speckles stay fixed on the pot while it spins.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPotPosition;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPotPosition = position;');

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPotPosition;
        uniform vec3 uPreviousColour;
        uniform float uPreviousRoughness;
        uniform float uPreviousClearcoat;
        uniform float uDipHeight;
        uniform float uFootHeight;
        uniform vec3 uFootColour;
        uniform float uSpeckle;
        uniform float uFiring;
        uniform float uWetness;
        uniform float uSweep;
        uniform float uGlow;
        uniform float uPotHeight;

        // A cheap random number from a position: the same position always gives the same number.
        float potHash(vec3 point) {
          return fract(sin(dot(point, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // 1. The dip: below uDipHeight the pot has the new glaze, above it the old one.
        float dipMix = 1.0 - smoothstep(uDipHeight - 0.012, uDipHeight + 0.012, vPotPosition.y);
        vec3 potColour = mix(uPreviousColour, diffuseColor.rgb, dipMix);

        // 2. Unfired glaze looks like pale chalk. uFiring goes from 0 (raw) to 1 (fired).
        vec3 chalk = mix(potColour, vec3(0.74, 0.71, 0.66), 0.72);
        potColour = mix(chalk, potColour, uFiring);

        // 3. The foot is wiped clean of glaze, so it shows the bare clay.
        float footMask = 1.0 - smoothstep(uFootHeight - 0.003, uFootHeight + 0.003, vPotPosition.y);
        potColour = mix(potColour, uFootColour, footMask);

        // 4. Iron speckles: small dark dots in the clay that show through the glaze.
        float speck = step(0.988, potHash(floor(vPotPosition * 150.0)));
        potColour *= 1.0 - speck * uSpeckle;

        // 5. Wet clay on the wheel is darker (and a touch warmer) than dry clay.
        potColour *= mix(vec3(1.0), vec3(0.47, 0.41, 0.37), uWetness);

        // 6. A glowing pot is seen by its own light: the reflected room light fades away.
        // It fades fast: by cherry red (about 800 °C) you only see the glow itself.
        potColour *= 1.0 - 0.92 * min(1.0, uGlow * 2.2);

        diffuseColor.rgb = potColour;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // Shine follows the same rules: old glaze above the dip, chalky when unfired, dull at the foot.
        roughnessFactor = mix(uPreviousRoughness, roughnessFactor, dipMix);
        roughnessFactor = mix(0.95, roughnessFactor, uFiring);
        roughnessFactor = mix(roughnessFactor, 0.85, footMask);
        // Wet clay has a soft sheen: the water on the surface makes it smoother.
        roughnessFactor = mix(roughnessFactor, 0.34, uWetness);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // 7. The reveal after the kiln: a soft band of light slides up over the glaze, like
        // the first look at a pot when the kiln door opens. The band is tilted by the surface
        // direction (normal.x), so it follows the curve of the pot; uSweep moves it upwards.
        float sweepLine = vPotPosition.y / max(uPotHeight, 0.01) * 0.8 + normal.x * 0.35;
        float sweepBand = exp(-pow((sweepLine - uSweep) * 7.0, 2.0)) * smoothstep(0.0, 0.6, normal.z);
        totalEmissiveRadiance += vec3(1.0, 0.96, 0.88) * sweepBand * 0.5 * (1.0 - footMask);`
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat = mix(uPreviousClearcoat, material.clearcoat, dipMix) * uFiring * (1.0 - footMask);
          // A thin film of water on wet clay: a weak, soft clearcoat.
          material.clearcoat = max(material.clearcoat, 0.45 * uWetness);
          material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.3, uWetness);
          // Molten glaze glows; it does not reflect the room.
          material.clearcoat *= 1.0 - min(1.0, uGlow * 2.2);
        #endif`
      );
  };

  // Tell Three.js this material has its own shader code, so it is not mixed up with others.
  material.customProgramCacheKey = () => 'studio-draai-pot';
}

/*
  createVase makes the pot. options.isMobile uses fewer points, which is lighter for phones.
  Returns an object with the mesh and functions to change shape, glaze, heat and firing.
*/
export function createVase({ isMobile = false, detailLevel } = {}) {
  const detail = detailLevel || (isMobile ? profileDetail.mobile : profileDetail.desktop);
  const radialSegments = isMobile ? 64 : 96;
  const rowCount = profilePointCount(detail);

  const geometry = createLatheGeometry(rowCount, radialSegments);

  // Values the shader pieces above read. Changing them changes the look straight away.
  const uniforms = {
    uPreviousColour: { value: rawClayColour.clone() },
    uPreviousRoughness: { value: finishSettings.raw.roughness },
    uPreviousClearcoat: { value: 0 },
    uDipHeight: { value: 10 },
    uFootHeight: { value: 0.03 },
    uFootColour: { value: rawClayColour.clone() },
    uSpeckle: { value: 0.45 },
    uFiring: { value: 1 },
    uWetness: { value: 0 },
    uSweep: { value: -1 },
    uGlow: { value: 0 },
    uPotHeight: { value: 1 }
  };

  const material = new THREE.MeshPhysicalMaterial({
    color: rawClayColour.clone(),
    roughness: finishSettings.raw.roughness,
    metalness: 0,
    clearcoat: finishSettings.raw.clearcoat,
    clearcoatRoughness: finishSettings.raw.clearcoatRoughness,
    envMapIntensity: 0.5,
    emissive: new THREE.Color('#000000')
  });
  addStudioDetailsToMaterial(material, uniforms);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // The shape we show now, and the shape we are moving towards.
  let currentShape = completeShape(defaultShape);
  let targetShape = completeShape(defaultShape);
  let shapeNeedsUpdate = true;
  let morphSpeed = 6;
  let currentGlaze = rawClay;
  let dipTween = null;

  // The widest radius of the pot right now, so the stage can fit the camera around it.
  let widestRadius = 0.3;

  function rebuild() {
    const profile = buildVaseProfile(currentShape, detail);
    writeProfileToGeometry(geometry, profile, currentShape, radialSegments);
    widestRadius = profile.reduce((widest, point) => Math.max(widest, point.radius), 0);
    // The glaze stops just above the foot ring.
    uniforms.uFootHeight.value = currentShape.height * 0.035 + 0.004;
    uniforms.uPotHeight.value = currentShape.height;
    shapeNeedsUpdate = false;
  }

  rebuild();

  // Move the shown shape a bit closer to the target shape. Called every frame.
  function update(deltaSeconds) {
    let biggestChange = 0;
    const factor = dampingFactor(morphSpeed, deltaSeconds);
    for (const key of shapeKeys) {
      const difference = targetShape[key] - currentShape[key];
      if (Math.abs(difference) > 0.00005) {
        currentShape[key] += difference * factor;
        biggestChange = Math.max(biggestChange, Math.abs(difference));
      } else {
        currentShape[key] = targetShape[key];
      }
    }
    if (biggestChange > 0 || shapeNeedsUpdate) {
      rebuild();
    }
  }

  // Ask for a new shape. With instant: true it jumps there, otherwise it morphs smoothly.
  function setShape(shape, { instant = false, speed = 6 } = {}) {
    targetShape = completeShape(shape);
    morphSpeed = speed;
    if (instant) {
      currentShape = { ...targetShape };
      shapeNeedsUpdate = true;
      rebuild();
    }
  }

  // Copy the material settings (colour and shine) of a glaze onto the material.
  function applyGlazeToMaterial(glaze) {
    const settings = finishSettings[glaze.finish];
    material.color.set(glaze.colour);
    material.roughness = settings.roughness;
    material.clearcoat = Math.max(settings.clearcoat, 0.001);
    material.clearcoatRoughness = settings.clearcoatRoughness;
    // The foot shows bare clay: raw when unglazed, toasted after firing.
    uniforms.uFootColour.value.copy(glaze === rawClay ? rawClayColour : firedClayColour);
  }

  /*
    Change the glaze with a dip: the old look stays above a line, the new one below it,
    and the line rises from the foot to the lip, as if the pot is being lowered into a bucket
    (seen the other way round). Uses GSAP when it is there; otherwise it changes at once.
  */
  function setGlaze(glazeOrCode, { instant = false, duration = 1.3 } = {}) {
    const glaze = typeof glazeOrCode === 'string' ? findGlaze(glazeOrCode) : glazeOrCode;
    if (glaze === currentGlaze) {
      return;
    }

    // Remember the old look, so the shader can show it above the dip line.
    const oldSettings = finishSettings[currentGlaze.finish];
    uniforms.uPreviousColour.value.copy(material.color);
    uniforms.uPreviousRoughness.value = oldSettings.roughness;
    uniforms.uPreviousClearcoat.value = oldSettings.clearcoat;

    currentGlaze = glaze;
    applyGlazeToMaterial(glaze);

    if (dipTween) {
      dipTween.kill();
      dipTween = null;
    }

    const potTop = currentShape.height + 0.06;
    if (instant || !window.gsap) {
      uniforms.uDipHeight.value = potTop + 1;
      return;
    }

    uniforms.uDipHeight.value = -0.02;
    dipTween = window.gsap.to(uniforms.uDipHeight, {
      value: potTop,
      duration,
      ease: 'power2.inOut',
      onComplete: () => {
        uniforms.uDipHeight.value = 10;
        dipTween = null;
      }
    });
  }

  /*
    The pot glows like real hot clay: nothing below about 550 °C, then dark red, cherry red,
    orange and finally almost white-yellow at 1240 °C (see js/scene/kiln-fire.js).
    The light grows faster than the colour changes, so the top of the firing really blazes.
  */
  function setTemperature(degrees) {
    const glow = temperatureToGlowColour(degrees);
    material.emissive.copy(glow.colour);
    // Visible from the first dull red, and blazing at the top.
    material.emissiveIntensity = glow.strength * 1.0 + glow.strength * glow.strength * 1.2;
    uniforms.uGlow.value = glow.strength;
  }

  // The light sweep of the reveal: 0 is before (below the pot), 1 is after (above it).
  function setSweep(amount) {
    uniforms.uSweep.value = -0.6 + clamp(amount, 0, 1) * 2.2;
  }

  // 0 shows unfired, chalky glaze; 1 shows the finished, melted glaze.
  function setFiring(amount) {
    uniforms.uFiring.value = clamp(amount, 0, 1);
  }

  // 0 is dry, 1 is wet clay straight off the wheel (darker, with a soft sheen).
  function setWetness(amount) {
    uniforms.uWetness.value = clamp(amount, 0, 1);
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return {
    mesh,
    update,
    setShape,
    setGlaze,
    setTemperature,
    setSweep,
    setFiring,
    setWetness,
    dispose,
    getShape: () => ({ ...currentShape }),
    getWidestRadius: () => widestRadius,
    getTargetShape: () => ({ ...targetShape }),
    getGlaze: () => currentGlaze
  };
}
