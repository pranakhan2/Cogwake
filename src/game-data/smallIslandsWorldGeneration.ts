// The world as it was generated before the islands grew to about four times
// their land (64 by 48 tiles, a home island about 26 tiles across). Saves
// from before version 4, which have no heights or waterways, were all made
// with these islands; converting one (saving/landConversion) checks the
// finished-land guarantees against these settings, not the large islands'
// terrain amounts and hills. The development drawing preview is built on
// them too, so its fixed tiles stay valid. New games use
// worldGenerationSettings.

import type { TerrainHeightSettings } from './terrainHeights';
import type { WorldGenerationSettings } from './worldGeneration';

/** The small islands' land: two hills and a short inlet, as they were. */
const smallIslandsTerrainHeights: TerrainHeightSettings = {
  highestLevel: 4,
  tilesInlandPerLevel: 4,
  highestLevelAwayFromHills: 2,
  rockRiseLevels: 1,
  largestStepBetweenNeighboursLevels: 2,
  levelHeightWorldUnits: 0.3,
  islands: [
    {
      role: 'home',
      hills: { hillCount: 2, crestRiseLevels: 2.6, gentleSideReachTiles: 7, steepSideReachTiles: 2, crestMinimumTilesFromWater: 4 },
      waterway: { kind: 'river', widthTiles: 1, clearanceFromCentreTiles: 7, inletLengthTiles: 0 },
    },
    {
      role: 'iron',
      hills: { hillCount: 1, crestRiseLevels: 2.4, gentleSideReachTiles: 5, steepSideReachTiles: 2, crestMinimumTilesFromWater: 3 },
      waterway: { kind: 'inlet', widthTiles: 1, clearanceFromCentreTiles: 2, inletLengthTiles: 5 },
    },
  ],
};

export const smallIslandsWorldGenerationSettings: WorldGenerationSettings = {
  mapWidthTiles: 64,
  mapHeightTiles: 48,
  minimumOceanGapTiles: 4,
  smallestLandPieceTiles: 40,
  /** The small islands promised only a lumber camp and a farm, with no allowance: their sites only had to be in reach. */
  firstSitesInDepotCartReach: ['lumberCamp', 'farm'],
  firstSitesMarginSeconds: 0,
  maximumGenerationAttempts: 60,
  terrainHeights: smallIslandsTerrainHeights,
  islands: [
    {
      role: 'home',
      hasOwnRandomStream: false,
      centreFractionOfMapWidth: 0.3,
      centreFractionOfMapHeight: 0.5,
      centreJitterTiles: 2,
      averageRadiusTiles: 13,
      coastlineRoughness: 0.25,
      clearRadiusAroundCentreTiles: 2,
      minimumHarbourSitesFacingOtherIsland: 4,
      harbourFacesIsland: 'iron',
      coast: 'shore',
      buildingsWithinHarbourCartReach: [],
      terrainPatches: [
        { terrain: 'forest', minimumTiles: 45, patchCount: 4, firstPatchWithinTilesOfCentre: 4 },
        { terrain: 'rock', minimumTiles: 25, patchCount: 3, firstPatchWithinTilesOfCentre: null },
        { terrain: 'fertileSoil', minimumTiles: 30, patchCount: 3, firstPatchWithinTilesOfCentre: 4 },
      ],
    },
    {
      role: 'iron',
      hasOwnRandomStream: false,
      centreFractionOfMapWidth: 0.76,
      centreFractionOfMapHeight: 0.5,
      centreJitterTiles: 2,
      averageRadiusTiles: 8,
      coastlineRoughness: 0.25,
      clearRadiusAroundCentreTiles: 1,
      minimumHarbourSitesFacingOtherIsland: 4,
      harbourFacesIsland: 'home',
      coast: 'shore',
      buildingsWithinHarbourCartReach: [],
      terrainPatches: [
        { terrain: 'ironOreDeposit', minimumTiles: 14, patchCount: 3, firstPatchWithinTilesOfCentre: null },
        { terrain: 'rock', minimumTiles: 10, patchCount: 2, firstPatchWithinTilesOfCentre: null },
        { terrain: 'forest', minimumTiles: 5, patchCount: 1, firstPatchWithinTilesOfCentre: null },
      ],
    },
  ],
};
