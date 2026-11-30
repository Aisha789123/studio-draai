/*
  vase-shape.js - the maths that turns a few simple numbers into the outline of a pot.
  You give it numbers like height, belly width and neck width, and it returns a list of
  2D points (radius, height): the "profile" of the pot, like the edge of a paper cut-out.
  js/scene/vase.js spins that profile around the middle to make the 3D shape (a lathe),
  and js/story/collection.js uses the same profile to draw flat SVG pictures when 3D
  is not available. This file does not need Three.js at all.

  Units: 1.0 is 30 cm in real life. All widths are radii (half the diameter).
*/

import { clamp, lerp, smoothstep } from '../utils/helpers.js';

// The numbers that describe a pot, with a calm medium vase as the default.
export const defaultShape = {
  height: 0.95, // total height
  bellyWidth: 0.3, // radius at the widest point
  bellyPosition: 0.42, // where the belly sits, from 0 (bottom) to 1 (top)
  neckWidth: 0.1, // radius at the narrowest point near the top
  lipFlare: 0.04, // how far the lip turns outwards past the neck
  footWidth: 0.17, // radius where the pot stands on the table
  wallThickness: 0.022, // thickness of the clay wall
  lumpiness: 0, // 0 is a thrown pot, 1 is a rough lump straight from the bag
  footRing: 1, // 0 is a raw flat base, 1 is a trimmed foot ring
  throwingLines: 1 // how strong the finger ridges are, from 0 to 1
};

export const shapeKeys = Object.keys(defaultShape);

// How many points each part of the profile gets. These counts never change while the
// pot morphs, which lets vase.js update the same 3D mesh instead of building a new one.
export const profileDetail = {
  desktop: { bottom: 4, outer: 88, lip: 9, inner: 52, fillet: 5, floor: 6 },
  mobile: { bottom: 3, outer: 56, lip: 7, inner: 32, fillet: 4, floor: 4 }
};

// Fill in any missing numbers with the defaults, so a piece only has to list what is special about it.
export function completeShape(partialShape) {
  return { ...defaultShape, ...partialShape };
}

// Mix two shapes. amount 0 gives shapeA, 1 gives shapeB, in between is a smooth morph.
export function mixShapes(shapeA, shapeB, amount) {
  const mixed = {};
  for (const key of shapeKeys) {
    mixed[key] = lerp(shapeA[key], shapeB[key], amount);
  }
  return mixed;
}

/*
  Step 1: a handful of control points along the outside of the pot.
  Think of them as the places where a potter's fingers decide the shape:
  the foot, the lower body, the belly, the shoulder, the neck and the lip.
  They go from the bottom up, so the heights always increase.
*/
function buildOuterControlPoints(shape) {
  const height = shape.height;
  const ring = shape.footRing;
  const bellyHeight = clamp(shape.bellyPosition, 0.12, 0.85) * height;

  // The neck sits roughly three quarters of the way between belly and lip.
  // When the neck is almost closed (a lump or a dome), it moves up to the top,
  // so the clay curves over smoothly instead of ending in a little spout.
  const closedness = 1 - smoothstep(0.004, 0.035, shape.neckWidth);
  const neckHeight = lerp(bellyHeight + (height - bellyHeight) * 0.72, height * 0.985, closedness);

  // A trimmed foot ring is cut in a little at the very bottom, then steps out.
  const baseRadius = shape.footWidth * (1 - 0.1 * ring);
  const footTopRadius = shape.footWidth * (1 - 0.03 * ring);

  return [
    { radius: baseRadius, height: 0 },
    { radius: footTopRadius, height: height * 0.04 },
    { radius: lerp(shape.footWidth, shape.bellyWidth, 0.62), height: lerp(height * 0.04, bellyHeight, 0.5) },
    { radius: shape.bellyWidth, height: bellyHeight },
    { radius: lerp(shape.bellyWidth, shape.neckWidth, lerp(0.58, 0.25, closedness)), height: lerp(bellyHeight, neckHeight, 0.5) },
    { radius: lerp(shape.neckWidth, shape.bellyWidth * 0.45, closedness), height: neckHeight },
    { radius: shape.neckWidth + shape.lipFlare, height: height }
  ];
}

