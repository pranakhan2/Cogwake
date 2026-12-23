// The day First steel is reached, by the shorter road: chapter 2's settled
// home island with its goals complete and a little steel in the stores. The
// iron and coal islands are left bare, so nothing sails yet.

import { gameData } from '../../src/game-data';
import type { GameState } from '../../src/simulation';
import { homeDepot } from '../helpers/testWorld';
import { startOfChapterTwo } from './chapterTwoStart';

const firstSteelMade = 12;

export function startOfChapterThree(seed: number): GameState {
  const state = startOfChapterTwo(seed, 'harbour');
  state.progression.completedMilestoneIds = gameData.milestones.filter((milestone) => milestone.chapter < 3).map((milestone) => milestone.id);
  homeDepot(state).storage.steel = firstSteelMade;
  return state;
}
