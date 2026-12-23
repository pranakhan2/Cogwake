// Tunable numbers for the height of the land (see GAME_DESIGN.md section 4,
// "The land") and for the river or inlet each island is given. Generation
// code lives in src/simulation/terrain; these are its settings.

import type { IslandRole } from './islands';

export interface HillSettings {
  /** How many broad hills rise on the island. */
  readonly hillCount: number;
  /** Levels a hill adds at its crest, above the land it stands on. */
  readonly crestRiseLevels: number;
  /** How far the long, gentle side of a hill reaches from its crest. */
  readonly gentleSideReachTiles: number;
  /** How far the short, steep side reaches; small enough that track cannot climb it. */
  readonly steepSideReachTiles: number;
  /** A hill's crest stands at least this far from water, so hills rise inland. */
  readonly crestMinimumTilesFromWater: number;
}

/** A river cuts right across the island; an inlet is a narrow bay that reaches partway in. */
export type WaterwayKind = 'river' | 'inlet';

export interface WaterwaySettings {
  readonly kind: WaterwayKind;
  /** Width of the water, in tiles: one or two, so a straight bridge can always span it. */
  readonly widthTiles: number;
  /** The water keeps at least this far from the island centre, where the first depot stands. */
  readonly clearanceFromCentreTiles: number;
  /** An inlet runs inland until it is this far from where it left the sea. */
  readonly inletLengthTiles: number;
}

export interface IslandHeightSettings {
  readonly role: IslandRole;
  /** A low island: its land away from hills stops at this level instead of the world's highestLevelAwayFromHills. */
  readonly highestLevelAwayFromHills?: number;
  /**
   * A mesa: the whole island, rim and all, stands this many levels up, and
   * its own rises and hills start from there. None unless given.
   */
  readonly standsOnLevels?: number;
  readonly hills: HillSettings;
  /** Null for an island with no river or inlet. */
  readonly waterway: WaterwaySettings | null;
}

export interface TerrainHeightSettings {
  /** Highest level any tile reaches above what its island stands on. Shores and riverbanks are level 0. */
  readonly highestLevel: number;
  /** Away from hills the land rises one level for every this many tiles inland. */
  readonly tilesInlandPerLevel: number;
  /** Away from hills the land rises no higher than this; hills stand above it. */
  readonly highestLevelAwayFromHills: number;
  /** Rock stands this many levels above the land around it ("rock is usually high ground"). */
  readonly rockRiseLevels: number;
  /** Neighbouring land tiles never differ by more than this; one step more than track can climb. */
  readonly largestStepBetweenNeighboursLevels: number;
  /** Height of one level in world units, so the 3D world draws the heights the rules use. */
  readonly levelHeightWorldUnits: number;
  readonly islands: readonly IslandHeightSettings[];
}

export const terrainHeightSettings: TerrainHeightSettings = {
  highestLevel: 4,
  tilesInlandPerLevel: 4,
  highestLevelAwayFromHills: 2,
  rockRiseLevels: 1,
  largestStepBetweenNeighboursLevels: 2,
  levelHeightWorldUnits: 0.3,
  islands: [
    {
      role: 'home',
      hills: {
        hillCount: 5,
        crestRiseLevels: 2.6,
        gentleSideReachTiles: 8,
        steepSideReachTiles: 2,
        crestMinimumTilesFromWater: 4,
      },
      waterway: { kind: 'river', widthTiles: 1, clearanceFromCentreTiles: 9, inletLengthTiles: 0 },
    },
    {
      role: 'iron',
      hills: {
        hillCount: 2,
        crestRiseLevels: 2.4,
        gentleSideReachTiles: 5,
        steepSideReachTiles: 2,
        crestMinimumTilesFromWater: 3,
      },
      waterway: { kind: 'inlet', widthTiles: 1, clearanceFromCentreTiles: 3, inletLengthTiles: 9 },
    },
    {
      role: 'coal',
      hills: {
        hillCount: 2,
        crestRiseLevels: 2.4,
        gentleSideReachTiles: 5,
        steepSideReachTiles: 2,
        crestMinimumTilesFromWater: 3,
      },
      waterway: { kind: 'inlet', widthTiles: 1, clearanceFromCentreTiles: 3, inletLengthTiles: 7 },
    },
    {
      // Flats, level with the sea: only its few rocks stand up at all.
      role: 'clay',
      highestLevelAwayFromHills: 0,
      hills: {
        hillCount: 0,
        crestRiseLevels: 0,
        gentleSideReachTiles: 1,
        steepSideReachTiles: 1,
        crestMinimumTilesFromWater: 3,
      },
      waterway: { kind: 'inlet', widthTiles: 1, clearanceFromCentreTiles: 3, inletLengthTiles: 8 },
    },
    {
      // Crags: the most hills for its size of any island.
      role: 'copper',
      hills: {
        hillCount: 3,
        crestRiseLevels: 2.4,
        gentleSideReachTiles: 5,
        steepSideReachTiles: 2,
        crestMinimumTilesFromWater: 3,
      },
      waterway: { kind: 'inlet', widthTiles: 1, clearanceFromCentreTiles: 3, inletLengthTiles: 6 },
    },
    {
      // A tall pillar of rock with a nearly level meadow on top and one knoll.
      role: 'sky',
      highestLevelAwayFromHills: 1,
      standsOnLevels: 9,
      hills: {
        hillCount: 1,
        crestRiseLevels: 2,
        gentleSideReachTiles: 5,
        steepSideReachTiles: 2,
        crestMinimumTilesFromWater: 4,
      },
      waterway: null,
    },
  ],
};
