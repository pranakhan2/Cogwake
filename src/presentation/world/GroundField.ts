// The shape of the ground, derived from the tile map, the height levels the
// rules use and the game seed: the land stands on its levels (levelledGround)
// with a little natural relief rolled over them, beaches rise out of the sea
// and riverbanks out of the rivers, and the sea floor shelves away below sea
// level (y = 0). Under track, roads and buildings the ground is graded to
// exactly the height they need (groundFormations), and graded again whenever
// they change. `groundHeightAt` is the one function everything drawn on land
// uses to stand on the ground (see docs/ARCHITECTURE.md, "3D convention").

import type { TileMap } from '../../simulation';
import { tileAt } from '../../simulation';
import type { HeightField } from '../../simulation/terrain';
import { computeSignedCoastDistance } from './coastDistance';
import { gradeGround, noFormations, type GroundFormations } from './groundFormations';
import { createGroundSampleGrid, forEachSample, sampleBilinear, sampleCount, type GroundSampleGrid } from './groundSampleGrid';
import { landBaseHeight } from './levelHeights';
import { levelledHeightAt } from './levelledGround';
import { layeredNoise, ridgedNoise, smoothStep } from './seededNoise';
import { computeTerrainWeights, type TerrainWeights } from './terrainWeights';

/** Sea around the map that still gets real ground, so coasts near the edge shelve naturally. */
const seaMarginTiles = 7;
const samplesPerTile = 3;

/** The shore climbs to the base height of level-0 land within about this far of the water's edge. */
const shoreRiseTiles = 0.35;
/** Rolling relief over the levels: kept low, so the levels the rules use stay plain to see. */
const gentleReliefHeight = 0.05;
const forestExtraReliefHeight = 0.04;
/** Rock is craggy on top of the level it stands at. */
const rockCragHeight = 0.12;
const oreMoundHeight = 0.05;
/** Clay beds barely swell: this share of an ore mound. */
const clayMoundShare = 0.35;
/** The sea floor drops this much per tile near the coast, and steepens farther out. */
const seaFloorShelfSlope = 0.55;
const seaFloorDeepeningRate = 0.22;
/** Where the sea floor levels out, well below where the water turns opaque. */
export const deepestSeaFloorHeight = -3.5;

export interface GroundShapeSources {
  readonly map: TileMap;
  readonly heights: HeightField;
  readonly seed: number;
}

export class GroundField {
  readonly grid: GroundSampleGrid;
  /** The ground as it is now, graded under whatever is built. */
  readonly heights: Float32Array;
  /** The ground as nature made it, before any grading. */
  readonly naturalHeights: Float32Array;
  /** Tiles from the coast: positive inland, negative at sea. */
  readonly signedCoastDistance: Float32Array;
  readonly terrainWeights: TerrainWeights;
  private readonly map: TileMap;

  constructor(sources: GroundShapeSources) {
    const { map, heights, seed } = sources;
    this.map = map;
    this.grid = createGroundSampleGrid(map, seaMarginTiles, samplesPerTile);
    this.signedCoastDistance = computeSignedCoastDistance(map, this.grid, seed);
    this.terrainWeights = computeTerrainWeights(map, this.grid, seed);
    this.naturalHeights = new Float32Array(sampleCount(this.grid));
    forEachSample(this.grid, (index, x, z) => {
      const coastDistance = this.signedCoastDistance[index] ?? 0;
      this.naturalHeights[index] = coastDistance >= 0
        ? this.naturalLandHeight(heights, seed, index, x, z, coastDistance)
        : seaFloorHeight(seed, x, z, -coastDistance);
    });
    this.heights = Float32Array.from(this.naturalHeights);
  }

  /** Height of the ground (or sea floor) at any world point. Off the grid it is the deep sea floor. */
  readonly groundHeightAt = (x: number, z: number): number => sampleBilinear(this.grid, this.heights, x, z, deepestSeaFloorHeight);

  coastDistanceAt(x: number, z: number): number {
    return sampleBilinear(this.grid, this.signedCoastDistance, x, z, -seaMarginTiles);
  }

  /**
   * Grades the ground to the formations (replacing any earlier grading) and
   * returns the indices of the samples whose height changed, so the mesh and
   * its colours can be brought up to date there alone.
   */
  applyFormations(formations: GroundFormations = noFormations): number[] {
    const graded = gradeGround(this.grid, formations, (x, z) => this.isWaterAt(x, z));
    const changed: number[] = [];
    for (let index = 0; index < this.heights.length; index += 1) {
      const natural = this.naturalHeights[index] ?? 0;
      const hold = graded.hold[index] ?? 0;
      const height = natural + ((graded.height[index] ?? natural) - natural) * hold;
      if (Math.abs(height - (this.heights[index] ?? 0)) > 1e-5) {
        this.heights[index] = height;
        changed.push(index);
      }
    }
    return changed;
  }

  private isWaterAt(x: number, z: number): boolean {
    const tile = tileAt(this.map, { column: Math.round(x), row: Math.round(z) });
    return tile === null || tile.terrain === 'ocean';
  }

  private naturalLandHeight(heights: HeightField, seed: number, index: number, x: number, z: number, coastDistance: number): number {
    const weights = this.terrainWeights;
    const shore = landBaseHeight * (1 - Math.exp(-coastDistance / shoreRiseTiles * 2.2));
    // Relief fades out towards the water so shores and riverbanks stay smooth.
    const awayFromWater = smoothStep(0.25, 1.4, coastDistance);
    // Relief only ever lifts the land, so no hollow inland can dip below the sea.
    const reliefFraction = 0.5 + 0.5 * layeredNoise(seed + 401, x, z, 3);
    const relief = reliefFraction * (gentleReliefHeight + forestExtraReliefHeight * (weights.forestFloor[index] ?? 0));
    const crag = (weights.rock[index] ?? 0) * rockCragHeight * ridgedNoise(seed + 503, x, z, 1.6);
    const oreMound = ((weights.ore[index] ?? 0) + (weights.coal[index] ?? 0) + (weights.copper[index] ?? 0) + (weights.aether[index] ?? 0) + (weights.clay[index] ?? 0) * clayMoundShare) * oreMoundHeight * (0.5 + 0.5 * layeredNoise(seed + 601, x, z, 1.5));
    return shore + levelledHeightAt(heights, x, z) + (relief + crag + oreMound) * awayFromWater;
  }
}

function seaFloorHeight(seed: number, x: number, z: number, distanceOutToSea: number): number {
  const depth = seaFloorShelfSlope * distanceOutToSea + seaFloorDeepeningRate * distanceOutToSea * distanceOutToSea;
  const ripples = layeredNoise(seed + 701, x, z, 3) * 0.15 * smoothStep(0.5, 2, distanceOutToSea);
  return Math.max(deepestSeaFloorHeight, -depth + ripples);
}
