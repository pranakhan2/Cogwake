// Goods only the home island's works make: steel, bricks and brass. When
// something to be paid for from the home stores wants more of them than
// there is, the advice is that of the goal that first made them, which
// already knows every way to keep them coming. The clock tower (chapter 4)
// and the airship and its docks (chapter 5) are paid for this way.

import type { GameData, ResourceAmounts, ResourceKind } from '../../game-data';
import type { GameState } from '../../simulation';
import type { Advice } from './adviceTypes';
import { adviseOnFirstBrass } from './brassGoalAdvice';
import { adviseOnFirstBricks } from './brickGoalAdvice';
import type { GoalProgress } from './homeGoalAdvice';
import { homeIslandId, storedOnIsland } from './islandFacts';
import { adviseOnFirstSteel } from './steelGoalAdvice';

const makingOf: readonly (readonly [ResourceKind, (state: GameState, data: GameData, progress: GoalProgress) => Advice])[] = [
  ['bricks', adviseOnFirstBricks],
  ['steel', adviseOnFirstSteel],
  ['brass', adviseOnFirstBrass],
];

/** How to have more made of the first of them the home stores hold less of than the cost; null if there is enough of all. */
export function adviceToMakeUpShortage(state: GameState, data: GameData, cost: ResourceAmounts): Advice | null {
  for (const [resource, adviceToMake] of makingOf) {
    const required = cost[resource] ?? 0;
    const achieved = storedOnIsland(state, data, homeIslandId, resource);
    if (achieved < required) {
      return adviceToMake(state, data, { achieved, required });
    }
  }
  return null;
}
