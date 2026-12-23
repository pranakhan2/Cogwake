// How strongly each kind of ground shows at every sample: forest floor, rock,
// fertile soil, ore, coal, clay, copper, thin scrub, wet marsh,
// red rock, heath, aether and cliff edge, with grass filling the rest. The tile map's hard
// edges are wobbled with noise and blurred, so patches of terrain merge into
// one another naturally instead of meeting along tile lines.

import type { TerrainKind } from '../../game-data';
import type { Tile, TileMap } from '../../simulation';
import { tileAt } from '../../simulation';
import { forEachSample, gaussianBlur, sampleCount, type GroundSampleGrid } from './groundSampleGrid';
import { openGroundOf } from './openGround';
import { layeredNoise } from './seededNoise';

/** The ground looks that blend together. Shore and grass both look like grass; sand comes from the coast distance. */
export type GroundLook = 'forestFloor' | 'rock' | 'soil' | 'ore' | 'coal' | 'clay' | 'copper' | 'scrub' | 'marsh' | 'redRock' | 'heath' | 'aether' | 'cliff';
export const groundLooks: readonly GroundLook[] = ['forestFloor', 'rock', 'soil', 'ore', 'coal', 'clay', 'copper', 'scrub', 'marsh', 'redRock', 'heath', 'aether', 'cliff'];

const groundLookOfTerrain: Readonly<Record<TerrainKind, GroundLook | null>> = {
  ocean: null,
  shore: null,
  grass: null,
  forest: 'forestFloor',
  rock: 'rock',
  fertileSoil: 'soil',
  ironOreDeposit: 'ore',
  coalSeam: 'coal',
  clayBed: 'clay',
  copperLode: 'copper',
  cliff: 'cliff',
  aetherVein: 'aether',
};

function groundLookOf(tile: Tile): GroundLook | null {
  if (tile.terrain !== 'grass') {
    return groundLookOfTerrain[tile.terrain];
  }
  const openGround = openGroundOf(tile);
  return openGround === 'meadow' ? null : openGround;
}

/** How far a patch's edge may be pushed in or out by noise, in tiles. */
const patchEdgeWobbleTiles = 0.45;
const patchEdgeFeatureSizeTiles = 1.6;
/** Width of the soft band where two kinds of ground meet. */
const patchEdgeSoftnessTiles = 0.4;

export type TerrainWeights = Readonly<Record<GroundLook, Float32Array>>;

export function computeTerrainWeights(map: TileMap, grid: GroundSampleGrid, seed: number): TerrainWeights {
  const sharpWeights = {
    forestFloor: new Float32Array(sampleCount(grid)),
    rock: new Float32Array(sampleCount(grid)),
    soil: new Float32Array(sampleCount(grid)),
    ore: new Float32Array(sampleCount(grid)),
    coal: new Float32Array(sampleCount(grid)),
    clay: new Float32Array(sampleCount(grid)),
    copper: new Float32Array(sampleCount(grid)),
    scrub: new Float32Array(sampleCount(grid)),
    marsh: new Float32Array(sampleCount(grid)),
    redRock: new Float32Array(sampleCount(grid)),
    heath: new Float32Array(sampleCount(grid)),
    aether: new Float32Array(sampleCount(grid)),
    cliff: new Float32Array(sampleCount(grid)),
  };
  forEachSample(grid, (index, x, z) => {
    const wobbledX = x + layeredNoise(seed + 211, x, z, patchEdgeFeatureSizeTiles) * patchEdgeWobbleTiles;
    const wobbledZ = z + layeredNoise(seed + 307, x, z, patchEdgeFeatureSizeTiles) * patchEdgeWobbleTiles;
    const tile = tileAt(map, { column: Math.round(wobbledX), row: Math.round(wobbledZ) });
    const look = tile === null ? null : groundLookOf(tile);
    if (look !== null) {
      sharpWeights[look][index] = 1;
    }
  });
  return {
    forestFloor: gaussianBlur(grid, sharpWeights.forestFloor, patchEdgeSoftnessTiles),
    rock: gaussianBlur(grid, sharpWeights.rock, patchEdgeSoftnessTiles),
    soil: gaussianBlur(grid, sharpWeights.soil, patchEdgeSoftnessTiles),
    ore: gaussianBlur(grid, sharpWeights.ore, patchEdgeSoftnessTiles),
    coal: gaussianBlur(grid, sharpWeights.coal, patchEdgeSoftnessTiles),
    clay: gaussianBlur(grid, sharpWeights.clay, patchEdgeSoftnessTiles),
    copper: gaussianBlur(grid, sharpWeights.copper, patchEdgeSoftnessTiles),
    scrub: gaussianBlur(grid, sharpWeights.scrub, patchEdgeSoftnessTiles),
    marsh: gaussianBlur(grid, sharpWeights.marsh, patchEdgeSoftnessTiles),
    redRock: gaussianBlur(grid, sharpWeights.redRock, patchEdgeSoftnessTiles),
    heath: gaussianBlur(grid, sharpWeights.heath, patchEdgeSoftnessTiles),
    aether: gaussianBlur(grid, sharpWeights.aether, patchEdgeSoftnessTiles),
    cliff: gaussianBlur(grid, sharpWeights.cliff, patchEdgeSoftnessTiles),
  };
}
