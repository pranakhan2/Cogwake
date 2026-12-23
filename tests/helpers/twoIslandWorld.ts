// Worlds from before the coal island: today's data with only the home and
// iron islands to lay out. Saves of that time keep such a map for good, so
// these stand in for them.

import { gameData, type GameData } from '../../src/game-data';

export const twoIslandData: GameData = {
  ...gameData,
  worldGeneration: {
    ...gameData.worldGeneration,
    islands: gameData.worldGeneration.islands.filter((island) => island.role !== 'coal'),
  },
};
