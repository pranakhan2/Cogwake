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
  /**
   * Tiles grown beyond the minimum, for the river or inlet to take some
   * without breaking the guarantee. None unless given.
   */
  readonly spareTiles?: number;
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

export type IslandCoast = 'shore' | 'cliff';

export interface IslandGenerationSettings {
  readonly role: IslandRole;
  /**
   * Draws its coast and patches from a random stream of its own. True for an
   * island added after the first two, so a seed still makes the same home
   * and iron islands as before it was added.
   */
  readonly hasOwnRandomStream: boolean;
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
   * What rings the island. A shore has harbour sites, which generation
   * promises towards every other shore. A cliff has none: no ship lands
   * there, so the harbour promises leave such an island out.
   */
  readonly coast: IslandCoast;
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
 * The map's height in tiles, and the row the home and iron islands' centres
 * lie on; the coal island and the clay shoals lie south of both, and the
 * copper island far out in the south-east; the sky island stands off the
 * southern edge, past the shipping. Rows are only ever added at the
 * bottom: that leaves every other island of a seed exactly as it was, where a
 * wider map would draw their rivers anew.
 */
const mapHeightTiles = 160;
const northernIslandsRow = 48;
const coalIslandRow = 94;
const clayShoalsRow = 106;
const copperIslandRow = 128;
const skyIslandRow = 141;

/**
 * The islands are large (about 52 tiles across at home): each terrain comes
 * in many patches spread over the island, so the far ones are worth a
 * branch line rather than a cart trip.
 */
export const worldGenerationSettings: WorldGenerationSettings = {
  mapWidthTiles: 128,
  mapHeightTiles,
  minimumOceanGapTiles: 6,
  smallestLandPieceTiles: 60,
  firstSitesInDepotCartReach: ['lumberCamp', 'farm', 'quarry'],
  firstSitesMarginSeconds: 4,
  maximumGenerationAttempts: 60,
  terrainHeights: terrainHeightSettings,
  islands: [
    {
      role: 'home',
      hasOwnRandomStream: false,
      centreFractionOfMapWidth: 0.3,
      centreFractionOfMapHeight: northernIslandsRow / mapHeightTiles,
      centreJitterTiles: 3,
      averageRadiusTiles: 26,
      coastlineRoughness: 0.25,
      clearRadiusAroundCentreTiles: 2,
      minimumHarbourSitesFacingOtherIsland: 4,
      harbourFacesIsland: 'iron',
      coast: 'shore',
      buildingsWithinHarbourCartReach: ['smelter'],
      terrainPatches: [
        { terrain: 'forest', minimumTiles: 170, patchCount: 11, firstPatchWithinTilesOfCentre: nearHomeDepotTiles },
        { terrain: 'rock', minimumTiles: 90, patchCount: 8, firstPatchWithinTilesOfCentre: firstRockNearHomeDepotTiles },
        { terrain: 'fertileSoil', minimumTiles: 110, patchCount: 8, firstPatchWithinTilesOfCentre: nearHomeDepotTiles },
      ],
    },
    {
      role: 'iron',
      hasOwnRandomStream: false,
      centreFractionOfMapWidth: 0.77,
      centreFractionOfMapHeight: northernIslandsRow / mapHeightTiles,
      centreJitterTiles: 3,
      averageRadiusTiles: 16,
      coastlineRoughness: 0.25,
      clearRadiusAroundCentreTiles: 1,
      minimumHarbourSitesFacingOtherIsland: 4,
      harbourFacesIsland: 'home',
      coast: 'shore',
      buildingsWithinHarbourCartReach: ['ironMine'],
      terrainPatches: [
        { terrain: 'ironOreDeposit', minimumTiles: 52, patchCount: 6, firstPatchWithinTilesOfCentre: null },
        { terrain: 'rock', minimumTiles: 38, patchCount: 4, firstPatchWithinTilesOfCentre: null },
        { terrain: 'forest', minimumTiles: 20, patchCount: 3, firstPatchWithinTilesOfCentre: null },
      ],
    },
    {
      // Dark seams, bare rock and hardly a tree: its people live on fish and what the ship brings.
      role: 'coal',
      hasOwnRandomStream: true,
      centreFractionOfMapWidth: 0.625,
      centreFractionOfMapHeight: coalIslandRow / mapHeightTiles,
      centreJitterTiles: 3,
      averageRadiusTiles: 14,
      coastlineRoughness: 0.25,
      clearRadiusAroundCentreTiles: 1,
      minimumHarbourSitesFacingOtherIsland: 4,
      harbourFacesIsland: 'home',
      coast: 'shore',
      buildingsWithinHarbourCartReach: ['coalMine'],
      terrainPatches: [
        { terrain: 'coalSeam', minimumTiles: 48, spareTiles: 12, patchCount: 6, firstPatchWithinTilesOfCentre: null },
        { terrain: 'rock', minimumTiles: 36, spareTiles: 10, patchCount: 5, firstPatchWithinTilesOfCentre: null },
        { terrain: 'forest', minimumTiles: 8, spareTiles: 6, patchCount: 2, firstPatchWithinTilesOfCentre: null },
      ],
    },
    {
      // Reeds, mud and clay: a copse and a few rocks, not enough to build on, so it lives by its ships.
      role: 'clay',
      hasOwnRandomStream: true,
      centreFractionOfMapWidth: 0.25,
      centreFractionOfMapHeight: clayShoalsRow / mapHeightTiles,
      centreJitterTiles: 3,
      averageRadiusTiles: 13,
      coastlineRoughness: 0.25,
      clearRadiusAroundCentreTiles: 1,
      minimumHarbourSitesFacingOtherIsland: 4,
      harbourFacesIsland: 'home',
      coast: 'shore',
      buildingsWithinHarbourCartReach: ['clayPit'],
      terrainPatches: [
        { terrain: 'clayBed', minimumTiles: 48, spareTiles: 12, patchCount: 6, firstPatchWithinTilesOfCentre: null },
        { terrain: 'rock', minimumTiles: 5, spareTiles: 3, patchCount: 1, firstPatchWithinTilesOfCentre: null },
        { terrain: 'forest', minimumTiles: 6, spareTiles: 4, patchCount: 2, firstPatchWithinTilesOfCentre: null },
      ],
    },
    {
      // Rust-red rock run through with green: a few bent pines and no soil, so it too lives by its ships.
      role: 'copper',
      hasOwnRandomStream: true,
      centreFractionOfMapWidth: 0.84,
      centreFractionOfMapHeight: copperIslandRow / mapHeightTiles,
      centreJitterTiles: 3,
      averageRadiusTiles: 12,
      coastlineRoughness: 0.25,
      clearRadiusAroundCentreTiles: 1,
      minimumHarbourSitesFacingOtherIsland: 4,
      harbourFacesIsland: 'home',
      coast: 'shore',
      buildingsWithinHarbourCartReach: ['copperMine'],
      terrainPatches: [
        { terrain: 'copperLode', minimumTiles: 44, spareTiles: 12, patchCount: 6, firstPatchWithinTilesOfCentre: null },
        { terrain: 'rock', minimumTiles: 28, spareTiles: 8, patchCount: 4, firstPatchWithinTilesOfCentre: null },
        { terrain: 'forest', minimumTiles: 6, spareTiles: 4, patchCount: 2, firstPatchWithinTilesOfCentre: null },
      ],
    },
    {
      // A high meadow on a pillar of rock, with crystal in it: cliffs all round, so only an airship calls.
      role: 'sky',
      hasOwnRandomStream: true,
      centreFractionOfMapWidth: 0.47,
      centreFractionOfMapHeight: skyIslandRow / mapHeightTiles,
      centreJitterTiles: 2,
      averageRadiusTiles: 11,
      coastlineRoughness: 0.2,
      clearRadiusAroundCentreTiles: 1,
      minimumHarbourSitesFacingOtherIsland: 0,
      harbourFacesIsland: 'home',
      coast: 'cliff',
      buildingsWithinHarbourCartReach: [],
      terrainPatches: [
        { terrain: 'aetherVein', minimumTiles: 30, spareTiles: 4, patchCount: 5, firstPatchWithinTilesOfCentre: 5 },
        { terrain: 'rock', minimumTiles: 24, spareTiles: 4, patchCount: 4, firstPatchWithinTilesOfCentre: null },
        { terrain: 'forest', minimumTiles: 14, spareTiles: 2, patchCount: 3, firstPatchWithinTilesOfCentre: null },
      ],
    },
  ],
};
