// The goal guidance: for the milestone on screen, the one piece of advice
// most worth giving now. A tap on it carries out its action (see
// GuidanceActions), so the player always has a concrete next step, and when
// their setup cannot make progress they are taken to what is stuck.

import type { GameData, MilestoneId } from '../../game-data';
import { currentMilestone, type GameState } from '../../simulation';
import { guidanceText } from '../text';
import { waiting } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviseOnARoofAndAMeal, adviseOnFirstTimber, adviseOnIronHorse, type GoalProgress } from './homeGoalAdvice';
import { adviseOnFirstPour, adviseOnFoothold, adviseOnSetSail } from './seaGoalAdvice';

const adviceForMilestone: Readonly<Record<MilestoneId, (state: GameState, data: GameData, progress: GoalProgress) => Advice>> = {
  firstTimber: adviseOnFirstTimber,
  aRoofAndAMeal: adviseOnARoofAndAMeal,
  ironHorse: adviseOnIronHorse,
  setSail: adviseOnSetSail,
  foothold: adviseOnFoothold,
  firstPour: adviseOnFirstPour,
};

export function adviseOnCurrentGoal(state: GameState, data: GameData): Advice {
  const milestone = currentMilestone(state, data);
  if (milestone === null) {
    return waiting('allGoalsReached', guidanceText.allGoalsReached);
  }
  const progress = state.progression.currentMilestoneProgress ?? { achieved: 0, required: 1 };
  return adviceForMilestone[milestone.id](state, data, progress);
}
