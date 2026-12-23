// Worlds from before the newer islands: today's data with only the islands
// of that time to lay out. Saves of that time keep such a map for good, so
// these stand in for them.

import { gameData, type GameData, type IslandRole } from '../../src/game-data';

function dataWithIslands(roles: readonly IslandRole[]): GameData {
  return {
    ...gameData,
    worldGeneration: {
      ...gameData.worldGeneration,
      islands: gameData.worldGeneration.islands.filter((island) => roles.includes(island.role)),
    },
  };
}

/** Before the coal island. */
export const twoIslandData = dataWithIslands(['home', 'iron']);

/** After the coal island and before the clay shoals. */
export const threeIslandData = dataWithIslands(['home', 'iron', 'coal']);

/** After the clay shoals and before the copper island. */
export const fourIslandData = dataWithIslands(['home', 'iron', 'coal', 'clay']);

/** After the copper island and before the sky island. */
export const fiveIslandData = dataWithIslands(['home', 'iron', 'coal', 'clay', 'copper']);
