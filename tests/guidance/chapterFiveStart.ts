// Chapter 5's goals on a prepared island, for looking at one piece of advice
// at a time: chapter 4's start with its goals complete and every other
// island bare. followingChapterFive.test.ts plays its way here instead.

import { gameData } from '../../src/game-data';
import type { GameState } from '../../src/simulation';
import { startOfChapterFour } from './chapterFourStart';

export function startOfChapterFive(seed: number): GameState {
  const state = startOfChapterFour(seed);
  state.progression.completedMilestoneIds = gameData.milestones.filter((milestone) => milestone.chapter < 5).map((milestone) => milestone.id);
  return state;
}
