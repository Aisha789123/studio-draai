/*
  glazes.js - the five studio glazes, written as data.
  Each glaze has a code, a name, a colour, and how shiny it is.
  The 3D material (vase.js), the swatches in the glazes section, the collection and the
  "Design your own vase" tool all read from this one list.
*/

// "finish" says how the fired glaze catches the light:
//   glossy - smooth glass, sharp reflections (low roughness, clearcoat)
//   satin  - soft sheen
//   matte  - no shine at all, like stone
export const glazes = [
  {
    code: 'GL-01',
    name: 'Ash',
    colour: '#DAD6CC',
    finish: 'satin',
    line: 'Made with wood ash. It gives a soft, satin surface, and the result can vary from piece to piece.'
  },
  {
    code: 'GL-04',
    name: 'Celadon',
    colour: '#9DB3A0',
    finish: 'glossy',
    line: 'A translucent green glaze. The colour comes from a small amount of iron and collects darker in the grooves.'
  },
  {
    code: 'GL-07',
    name: 'Cobalt',
    colour: '#2C4A7A',
    finish: 'glossy',
    line: 'A deep blue made with cobalt oxide.'
  },
  {
    code: 'GL-09',
    name: 'Tenmoku',
    colour: '#3A2418',
    finish: 'glossy',
    line: 'A dark brown to black iron glaze. On edges and rims it turns brown where it is thinner.'
  },
  {
    code: 'GL-12',
    name: 'Shino',
    colour: '#E8C9A6',
    finish: 'matte',
    line: 'A warm, matte glaze that can go from creamy white to orange.'
  }
];

// How each finish translates into material settings for Three.js.
// roughness: 0 is a mirror, 1 is chalk. clearcoat: an extra glassy layer on top.
export const finishSettings = {
  glossy: { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 },
  satin: { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 },
  matte: { roughness: 0.82, clearcoat: 0.02, clearcoatRoughness: 0.6 }
};

// The look of the clay before it is glazed. Used during the process section.
export const rawClay = {
  code: 'RAW',
  name: 'Raw clay',
  colour: '#B9A792',
  finish: 'raw',
  line: 'Unfired stoneware, still a bit damp.'
};

finishSettings.raw = { roughness: 0.9, clearcoat: 0.001, clearcoatRoughness: 1 };

// Find a glaze by its code, for example findGlaze('GL-07'). Falls back to the first glaze.
export function findGlaze(code) {
  if (code === rawClay.code) {
    return rawClay;
  }
  const match = glazes.find((glaze) => glaze.code === code);
  return match || glazes[0];
}

// A short label like "Glossy" for the finish.
export function finishLabel(glaze) {
  return glaze.finish.charAt(0).toUpperCase() + glaze.finish.slice(1);
}
