// The shape of the ground, derived once from the tile map and the game seed:
// a smooth height field with the sea floor below sea level (y = 0), beaches
// rising out of the water, gentle rolling land inland and higher, craggier
// ground on rock. `groundHeightAt` is the one function everything drawn on
// land uses to stand on the ground (see docs/ARCHITECTURE.md, "3D convention").

import type { TileMap } from '../../simulation';
import { computeSignedCoastDistance } from './coastDistance';
import { createGroundSampleGrid, forEachSample, sampleBilinear, sampleCount, type GroundSampleGrid } from './groundSampleGrid';
import { layeredNoise, ridgedNoise, smoothStep } from './seededNoise';
import { computeTerrainWeights, type TerrainWeights } from './terrainWeights';

/** Sea around the map that still gets real ground, so coasts near the edge shelve naturally. */
const seaMarginTiles = 7;
const samplesPerTile = 3;

/** Beaches: how high the ground climbs within the first tile from the water's edge. */
const beachTopHeight = 0.1;
/** Inland: the broad rise towards an island's middle, reached this far from the coast. */
const inlandRiseHeight = 0.5;
const inlandRiseDistanceTiles = 7;
/** Broad, low hills a few tiles across, so an island has a shape even seen from far out. */
const broadHillHeight = 0.3;
const broadHillSizeTiles = 9;
/** Rolling relief on ordinary land; kept low so buildings and track sit well. */
const gentleReliefHeight = 0.22;
const forestExtraReliefHeight = 0.12;
/** Rock stands proud of the land around it, with craggy crests. */
const rockBaseHeight = 0.28;
const rockCragHeight = 0.6;
const oreMoundHeight = 0.12;
/** The sea floor drops this much per tile near the coast, and steepens farther out. */
const seaFloorShelfSlope = 0.32;
const seaFloorDeepeningRate = 0.22;
/** Where the sea floor levels out, well below where the water turns opaque. */
export const deepestSeaFloorHeight = -3.5;

export interface GroundField {
  readonly grid: GroundSampleGrid;
  readonly heights: Float32Array;
  /** Tiles from the coast: positive inland, negative at sea. */
  readonly signedCoastDistance: Float32Array;
  readonly terrainWeights: TerrainWeights;
  /** Height of the ground (or sea floor) at any world point. Off the grid it is the deep sea floor. */
  groundHeightAt(x: number, z: number): number;
  coastDistanceAt(x: number, z: number): number;
}

export function buildGroundField(map: TileMap, seed: number): GroundField {
  const grid = createGroundSampleGrid(map, seaMarginTiles, samplesPerTile);
  const signedCoastDistance = computeSignedCoastDistance(map, grid, seed);
  const terrainWeights = computeTerrainWeights(map, grid, seed);
  const heights = new Float32Array(sampleCount(grid));
  forEachSample(grid, (index, x, z) => {
    const coastDistance = signedCoastDistance[index] ?? 0;
    heights[index] = coastDistance >= 0
      ? landHeight(seed, x, z, coastDistance, weightsAt(terrainWeights, index))
      : seaFloorHeight(seed, x, z, -coastDistance);
  });
  return {
    grid,
    heights,
    signedCoastDistance,
    terrainWeights,
    groundHeightAt: (x, z) => sampleBilinear(grid, heights, x, z, deepestSeaFloorHeight),
    coastDistanceAt: (x, z) => sampleBilinear(grid, signedCoastDistance, x, z, -seaMarginTiles),
  };
}

interface WeightsAtSample {
  readonly forestFloor: number;
  readonly rock: number;
  readonly ore: number;
}

function weightsAt(weights: TerrainWeights, index: number): WeightsAtSample {
  return {
    forestFloor: weights.forestFloor[index] ?? 0,
    rock: weights.rock[index] ?? 0,
    ore: weights.ore[index] ?? 0,
  };
}

function landHeight(seed: number, x: number, z: number, coastDistance: number, weights: WeightsAtSample): number {
  // The slope at the waterline matches the sea floor's, so the coast has no crease.
  const beach = beachTopHeight * (1 - Math.exp(-coastDistance * (seaFloorShelfSlope / beachTopHeight)));
  const inland = inlandRiseHeight * smoothStep(0.8, inlandRiseDistanceTiles, coastDistance);
  // Relief fades out towards the beach so the waterline stays smooth.
  const awayFromBeach = smoothStep(0.4, 2.5, coastDistance);
  // Relief only ever lifts the land, so no hollow inland can dip below the sea.
  const reliefFraction = 0.5 + 0.5 * layeredNoise(seed + 401, x, z, 5);
  const relief = reliefFraction * (gentleReliefHeight + forestExtraReliefHeight * weights.forestFloor);
  const broadHills = broadHillHeight * Math.max(layeredNoise(seed + 409, x, z, broadHillSizeTiles, 2), 0);
  const crag = weights.rock * (rockBaseHeight + rockCragHeight * ridgedNoise(seed + 503, x, z, 2.2));
  const oreMound = weights.ore * oreMoundHeight * (0.5 + 0.5 * layeredNoise(seed + 601, x, z, 1.5));
  return beach + inland + (relief + broadHills + crag + oreMound) * awayFromBeach;
}

function seaFloorHeight(seed: number, x: number, z: number, distanceOutToSea: number): number {
  const depth = seaFloorShelfSlope * distanceOutToSea + seaFloorDeepeningRate * distanceOutToSea * distanceOutToSea;
  const ripples = layeredNoise(seed + 701, x, z, 3) * 0.15 * smoothStep(0.5, 2, distanceOutToSea);
  return Math.max(deepestSeaFloorHeight, -depth + ripples);
}