/*
  Step 2: a smooth curve through the control points (centripetal Catmull-Rom).
  A Catmull-Rom curve passes exactly through every point and bends smoothly in between,
  like a flexible ruler. The "centripetal" version does not make loops or overshoot,
  which matters here because overshooting would make strange bulges in the clay.
  This function finds one point between p1 and p2, with t going from 0 to 1.
*/
function catmullRomPoint(p0, p1, p2, p3, t) {
  // Distances between neighbouring points decide how "fast" the curve moves through each part.
  const t0 = 0;
  const t1 = t0 + Math.pow(pointDistance(p0, p1), 0.5) + 1e-5;
  const t2 = t1 + Math.pow(pointDistance(p1, p2), 0.5) + 1e-5;
  const t3 = t2 + Math.pow(pointDistance(p2, p3), 0.5) + 1e-5;
  const time = lerp(t1, t2, t);

  // Three rounds of mixing (the Barry-Goldman method). Each round mixes the results of the one before.
  const a1 = mixPoints(p0, p1, (time - t0) / (t1 - t0));
  const a2 = mixPoints(p1, p2, (time - t1) / (t2 - t1));
  const a3 = mixPoints(p2, p3, (time - t2) / (t3 - t2));
  const b1 = mixPoints(a1, a2, (time - t0) / (t2 - t0));
  const b2 = mixPoints(a2, a3, (time - t1) / (t3 - t1));
  return mixPoints(b1, b2, (time - t1) / (t2 - t1));
}

function pointDistance(pointA, pointB) {
  return Math.hypot(pointB.radius - pointA.radius, pointB.height - pointA.height);
}

function mixPoints(pointA, pointB, amount) {
  return {
    radius: lerp(pointA.radius, pointB.radius, amount),
    height: lerp(pointA.height, pointB.height, amount)
  };
}

/*
  Step 3: walk along the smooth curve and take "count" points, spread out evenly.
  Long parts of the curve get more points than short ones, so the throwing lines
  (next step) are drawn with the same detail everywhere.
*/
function sampleSmoothCurve(controlPoints, count) {
  // Add an invisible extra point before the first and after the last one,
  // so the curve also knows which way to go at the two ends.
  const first = controlPoints[0];
  const second = controlPoints[1];
  const last = controlPoints[controlPoints.length - 1];
  const beforeLast = controlPoints[controlPoints.length - 2];
  const padded = [
    { radius: 2 * first.radius - second.radius, height: 2 * first.height - second.height },
    ...controlPoints,
    { radius: 2 * last.radius - beforeLast.radius, height: 2 * last.height - beforeLast.height }
  ];

  // Measure each segment roughly, to share out the points fairly.
  const segmentCount = controlPoints.length - 1;
  const segmentLengths = [];
  let totalLength = 0;
  for (let index = 0; index < segmentCount; index += 1) {
    const length = pointDistance(controlPoints[index], controlPoints[index + 1]) + 1e-4;
    segmentLengths.push(length);
    totalLength += length;
  }

  const samples = [];
  for (let sampleIndex = 0; sampleIndex < count; sampleIndex += 1) {
    // Where along the whole curve are we, from 0 to totalLength?
    let distanceLeft = (sampleIndex / (count - 1)) * totalLength;
    let segment = 0;
    while (segment < segmentCount - 1 && distanceLeft > segmentLengths[segment]) {
      distanceLeft -= segmentLengths[segment];
      segment += 1;
    }
    const t = clamp(distanceLeft / segmentLengths[segment], 0, 1);
    samples.push(catmullRomPoint(padded[segment], padded[segment + 1], padded[segment + 2], padded[segment + 3], t));
  }
  return samples;
}

