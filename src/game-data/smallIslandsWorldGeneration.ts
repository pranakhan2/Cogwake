// The world as it was generated before the islands grew to about four times
// their land (64 by 48 tiles, a home island about 26 tiles across). Saves
// from before version 4, which have no heights or waterways, were all made
// with these islands; converting one (saving/landConversion) checks the
// finished-land guarantees against these settings, not the large islands'
// terrain amounts. New games use worldGenerationSettings.

import type { WorldGenerationSettings } from './worldGeneration';

export const smallIslandsWorldGenerationSettings: WorldGenerationSettings = {
  mapWidthTiles: 64,
  mapHeightTiles: 48,
  minimumOceanGapTiles: 4,
  smallestLandPieceTiles: 40,
  /** The small islands made no allowance: their first sites only had to be in reach. */
  firstSitesMarginSeconds: 0,
  maximumGenerationAttempts: 60,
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
      buildingsWithinHarbourCartReach: [],
      terrainPatches: [
        { terrain: 'forest', minimumTiles: 45, patchCount: 4, firstPatchWithinTilesOfCentre: 4 },
        { terrain: 'rock', minimumTiles: 25, patchCount: 3, firstPatchWithinTilesOfCentre: null },
        { terrain: 'fertileSoil', minimumTiles: 30, patchCount: 3, firstPatchWithinTilesOfCentre: 4 },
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
      buildingsWithinHarbourCartReach: [],
      terrainPatches: [
        { terrain: 'ironOreDeposit', minimumTiles: 14, patchCount: 3, firstPatchWithinTilesOfCentre: null },
        { terrain: 'rock', minimumTiles: 10, patchCount: 2, firstPatchWithinTilesOfCentre: null },
        { terrain: 'forest', minimumTiles: 5, patchCount: 1, firstPatchWithinTilesOfCentre: null },
      ],
    },
  ],
};
