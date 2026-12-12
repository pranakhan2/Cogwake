// What working the land leaves behind, for instancing beside the scenery it
// replaces: a tree stump with its pale cut face for felled forest, and a
// square-cut block of fresh stone with tool-dressed faces for quarried
// rock and dug ore. They show where the land has been worked until it grows
// or weathers back.

import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import { palette } from '../materials';
import { createColumnGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createRockMassGeometry } from '../parts/rockMass';
import { toInstancedScenery, type InstancedSceneryModel } from './InstancedSceneryModel';
import { stillSceneryMaterial } from './sceneryMaterials';

/** A low stump with a ring of bark, a pale sawn top, and a chip or two lying by it. */
export function createStumpScenery(): InstancedSceneryModel {
  const stump = new ModelAssembly({ groundShadeHeight: 0.04, facetShadeVariation: 0.06, seed: 301 });
  stump.add(createColumnGeometry(0.05, 0.06, 0.042, 7), palette.timberDark);
  stump.add(placed(createColumnGeometry(0.038, 0.008, 0.038, 7), { at: [0, 0.06, 0] }), palette.timberLight);
  stump.add(placed(createColumnGeometry(0.014, 0.05, 0.01, 5), { at: [0.05, 0, 0.01], turn: [0, 0, 1.2] }), palette.timberDark);
  stump.add(placed(createBevelledBoxGeometry({ width: 0.03, height: 0.008, depth: 0.018 }, 0.002), { at: [-0.06, 0, 0.04], turn: [0, 0.6, 0] }), palette.timberLight);
  return toInstancedScenery(stump, stillSceneryMaterial);
}

/** A flat-topped, square-cut block of pale fresh stone sitting on rubble, the face a quarryman left. */
export function createCutStoneScenery(): InstancedSceneryModel {
  const freshStone = mixOf(palette.stoneLight, palette.cream, 0.25);
  const cut = new ModelAssembly({ groundShadeHeight: 0.04, facetShadeVariation: 0.09, seed: 311 });
  cut.add(createBevelledBoxGeometry({ width: 0.17, height: 0.05, depth: 0.13 }, 0.008), freshStone);
  cut.add(placed(createBevelledBoxGeometry({ width: 0.08, height: 0.035, depth: 0.07 }, 0.006), { at: [0.03, 0.05, -0.01] }), mixOf(freshStone, palette.stoneDark, 0.2));
  const rubble: readonly [number, number, number][] = [
    [0.11, 0, 0.06],
    [-0.1, 0, 0.07],
    [-0.08, 0, -0.08],
  ];
  rubble.forEach((at, index) => {
    cut.add(placed(createRockMassGeometry({ size: [0.025, 0.018, 0.022], seed: 312 + index, flatBottom: true, pointCount: 8 }), { at }), mixOf(palette.rock, palette.stoneDark, 0.3));
  });
  return toInstancedScenery(cut, stillSceneryMaterial);
}
