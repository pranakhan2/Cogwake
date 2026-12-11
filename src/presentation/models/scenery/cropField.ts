// A whole tile's crop field for instancing on fertile soil around farms:
// neat rows of grain on dark furrowed earth. Ripe golden fields and young
// green ones are separate models, so the land around a farm becomes a
// patchwork; neighbouring fields also run their rows different ways.

import { ModelAssembly } from '../assembly/ModelAssembly';
import { addCropRows } from '../parts/cropRows';
import { toInstancedScenery } from './InstancedSceneryModel';
import type { InstancedSceneryModel } from './InstancedSceneryModel';
import { swayingSceneryMaterial } from './sceneryMaterials';

export type CropVariant = 'ripeGrain' | 'youngGrain';
export const cropVariants: readonly CropVariant[] = ['ripeGrain', 'youngGrain'];

/** A field covers about this many units on a side: a tile, less a narrow margin where fields meet. */
export const cropFieldSize = 0.9;
const rowsPerField = 9;
const ripenessOfVariant: Record<CropVariant, number> = { ripeGrain: 1, youngGrain: 0.15 };

export function createCropFieldScenery(variant: CropVariant): InstancedSceneryModel {
  const field = new ModelAssembly({ groundShadeHeight: 0.05, facetShadeVariation: 0.07, seed: 251 });
  addCropRows(field, {
    at: [0, 0, 0],
    rowLength: cropFieldSize,
    depth: cropFieldSize,
    rowCount: rowsPerField,
    ripeness: ripenessOfVariant[variant],
    seed: 252 + cropVariants.indexOf(variant),
  });
  return toInstancedScenery(field, swayingSceneryMaterial);
}
