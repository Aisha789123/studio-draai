/*
  pieces.js - the six pieces in the collection, written as data.
  Each piece has the text for the grid and the side panel (number, size, clay, price),
  and a "shape" with the numbers that js/scene/vase-shape.js turns into a 3D form.
  The pictures in the collection are rendered from these numbers when the page loads,
  so there are no photos: change a number here and the picture changes too.

  Shape units: 1.0 is 30 cm in real life. All widths are radii (half the diameter).
*/

export const pieces = [
  {
    id: 'kom-03',
    number: '014',
    title: 'Kom 03',
    type: 'Bowl',
    glaze: 'GL-04',
    size: 'Ø 15 × 8 cm',
    clay: 'Speckled stoneware',
    price: 48,
    sold: false,
    note: 'A breakfast bowl. The celadon gathers in the throwing rings on the inside, so it looks a little different with yoghurt than with soup.',
    shape: {
      height: 0.27,
      footWidth: 0.1,
      bellyWidth: 0.235,
      bellyPosition: 0.72,
      neckWidth: 0.25,
      lipFlare: 0.008,
      wallThickness: 0.016,
      footRing: 1,
      throwingLines: 0.6
    }
  },
  {
    id: 'tall-vase',
    number: '021',
    title: 'Tall vase',
    type: 'Vase',
    glaze: 'GL-09',
    size: 'Ø 13 × 34 cm',
    clay: 'Iron-rich stoneware',
    price: 165,
    sold: true,
    note: 'Thrown in two parts and joined while still soft. The tenmoku breaks to rust where the shoulder turns.',
    shape: {
      height: 1.13,
      footWidth: 0.13,
      bellyWidth: 0.215,
      bellyPosition: 0.3,
      neckWidth: 0.085,
      lipFlare: 0.035,
      wallThickness: 0.018,
      footRing: 1,
      throwingLines: 0.6
    }
  },
  {
    id: 'kan',
    number: '027',
    title: 'Kan',
    type: 'Jug',
    glaze: 'GL-12',
    size: 'Ø 12 × 22 cm, 1 litre',
    clay: 'Buff stoneware',
    price: 95,
    sold: false,
    note: 'Pours without dripping, which took eleven tries. The handle is pulled, not rolled, so it is thinner than it looks.',
    handle: true,
    shape: {
      height: 0.73,
      footWidth: 0.15,
      bellyWidth: 0.2,
      bellyPosition: 0.36,
      neckWidth: 0.135,
      lipFlare: 0.03,
      wallThickness: 0.017,
      footRing: 1,
      throwingLines: 0.6
    }
  },
  {
    id: 'wide-bowl',
    number: '033',
    title: 'Wide bowl',
    type: 'Serving bowl',
    glaze: 'GL-01',
    size: 'Ø 31 × 9 cm',
    clay: 'Speckled stoneware',
    price: 120,
    sold: false,
    note: 'For salad, bread or a pile of mandarins. The ash glaze runs slightly towards the middle and leaves a pale ring.',
    shape: {
      height: 0.3,
      footWidth: 0.16,
      bellyWidth: 0.47,
      bellyPosition: 0.8,
      neckWidth: 0.51,
      lipFlare: 0.012,
      wallThickness: 0.02,
      footRing: 1,
      throwingLines: 0.6
    }
  },
  {
    id: 'beker-set',
    number: '038',
    title: 'Beker, set of two',
    type: 'Cups',
    glaze: 'GL-07',
    size: 'Ø 8 × 10 cm, 250 ml each',
    clay: 'Porcelain stoneware',
    price: 58,
    sold: false,
    note: 'No handles, on purpose: you hold them with both hands and wait until the coffee is cool enough.',
    count: 2,
    shape: {
      height: 0.33,
      footWidth: 0.11,
      bellyWidth: 0.135,
      bellyPosition: 0.42,
      neckWidth: 0.13,
      lipFlare: 0.006,
      wallThickness: 0.012,
      footRing: 1,
      throwingLines: 0.35
    }
  },
  {
    id: 'bottle',
    number: '040',
    title: 'Bottle',
    type: 'Bottle vase',
    glaze: 'GL-04',
    size: 'Ø 11 × 26 cm',
    clay: 'Speckled stoneware',
    price: 110,
    sold: true,
    note: 'A narrow neck for one branch, not a bouquet. Closing the neck on the wheel is the hardest move in this collection.',
    shape: {
      height: 0.87,
      footWidth: 0.135,
      bellyWidth: 0.185,
      bellyPosition: 0.32,
      neckWidth: 0.042,
      lipFlare: 0.022,
      wallThickness: 0.016,
      footRing: 1,
      throwingLines: 0.6
    }
  }
];

// Write a price the Dutch way, for example 48 becomes "€ 48".
export function formatPrice(price) {
  return '€ ' + price.toLocaleString('nl-NL');
}
