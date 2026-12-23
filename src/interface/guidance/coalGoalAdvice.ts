// Advice for chapter 2's goals on the coal island: Black isle (a harbour on
// its shore, by the seams) and Coal comes home. The steps are those of any
// mining island (see miningIslandAdvice); the words are the black isle's.

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { chapterTwoText } from '../text';
import type { Advice } from './adviceTypes';
import type { GoalProgress } from './homeGoalAdvice';
import { coalIslandId } from './islandFacts';
import { adviseOnBringingGoodsHome, adviseOnReachingIsland, type MiningIsland } from './miningIslandAdvice';

const blackIsle: MiningIsland = {
  islandId: coalIslandId,
  dockKind: 'harbour',
  mineKind: 'coalMine',
  good: 'coal',
  buildMineAdviceId: 'buildCoalMine',
  waitForGoodsAdviceId: 'waitForCoal',
  words: {
    harbourAtHomeAgain: chapterTwoText.harbourAtHomeAgain,
    buildHarbour: chapterTwoText.buildHarbourOnTheBlackIsle,
    lightingTheLamp: chapterTwoText.lightingTheLamp,
    chartSeaRoute: chapterTwoText.chartSeaRoute,
    shipFood: chapterTwoText.shipFood,
    shipOnlyFood: chapterTwoText.shipOnlyFood,
    buildCottage: chapterTwoText.buildCottage,
    buildMine: chapterTwoText.buildCoalMine,
    loadGoods: chapterTwoText.loadCoal,
    waitForGoods: chapterTwoText.waitForCoal,
  },
};

export function adviseOnBlackIsle(state: GameState, data: GameData): Advice {
  return adviseOnReachingIsland(state, data, blackIsle);
}

export function adviseOnCoalHome(state: GameState, data: GameData, progress: GoalProgress): Advice {
  return adviseOnBringingGoodsHome(state, data, blackIsle, progress);
}
