// Aether at the surface, for instancing: a spray of pale crystals, blue at
// the tip and violet at the root, pushing up through a collar of grey rock.

import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { placed, type Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createCrystalGeometry } from '../parts/crystal';
import { createRockMassGeometry } from '../parts/rockMass';
import { toInstancedScenery, type InstancedSceneryModel } from './InstancedSceneryModel';
import { stillSceneryMaterial } from './sceneryMaterials';

interface CrystalShard {
  readonly at: Vec3;
  readonly height: number;
  readonly radius: number;
  readonly turn: Vec3;
  /** 0 is sky blue, 1 deep violet. */
  readonly violet: number;
}

const shards: readonly CrystalShard[] = [
  { at: [0, -0.04, 0], height: 0.34, radius: 0.05, turn: [0.08, 0.3, -0.06], violet: 0 },
  { at: [0.07, -0.04, 0.03], height: 0.24, radius: 0.04, turn: [0.18, 0, -0.42], violet: 0.45 },
  { at: [-0.07, -0.04, 0.02], height: 0.21, radius: 0.036, turn: [0.12, 0.8, 0.5], violet: 0.25 },
  { at: [0.01, -0.04, 0.09], height: 0.16, radius: 0.034, turn: [0.62, 0, 0.1], violet: 0.7 },
  { at: [-0.02, -0.04, -0.08], height: 0.19, radius: 0.032, turn: [-0.5, 0.4, 0.08], violet: 0.55 },
];
const collar: readonly { readonly at: Vec3; readonly size: Vec3; readonly seed: number }[] = [
  { at: [0.02, -0.025, 0.01], size: [0.15, 0.06, 0.13], seed: 331 },
  { at: [-0.13, -0.03, 0.08], size: [0.05, 0.04, 0.05], seed: 332 },
];

export function createAetherOutcropScenery(): InstancedSceneryModel {
  const outcrop = new ModelAssembly({ groundShadeHeight: 0.05, facetShadeVariation: 0.2, seed: 330 });
  for (const rock of collar) {
    outcrop.add(placed(createRockMassGeometry({ size: rock.size, seed: rock.seed, flatBottom: true, pointCount: 13 }), { at: rock.at }), palette.rock);
  }
  for (const shard of shards) {
    outcrop.add(placed(createCrystalGeometry(shard.height, shard.radius), { at: shard.at, turn: shard.turn }), mixOf(palette.aether, palette.aetherDeep, shard.violet));
  }
  return toInstancedScenery(outcrop, stillSceneryMaterial);
}
