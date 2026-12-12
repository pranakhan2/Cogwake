// Which milestone is current and which buildings the player may place.

import type { BuildingKind, GameData, MilestoneDefinition } from '../../game-data';
import type { GameState } from '../GameState';

/** The first milestone in chain order not yet completed; null once the chain is complete. */
export function currentMilestone(state: GameState, data: GameData): MilestoneDefinition | null {
  const completed = new Set(state.progression.completedMilestoneIds);
  return data.milestones.find((milestone) => !completed.has(milestone.id)) ?? null;
}

/**
 * Goals of the current chain already reached. Not the length of the
 * completed list: an older save may list a goal the chain has since dropped
 * (closeTheLoop), which would otherwise read as "goal 9 of 8".
 */
export function completedGoalCount(state: GameState, data: GameData): number {
  const completed = new Set(state.progression.completedMilestoneIds);
  return data.milestones.filter((milestone) => completed.has(milestone.id)).length;
}

export function unlockedBuildingKinds(state: GameState, data: GameData): BuildingKind[] {
  const completed = new Set(state.progression.completedMilestoneIds);
  const unlockedByMilestones = data.milestones
    .filter((milestone) => completed.has(milestone.id))
    .flatMap((milestone) => milestone.unlocksBuildings);
  return [...new Set([...data.initiallyUnlockedBuildings, ...unlockedByMilestones])];
}

export function isBuildingUnlocked(state: GameState, data: GameData, kind: BuildingKind): boolean {
  return unlockedBuildingKinds(state, data).includes(kind);
}
