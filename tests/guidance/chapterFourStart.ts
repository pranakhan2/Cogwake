// The day the street of townhouses is finished, by the shorter road: chapter
// 3's prepared start with its goals complete. The clay shoals are left bare,
// so nothing sails yet.

import { gameData } from '../../src/game-data';
import type { GameState } from '../../src/simulation';
import { startOfChapterThree } from './chapterThreeStart';

export function startOfChapterFour(seed: number): GameState {
  const state = startOfChapterThree(seed);
  state.progression.completedMilestoneIds = gameData.milestones.filter((milestone) => milestone.chapter < 4).map((milestone) => milestone.id);
  return state;
}
