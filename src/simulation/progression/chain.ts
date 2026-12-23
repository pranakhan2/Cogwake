// The milestone chain as one world plays it: the declared chain without the
// goals that need an island this world does not have. Saves begun before an
// island was added to the game keep their own map, so they skip its goals
// and finish their story without a dead end. Goals are numbered within
// their chapter.

import type { BuildingKind, GameData, MilestoneDefinition, MilestoneId } from '../../game-data';
import type { GameState } from '../GameState';

export function chainOf(state: GameState, data: GameData): MilestoneDefinition[] {
  const roles = new Set(Object.values(state.islands).map((island) => island.role));
  return data.milestones.filter((milestone) => milestone.needsIsland === null || roles.has(milestone.needsIsland));
}

/** Where a goal stands in its chapter: "Chapter 2, goal 1 of 3". */
export interface ChapterStanding {
  readonly chapter: number;
  readonly goalNumber: number;
  readonly goalsInChapter: number;
}

/** Null for a goal this world's chain leaves out. */
export function chapterStandingOf(state: GameState, data: GameData, milestoneId: MilestoneId): ChapterStanding | null {
  const chain = chainOf(state, data);
  const milestone = chain.find((candidate) => candidate.id === milestoneId);
  if (milestone === undefined) {
    return null;
  }
  const chapterGoals = chain.filter((candidate) => candidate.chapter === milestone.chapter);
  return { chapter: milestone.chapter, goalNumber: chapterGoals.indexOf(milestone) + 1, goalsInChapter: chapterGoals.length };
}

/** False for a building only a left-out goal unlocks: this world has no ground for it either. */
export function canEverBeUnlocked(state: GameState, data: GameData, kind: BuildingKind): boolean {
  return data.initiallyUnlockedBuildings.includes(kind) || chainOf(state, data).some((milestone) => milestone.unlocksBuildings.includes(kind));
}
