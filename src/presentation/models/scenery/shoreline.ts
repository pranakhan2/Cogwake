// Things washed up or lying about along the beach, for instancing: a
// bleached driftwood log with a stub of a branch, and a scatter of smooth
// pebbles. They break up the long plain band of sand around each island.

import { ModelAssembly, mixOf } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import { createSeededRandom } from '../assembly/seededRandom';
import { palette } from '../materials';
import { createRodGeometry } from '../parts/basicSolids';
import { createLumpyBallGeometry } from '../parts/lumpyBall';
import { toInstancedScenery } from './InstancedSceneryModel';
import type { InstancedSceneryModel } from './InstancedSceneryModel';
import { stillSceneryMaterial } from './sceneryMaterials';

export type ShoreVariant = 'driftwood' | 'pebbles';
export const shoreVariants: readonly ShoreVariant[] = ['driftwood', 'pebbles'];

const bleachedWood = mixOf(palette.barkPale, palette.timberLight, 0.35);

export function createShoreScenery(variant: ShoreVariant): InstancedSceneryModel {
  const debris = new ModelAssembly({ groundShadeHeight: 0.03, facetShadeVariation: 0.06, seed: shoreVariants.indexOf(variant) + 401 });
  if (variant === 'driftwood') addDriftwood(debris);
  else addPebbles(debris);
  return toInstancedScenery(debris, stillSceneryMaterial);
}

function addDriftwood(debris: ModelAssembly): void {
  debris.add(createRodGeometry([-0.14, 0.012, -0.02], [0.13, 0.016, 0.03], 0.014, 6), bleachedWood);
  debris.add(createRodGeometry([0.04, 0.015, 0.01], [0.09, 0.02, -0.05], 0.007, 5), mixOf(bleachedWood, palette.timber, 0.3));
  debris.add(createRodGeometry([-0.09, 0.012, -0.01], [-0.13, 0.014, 0.05], 0.006, 5), bleachedWood);
}

function addPebbles(debris: ModelAssembly): void {
  const random = createSeededRandom(409);
  for (let pebble = 0; pebble < 7; pebble += 1) {
    const around = random.between(0, Math.PI * 2);
    const reach = 0.09 * Math.sqrt(random.next());
    const size = random.between(0.012, 0.026);
    const stone = createLumpyBallGeometry({ radius: size, lumpiness: 0.15, seed: pebble + 3, detail: 0 });
    const colour = mixOf(palette.stoneLight, palette.stoneDark, random.between(0, 0.7));
    debris.add(placed(stone, { at: [Math.cos(around) * reach, size * 0.3, Math.sin(around) * reach], scale: [1.2, 0.6, 1] }), colour);
  }
}
