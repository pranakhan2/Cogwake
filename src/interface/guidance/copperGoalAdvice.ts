// Advice for chapter 4's opening goals on the copper island: The green isle
// (a harbour by the lodes) and Copper comes home. The steps are those of any
// mining island (see miningIslandAdvice).

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { chapterFourText } from '../text';
import type { Advice } from './adviceTypes';
import type { GoalProgress } from './homeGoalAdvice';
import { copperIslandId } from './islandFacts';
import { adviseOnBringingGoodsHome, adviseOnReachingIsland, type MiningIsland } from './miningIslandAdvice';

const copperIsland: MiningIsland = {
  islandId: copperIslandId,
  dockKind: 'harbour',
  mineKind: 'copperMine',
  good: 'copper',
  buildMineAdviceId: 'buildCopperMine',
  waitForGoodsAdviceId: 'waitForCopper',
  words: chapterFourText.settlingTheGreenIsle,
};

export function adviseOnGreenIsle(state: GameState, data: GameData): Advice {
  return adviseOnReachingIsland(state, data, copperIsland);
}

export function adviseOnCopperHome(state: GameState, data: GameData, progress: GoalProgress): Advice {
  return adviseOnBringingGoodsHome(state, data, copperIsland, progress);
}