/*
  Step 4: throwing lines. When you pull a wall up, your fingers leave soft ridges
  that go round the pot. We add them as a small sine wave in the radius:
  radius + tiny amount * sin(height * frequency). Two waves of different length are
  mixed so the ridges are not perfectly regular, just like real ones.
  The ridges fade out near the foot (that part gets trimmed) and right at the lip.
*/
function throwingLineOffset(height, shape, strength) {
  const ridgeSpacing = clamp(shape.height / 18, 0.03, 0.055);
  const frequency = (Math.PI * 2) / ridgeSpacing;
  const wave = Math.sin(height * frequency) + 0.35 * Math.sin(height * frequency * 2.3 + 1.7);
  // Some ridges are deeper than others, like real finger marks
  const unevenness = 0.55 + 0.45 * Math.sin(height * 7.3 + 0.8);
  const relativeHeight = height / shape.height;
  const fade = smoothstep(0.06, 0.2, relativeHeight) * (1 - smoothstep(0.9, 0.99, relativeHeight));
  const amplitude = 0.0015 * strength * shape.throwingLines;
  return wave * unevenness * amplitude * fade;
}

// Find the outside radius at a given height, by looking it up in the sampled outside points.
function outerRadiusAtHeight(outerPoints, height) {
  if (height <= outerPoints[0].height) {
    return outerPoints[0].radius;
  }
  for (let index = 1; index < outerPoints.length; index += 1) {
    const below = outerPoints[index - 1];
    const above = outerPoints[index];
    if (height <= above.height) {
      const amount = (height - below.height) / Math.max(above.height - below.height, 1e-6);
      return lerp(below.radius, above.radius, amount);
    }
  }
  return outerPoints[outerPoints.length - 1].radius;
}

/*
  The main function: from shape numbers to the full profile of the pot.
  The profile is one line that you could draw without lifting your pen:
    1. along the bottom, from the middle out to the foot
    2. up the outside wall
    3. over the rounded lip
    4. down the inside wall
    5. round the corner and across the inside floor, back to the middle
  Because it includes the inside, you can look into the pot from above.
*/
export function buildVaseProfile(shapeInput, detail = profileDetail.desktop) {
  const shape = completeShape(shapeInput);
  const profile = [];

  // Part 2 first, because the other parts depend on it: the outside wall.
  const outerPoints = sampleSmoothCurve(buildOuterControlPoints(shape), detail.outer);
  for (const point of outerPoints) {
    point.radius = Math.max(point.radius + throwingLineOffset(point.height, shape, 1), 0);
  }

  // Part 1: the bottom. A trimmed pot is slightly hollow underneath, inside the foot ring.
  const baseRadius = outerPoints[0].radius;
  const hollow = 0.008 * shape.footRing;
  for (let index = 0; index < detail.bottom; index += 1) {
    const amount = index / detail.bottom;
    const radius = baseRadius * amount * 0.92;
    const lift = hollow * (1 - smoothstep(0.55, 0.92, amount));
    profile.push({ radius, height: lift });
  }

  profile.push(...outerPoints);

  // Part 3: the lip, a half circle from the outside edge to the inside edge.
  const lipOuterRadius = outerPoints[outerPoints.length - 1].radius;
  const lipInnerRadius = Math.max(lipOuterRadius - shape.wallThickness, 0);
  const lipCentre = (lipOuterRadius + lipInnerRadius) / 2;
  const lipRound = (lipOuterRadius - lipInnerRadius) / 2;
  for (let index = 1; index <= detail.lip; index += 1) {
    const angle = (index / (detail.lip + 1)) * Math.PI;
    profile.push({
      radius: lipCentre + Math.cos(angle) * lipRound,
      height: shape.height + Math.sin(angle) * lipRound * 0.9
    });
  }

  // Part 4: the inside wall, going down. It follows the outside, minus the wall thickness.
  // The inside floor is a bit thicker than the wall, but never more than a third of the pot.
  const floorHeight = Math.max(shape.height * 0.05, Math.min(shape.wallThickness * 1.8, shape.height * 0.3));
  const insideBottomRadius = Math.max(outerRadiusAtHeight(outerPoints, floorHeight) - shape.wallThickness, 0);
  const filletSize = Math.min(shape.wallThickness * 1.6, insideBottomRadius * 0.5);
  const wallBottom = floorHeight + filletSize;

  for (let index = 0; index < detail.inner; index += 1) {
    // index 0 sits right at the lip, the last one just above the floor corner.
    const amount = index / (detail.inner - 1);
    const height = lerp(shape.height, wallBottom, amount);
    const outsideRadius = outerRadiusAtHeight(outerPoints, height);
    const radius = outsideRadius - shape.wallThickness + throwingLineOffset(height, shape, 1.4);
    profile.push({ radius: Math.max(radius, 0), height });
  }

  // Part 5a: a rounded corner (a quarter circle) where the inside wall turns into the floor.
  const lastWallRadius = profile[profile.length - 1].radius;
  for (let index = 1; index <= detail.fillet; index += 1) {
    const angle = (index / detail.fillet) * (Math.PI / 2);
    profile.push({
      radius: Math.max(lastWallRadius - filletSize + Math.cos(angle) * filletSize, 0),
      height: floorHeight + filletSize - Math.sin(angle) * filletSize
    });
  }

  // Part 5b: across the inside floor to the middle. It dips a tiny bit, like a real throwing floor.
  const floorStartRadius = profile[profile.length - 1].radius;
  for (let index = 1; index <= detail.floor; index += 1) {
    const amount = index / detail.floor;
    profile.push({
      radius: floorStartRadius * (1 - amount),
      height: floorHeight - Math.sin(amount * Math.PI * 0.5) * shape.wallThickness * 0.25
    });
  }

  return profile;
}

