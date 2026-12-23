// Shape and contents of the generated world: one entry per island says where
// it lies, how big it is and what it is made of. Generation code
// lives in src/simulation/world; these are its tunable numbers.

import type { BuildingKind } from './buildings';
import type { IslandRole } from './islands';
import type { TerrainKind } from './terrain';
import { terrainHeightSettings, type TerrainHeightSettings } from './terrainHeights';

export interface TerrainPatchSettings {
  readonly terrain: TerrainKind;
  /** Generation guarantees at least this many tiles of the terrain on the island. */
  readonly minimumTiles: number;
  /** The tiles are grown as this many separate patches. */
  readonly patchCount: number;
  /**
   * If set, the first patch is started at most this many tiles from the
   * island centre (outside the clear radius), so the first depot, which
   * stands at the centre, has this terrain within its reach. Null lets every
   * patch start anywhere.
   */
  readonly firstPatchWithinTilesOfCentre: number | null;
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
  /** Harbour sites (shore tiles touching ocean) on the coast facing each other island. */
  readonly minimumHarbourSitesFacingOtherIsland: number;
  /** The island this one trades with first: the harbour guarantee below holds on the coast facing it. */
  readonly harbourFacesIsland: IslandRole;
  /**
   * Generation keeps only land where some harbour site facing that
   * island has hand carts that reach a site for each of these buildings,
   * so the harbour can serve them before the island has any railway.
   */
  readonly buildingsWithinHarbourCartReach: readonly BuildingKind[];
}

export interface WorldGenerationSettings {
  readonly mapWidthTiles: number;
  readonly mapHeightTiles: number;
  /** Ocean tiles that must separate any two islands at their closest point. */
  readonly minimumOceanGapTiles: number;
  /**
   * A river can cut small pieces off an island. A piece of land with fewer
   * tiles than this is returned to the sea, so no island has scraps that
   * nothing can reach.
   */
  readonly smallestLandPieceTiles: number;
  /** The home depot's carts must reach a site for each of these buildings, the first ones a player puts up. */
  readonly firstSitesInDepotCartReach: readonly BuildingKind[];
  /** And reach them with this many seconds of their range to spare. */
  readonly firstSitesMarginSeconds: number;
  /** Generation retries with a derived seed when a guarantee is not met. */
  readonly maximumGenerationAttempts: number;
  readonly islands: readonly IslandGenerationSettings[];
  /** The hills, river and inlet raised on these islands (see terrainHeights). */
  readonly terrainHeights: TerrainHeightSettings;
}

/**
 * Forest and fertile soil start this close to the home depot (just outside
 * the clear ring round it), well inside its carts' reach, so the first wood
 * and food come in before there is any railway. Generation also checks that
 * the depot's carts really reach a site for a lumber camp and a farm over
 * the finished land.
 */
const nearHomeDepotTiles = 3;
/**
 * The home island's first rock patch starts within this many tiles of the
 * depot, so the depot's carts can serve a quarry and a comfortable first
 * loop near the landing passes wood, stone and soil. The rest of the
 * island's rock lies farther out.
 */
const firstRockNearHomeDepotTiles = 5;

/**
 * The islands are large (about 52 tiles across at home): each terrain comes
 * in many patches spread over the island, so the far ones are worth a
 * branch line rather than a cart trip.
 */
export const worldGenerationSettings: WorldGenerationSettings = {
  mapWidthTiles: 128,
  mapHeightTiles: 96,
  minimumOceanGapTiles: 6,
  smallestLandPieceTiles: 60,
  firstSitesInDepotCartReach: ['lumberCamp', 'farm', 'quarry'],
  firstSitesMarginSeconds: 4,
  maximumGenerationAttempts: 60,
  terrainHeights: terrainHeightSettings,
  islands: [
    {
      role: 'home',
      centreFractionOfMapWidth: 0.3,
      centreFractionOfMapHeight: 0.5,
      centreJitterTiles: 3,
      averageRadiusTiles: 26,
      coastlineRoughness: 0.25,
      clearRadiusAroundCentreTiles: 2,
      minimumHarbourSitesFacingOtherIsland: 4,
      harbourFacesIsland: 'iron',
      buildingsWithinHarbourCartReach: ['smelter'],
      terrainPatches: [
        { terrain: 'forest', minimumTiles: 170, patchCount: 11, firstPatchWithinTilesOfCentre: nearHomeDepotTiles },
        { terrain: 'rock', minimumTiles: 90, patchCount: 8, firstPatchWithinTilesOfCentre: firstRockNearHomeDepotTiles },
        { terrain: 'fertileSoil', minimumTiles: 110, patchCount: 8, firstPatchWithinTilesOfCentre: nearHomeDepotTiles },
      ],
    },
    {
      role: 'iron',
      centreFractionOfMapWidth: 0.77,
      centreFractionOfMapHeight: 0.5,
      centreJitterTiles: 3,
      averageRadiusTiles: 16,
      coastlineRoughness: 0.25,
      clearRadiusAroundCentreTiles: 1,
      minimumHarbourSitesFacingOtherIsland: 4,
      harbourFacesIsland: 'home',
      buildingsWithinHarbourCartReach: ['ironMine'],
      terrainPatches: [
        { terrain: 'ironOreDeposit', minimumTiles: 52, patchCount: 6, firstPatchWithinTilesOfCentre: null },
        { terrain: 'rock', minimumTiles: 38, patchCount: 4, firstPatchWithinTilesOfCentre: null },
        { terrain: 'forest', minimumTiles: 20, patchCount: 3, firstPatchWithinTilesOfCentre: null },
      ],
    },
  ],
};
