// Advice for chapter 4's First brass: a brassworks on the home island, raised
// like any works (see worksGoalAdvice), with the copper and the coal kept
// coming by the goals that first brought them.

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { chapterFourText } from '../text';
import type { Advice } from './adviceTypes';
import { adviseOnCoalHome } from './coalGoalAdvice';
import { adviseOnCopperHome } from './copperGoalAdvice';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceIfInputCutOff, adviseOnWorksGoal, type WorksGoal } from './worksGoalAdvice';

const words = chapterFourText.brass;

const firstBrass: WorksGoal = {
  kind: 'brassworks',
  output: 'brass',
  inputs: [
    { resource: 'copper', adviceToBring: (state, data, works, stock) => adviceIfInputCutOff(state, data, works, 'copper', 'brassworksCutOff', words.cutOff) ?? adviseOnCopperHome(state, data, stock) },
    { resource: 'coal', adviceToBring: (state, data, works, stock) => adviceIfInputCutOff(state, data, works, 'coal', 'brassworksCutOff', words.cutOff) ?? adviseOnCoalHome(state, data, stock) },
  ],
  buildAdviceId: 'buildBrassworks',
  idleAdviceId: 'brassworksWaitingForInputs',
  waitAdviceId: 'waitForBrass',
  words,
};

export function adviseOnFirstBrass(state: GameState, data: GameData, progress: GoalProgress): Advice {
  return adviseOnWorksGoal(state, data, firstBrass, progress);
}
