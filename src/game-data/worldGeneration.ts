// Shape and contents of the generated vertical-slice world. Generation code
// lives in src/simulation/world; these are its tunable numbers.

import type { IslandRole } from './islands';
import type { TerrainKind } from './terrain';

export interface TerrainPatchSettings {
  readonly terrain: TerrainKind;
  /** Generation guarantees at least this many tiles of the terrain on the island. */
  readonly minimumTiles: number;
  /** The tiles are grown as this many separate patches. */
  readonly patchCount: number;
}

export interface IslandGenerationSettings {
  readonly role: IslandRole;
  /** Where the island's centre lies, as a fraction of map width and height. */
  readonly centreFractionOfMapWidth: number;
  readonly centreFractionOfMapHeight: number;
  /** How far, in tiles, the centre may drift from that point either way. */
  readonly centreJitterTiles: number;
  readonly averageRadiusTiles: number;
  /** How far the coastline wanders in and out, as a fraction of the radius. */
  readonly coastlineRoughness: number;
  /** Inland terrain other than grass. Anything not covered here stays grass. */
  readonly terrainPatches: readonly TerrainPatchSettings[];
  /** Patches keep at least this many tiles clear of the island centre, where the first depot goes. */
  readonly clearRadiusAroundCentreTiles: number;
  /** Harbour sites (shore tiles touching ocean) on the coast facing the other island. */
  readonly minimumHarbourSitesFacingOtherIsland: number;
}

export interface WorldGenerationSettings {
  readonly mapWidthTiles: number;
  readonly mapHeightTiles: number;
  /** Ocean tiles that must separate the two islands at their closest point. */
  readonly minimumOceanGapTiles: number;
  /** Generation retries with a derived seed when a guarantee is not met. */
  readonly maximumGenerationAttempts: number;
  readonly islands: readonly IslandGenerationSettings[];
}

export const worldGenerationSettings: WorldGenerationSettings = {
  mapWidthTiles: 64,
  mapHeightTiles: 48,
  minimumOceanGapTiles: 4,
  maximumGenerationAttempts: 20,
  islands: [
    {
      role: 'home',
      centreFractionOfMapWidth: 0.3,
      centreFractionOfMapHeight: 0.5,
      centreJitterTiles: 2,
      averageRadiusTiles: 13,
      coastlineRoughness: 0.25,
      clearRadiusAroundCentreTiles: 2,
      minimumHarbourSitesFacingOtherIsland: 4,
      terrainPatches: [
        { terrain: 'forest', minimumTiles: 45, patchCount: 4 },
        { terrain: 'rock', minimumTiles: 25, patchCount: 3 },
        { terrain: 'fertileSoil', minimumTiles: 30, patchCount: 3 },
      ],
    },
    {
      role: 'iron',
      centreFractionOfMapWidth: 0.76,
      centreFractionOfMapHeight: 0.5,
      centreJitterTiles: 2,
      averageRadiusTiles: 8,
      coastlineRoughness: 0.25,
      clearRadiusAroundCentreTiles: 1,
      minimumHarbourSitesFacingOtherIsland: 4,
      terrainPatches: [
        { terrain: 'ironOreDeposit', minimumTiles: 14, patchCount: 3 },
        { terrain: 'rock', minimumTiles: 10, patchCount: 2 },
        { terrain: 'forest', minimumTiles: 5, patchCount: 1 },
      ],
    },
  ],
};
