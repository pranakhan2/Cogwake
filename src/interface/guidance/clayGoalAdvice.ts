// Advice for chapter 3's goals on the clay shoals: The reed shoals (a harbour
// among the reeds, by the clay beds) and Clay comes home. The steps are
// those of any mining island (see miningIslandAdvice).

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { chapterThreeText } from '../text';
import type { Advice } from './adviceTypes';
import type { GoalProgress } from './homeGoalAdvice';
import { clayShoalsId } from './islandFacts';
import { adviseOnBringingGoodsHome, adviseOnReachingIsland, type MiningIsland } from './miningIslandAdvice';

const clayShoals: MiningIsland = {
  islandId: clayShoalsId,
  dockKind: 'harbour',
  mineKind: 'clayPit',
  good: 'clay',
  buildMineAdviceId: 'buildClayPit',
  waitForGoodsAdviceId: 'waitForClay',
  words: chapterThreeText.settlingTheShoals,
};

export function adviseOnReedShoals(state: GameState, data: GameData): Advice {
  return adviseOnReachingIsland(state, data, clayShoals);
}

export function adviseOnClayHome(state: GameState, data: GameData, progress: GoalProgress): Advice {
  return adviseOnBringingGoodsHome(state, data, clayShoals, progress);
}
