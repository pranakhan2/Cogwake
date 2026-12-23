// Clay at the surface, for instancing: soft low lumps slumping into a dark,
// wet hollow, a cracked slab or two dried pale on top.

import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { placed, type Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createDiscGeometry } from '../parts/basicSolids';
import { createRockMassGeometry } from '../parts/rockMass';
import { toInstancedScenery, type InstancedSceneryModel } from './InstancedSceneryModel';
import { stillSceneryMaterial } from './sceneryMaterials';

interface ClayLump {
  readonly at: Vec3;
  /** Half extents. */
  readonly size: Vec3;
  readonly seed: number;
  /** 0 is dry and pale; 1 is wet through. */
  readonly wetness: number;
}

const lumps: readonly ClayLump[] = [
  { at: [-0.06, 0, -0.05], size: [0.14, 0.04, 0.1], seed: 291, wetness: 0.35 },
  { at: [0.1, 0, 0.05], size: [0.09, 0.03, 0.08], seed: 292, wetness: 0.1 },
  { at: [-0.1, 0, 0.09], size: [0.07, 0.022, 0.06], seed: 293, wetness: 0.7 },
  { at: [-0.05, 0.03, -0.06], size: [0.07, 0.02, 0.05], seed: 294, wetness: 0 },
];
const hollowRadius = 0.2;

export function createClayOutcropScenery(): InstancedSceneryModel {
  const outcrop = new ModelAssembly({ groundShadeHeight: 0.03, facetShadeVariation: 0.1, seed: 290 });
  outcrop.add(placed(createDiscGeometry(hollowRadius, 0.01, 11), { at: [0, 0.004, 0], turn: [Math.PI / 2, 0, 0] }), palette.clayWet);
  for (const lump of lumps) {
    const geometry = createRockMassGeometry({ size: lump.size, seed: lump.seed, flatBottom: true, pointCount: 18 });
    outcrop.add(placed(geometry, { at: lump.at }), mixOf(palette.clay, palette.clayWet, lump.wetness));
  }
  return toInstancedScenery(outcrop, stillSceneryMaterial);
}
