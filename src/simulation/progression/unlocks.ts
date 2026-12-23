// Which milestone is current and which buildings the player may place.

import type { BuildingKind, GameData, MilestoneDefinition } from '../../game-data';
import type { GameState } from '../GameState';
import { chainOf } from './chain';

/** The first milestone in chain order not yet completed; null once the chain is complete. */
export function currentMilestone(state: GameState, data: GameData): MilestoneDefinition | null {
  const completed = new Set(state.progression.completedMilestoneIds);
  return chainOf(state, data).find((milestone) => !completed.has(milestone.id)) ?? null;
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
