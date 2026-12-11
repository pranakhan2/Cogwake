// How strongly each kind of ground shows at every sample: forest floor, rock,
// fertile soil and ore, with grass filling the rest. The tile map's hard
// edges are wobbled with noise and blurred, so patches of terrain merge into
// one another naturally instead of meeting along tile lines.

import type { TerrainKind } from '../../game-data';
import type { TileMap } from '../../simulation';
import { tileAt } from '../../simulation';
import { forEachSample, gaussianBlur, sampleCount, type GroundSampleGrid } from './groundSampleGrid';
import { layeredNoise } from './seededNoise';

/** The ground looks that blend together. Shore and grass both look like grass; sand comes from the coast distance. */
export type GroundLook = 'forestFloor' | 'rock' | 'soil' | 'ore';
export const groundLooks: readonly GroundLook[] = ['forestFloor', 'rock', 'soil', 'ore'];

const groundLookOfTerrain: Readonly<Record<TerrainKind, GroundLook | null>> = {
  ocean: null,
  shore: null,
  grass: null,
  forest: 'forestFloor',
  rock: 'rock',
  fertileSoil: 'soil',
  ironOreDeposit: 'ore',
};

/** How far a patch's edge may be pushed in or out by noise, in tiles. */
const patchEdgeWobbleTiles = 0.45;
const patchEdgeFeatureSizeTiles = 1.6;
/** Width of the soft band where two kinds of ground meet. */
const patchEdgeSoftnessTiles = 0.28;

export type TerrainWeights = Readonly<Record<GroundLook, Float32Array>>;

export function computeTerrainWeights(map: TileMap, grid: GroundSampleGrid, seed: number): TerrainWeights {
  const sharpWeights = {
    forestFloor: new Float32Array(sampleCount(grid)),
    rock: new Float32Array(sampleCount(grid)),
    soil: new Float32Array(sampleCount(grid)),
    ore: new Float32Array(sampleCount(grid)),
  };
  forEachSample(grid, (index, x, z) => {
    const wobbledX = x + layeredNoise(seed + 211, x, z, patchEdgeFeatureSizeTiles) * patchEdgeWobbleTiles;
    const wobbledZ = z + layeredNoise(seed + 307, x, z, patchEdgeFeatureSizeTiles) * patchEdgeWobbleTiles;
    const tile = tileAt(map, { column: Math.round(wobbledX), row: Math.round(wobbledZ) });
    const look = tile === null ? null : groundLookOfTerrain[tile.terrain];
    if (look !== null) {
      sharpWeights[look][index] = 1;
    }
  });
  return {
    forestFloor: gaussianBlur(grid, sharpWeights.forestFloor, patchEdgeSoftnessTiles),
    rock: gaussianBlur(grid, sharpWeights.rock, patchEdgeSoftnessTiles),
    soil: gaussianBlur(grid, sharpWeights.soil, patchEdgeSoftnessTiles),
    ore: gaussianBlur(grid, sharpWeights.ore, patchEdgeSoftnessTiles),
  };
}
