// A small patch of wheat for instancing around farms: three ridged rows of
// ripening grain that sway in the wind.

import { ModelAssembly } from '../assembly/ModelAssembly';
import { addCropRows } from '../parts/cropRows';
import { toInstancedScenery } from './InstancedSceneryModel';
import type { InstancedSceneryModel } from './InstancedSceneryModel';
import { swayingSceneryMaterial } from './sceneryMaterials';

/** The patch covers about this many units on a side, so four fill a tile. */
export const cropPatchSize = 0.45;

export function createCropPatchScenery(): InstancedSceneryModel {
  const patch = new ModelAssembly({ groundShadeHeight: 0.04, seed: 251 });
  addCropRows(patch, { at: [0, 0, 0], rowLength: cropPatchSize, depth: cropPatchSize, rowCount: 3, tuftsPerRow: 5, seed: 252 });
  return toInstancedScenery(patch, swayingSceneryMaterial);
}
