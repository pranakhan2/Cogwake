// The colours of the ground, blended by terrainColours.

import { Color } from 'three';

/** Nature is soft and a little desaturated so the machinery stands out (docs/ART_GUIDE.md). */
export const groundPalette = {
  grass: new Color('#88a85f'),
  lushGrass: new Color('#76a05e'),
  drierGrass: new Color('#bdb57c'),
  /** A slightly blue-green meadow tone for gentle variation across open grass. */
  coolGrass: new Color('#7fa478'),
  forestFloor: new Color('#5a7a42'),
  rock: new Color('#958d7a'),
  paleRock: new Color('#ada48e'),
  /** The darker bands of rock strata on a cliff face. */
  cliffShadow: new Color('#6f6658'),
  /** Warm tilled earth, close in tone to ripe crops so fields read as one patch. */
  soil: new Color('#b49c62'),
  ore: new Color('#94583a'),
  /** Slate-dark earth where the coal seams come to the surface. */
  coal: new Color('#3d3c40'),
  /** The thin, dry turf of a barren island. */
  scrub: new Color('#8f8a68'),
  /** Sodden turf, and the dark pools that stand in its hollows. */
  marsh: new Color('#76875a'),
  marshPool: new Color('#4c6a63'),
  /** Slick clay, warm where it has dried and dark where it is wet. */
  clay: new Color('#b9805a'),
  wetClay: new Color('#8d5a40'),
  /** Bare rust-red rock, and the verdigris that streaks it. */
  redRock: new Color('#a4664a'),
  verdigris: new Color('#6fa38c'),
  /** Copper lodes at the surface: green crust over raw metal. */
  copper: new Color('#4a9580'),
  rawCopper: new Color('#b06a43'),
  /** High turf, cool and pale, with heather in bloom across it. */
  heath: new Color('#86a583'),
  heather: new Color('#a48bb0'),
  /** Rock with aether in it: violet-grey, shot with pale blue. */
  aetherRock: new Color('#7d7a9e'),
  aether: new Color('#a5d6ea'),
  sand: new Color('#e3cf9b'),
  wetSand: new Color('#b9a476'),
  seabed: new Color('#6f8a72'),
};
