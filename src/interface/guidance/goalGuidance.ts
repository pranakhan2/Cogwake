// The goal guidance: for the milestone on screen, the one piece of advice
// most worth giving now. A tap on it carries out its action (see
// GoalGuide), so the player always has a concrete next step, and when
// their setup cannot make progress they are taken to what is stuck. If the
// goal stalls all the same, the card names the likeliest hitch instead (see
// stuckGoalAdvice).

import type { GameData, MilestoneId } from '../../game-data';
import { currentMilestone, type GameState } from '../../simulation';
import { guidanceText } from '../text';
import { waiting } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviseOnFirstBrass } from './brassGoalAdvice';
import { adviseOnBrickStreet, adviseOnFirstBricks } from './brickGoalAdvice';
import { adviseOnClayHome, adviseOnReedShoals } from './clayGoalAdvice';
import { adviseOnBlackIsle, adviseOnCoalHome } from './coalGoalAdvice';
import { adviseOnCopperHome, adviseOnGreenIsle } from './copperGoalAdvice';
import { adviseOnCastANet } from './fishingAdvice';
import { adviseOnFirstLine } from './firstLineAdvice';
import { adviseOnIronHorse, adviseOnRoadInland, type GoalProgress } from './homeGoalAdvice';
import { adviseOnHarbourBuilt, adviseOnReachFarther } from './loopGoalAdvice';
import { adviseOnFirstPour } from './firstPourAdvice';
import { inOneLook } from './oneLook';
import { adviseOnFoothold, adviseOnSetSail } from './seaGoalAdvice';
import { adviseOnCrystalHome, adviseOnFirstFlight, adviseOnRaisingTheDock } from './skyGoalAdvice';
import { adviseOnFirstSteel } from './steelGoalAdvice';
import { adviceUnlessStalled } from './stuckGoalAdvice';
import { adviseOnTownClock } from './townClockAdvice';

const adviceForMilestone: Readonly<Record<MilestoneId, (state: GameState, data: GameData, progress: GoalProgress) => Advice>> = {
  firstLine: adviseOnFirstLine,
  ironHorse: adviseOnIronHorse,
  roadInland: adviseOnRoadInland,
  reachFarther: adviseOnReachFarther,
  harbourBuilt: adviseOnHarbourBuilt,
  setSail: adviseOnSetSail,
  foothold: adviseOnFoothold,
  firstPour: adviseOnFirstPour,
  castANet: adviseOnCastANet,
  blackIsle: adviseOnBlackIsle,
  coalHome: adviseOnCoalHome,
  firstSteel: adviseOnFirstSteel,
  reedShoals: adviseOnReedShoals,
  clayHome: adviseOnClayHome,
  firstBricks: adviseOnFirstBricks,
  brickStreet: adviseOnBrickStreet,
  greenIsle: adviseOnGreenIsle,
  copperHome: adviseOnCopperHome,
  firstBrass: adviseOnFirstBrass,
  townClock: adviseOnTownClock,
  raiseTheDock: adviseOnRaisingTheDock,
  firstFlight: adviseOnFirstFlight,
  crystalHome: adviseOnCrystalHome,
};

export function adviseOnCurrentGoal(state: GameState, data: GameData): Advice {
  const milestone = currentMilestone(state, data);
  if (milestone === null) {
    return waiting('allGoalsReached', guidanceText.allGoalsReached);
  }
  const progress = state.progression.currentMilestoneProgress ?? { achieved: 0, required: 1 };
  return inOneLook(state, data, () => adviceUnlessStalled(state, data, milestone.id, progress.achieved, adviceForMilestone[milestone.id](state, data, progress)));
}