// The total number of points a profile has with a given detail level.
export function profilePointCount(detail) {
  return detail.bottom + detail.outer + detail.lip + detail.inner + detail.fillet + detail.floor;
}

/*
  Lumps: a lump of clay is not round. This gives a small push in or out depending on the
  angle around the pot and the height, made from a few overlapping sine waves.
  The result is between roughly -1 and 1. vase.js multiplies it by the lumpiness.
*/
export function lumpOffset(angle, relativeHeight) {
  return (
    0.5 * Math.sin(angle * 3 + 1.3 + relativeHeight * 2.1) +
    0.3 * Math.sin(angle * 4 - relativeHeight * 5.5 + 0.4) +
    0.25 * Math.sin(angle * 2 + relativeHeight * 9 + 2.2)
  );
}

// The outside radius at a height between 0 (foot) and 1 (lip), without throwing lines.
// Used to attach a handle to the side of a jug.
export function outsideRadiusAt(shapeInput, relativeHeight) {
  const shape = completeShape({ ...shapeInput, throwingLines: 0 });
  const outerPoints = sampleSmoothCurve(buildOuterControlPoints(shape), 64);
  return outerRadiusAtHeight(outerPoints, relativeHeight * shape.height);
}

/*
  A flat drawing of the pot for SVG: the outside line mirrored left and right.
  Used for the collection pictures and the fallback when WebGL does not work.
  Returns the "d" text for an SVG <path>, fitted inside a box of the given size.
*/
export function buildSilhouettePath(shapeInput, boxWidth, boxHeight, padding = 0.1) {
  const shape = completeShape({ ...shapeInput, throwingLines: 0 });
  const outerPoints = sampleSmoothCurve(buildOuterControlPoints(shape), 48);

  // Scale the pot to fit the box, keeping its proportions.
  let widest = 0;
  for (const point of outerPoints) {
    widest = Math.max(widest, point.radius);
  }
  const usableWidth = boxWidth * (1 - padding * 2);
  const usableHeight = boxHeight * (1 - padding * 2);
  const scale = Math.min(usableWidth / (widest * 2), usableHeight / shape.height);
  const centreX = boxWidth / 2;
  const groundY = boxHeight - (boxHeight - shape.height * scale) / 2;

  // Right side going up, then the left side coming back down.
  const right = outerPoints.map((point) => [centreX + point.radius * scale, groundY - point.height * scale]);
  const left = outerPoints
    .slice()
    .reverse()
    .map((point) => [centreX - point.radius * scale, groundY - point.height * scale]);

  const allPoints = [...right, ...left];
  const commands = allPoints.map((point, index) => {
    const letter = index === 0 ? 'M' : 'L';
    return letter + point[0].toFixed(1) + ' ' + point[1].toFixed(1);
  });
  return commands.join(' ') + ' Z';
}
