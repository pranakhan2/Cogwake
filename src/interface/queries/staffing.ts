// Why a workplace has empty posts, or a worker has no job. The simulation
// gives every jobless worker the nearest free post they can reach, every
// tick, so a post that stays empty while someone on the island is jobless
// is one nobody can reach.

import type { GameData } from '../../game-data';
import { hasVacancy, type Building, type GameState, type IslandId, type Worker } from '../../simulation';

export type EmptyPostsReason = 'nobodyLivesOnIsland' | 'everyoneEmployed' | 'nobodyCanReach';

/** Null when every post is filled. */
export function whyPostsAreEmpty(state: GameState, data: GameData, workplace: Building): EmptyPostsReason | null {
  if (!hasVacancy(workplace, data)) {
    return null;
  }
  const islanders = workersOnIsland(state, workplace.islandId);
  if (islanders.length === 0) {
    return 'nobodyLivesOnIsland';
  }
  return islanders.some((worker) => worker.workplaceId === null) ? 'nobodyCanReach' : 'everyoneEmployed';
}

export type JoblessReason = 'noFreePostsOnIsland' | 'noneWithinReach';

/** Null when the worker has a job. */
export function whyWorkerHasNoJob(state: GameState, data: GameData, worker: Worker): JoblessReason | null {
  if (worker.workplaceId !== null) {
    return null;
  }
  const hasFreePostOnIsland = Object.values(state.buildings).some(
    (building) => building.islandId === worker.islandId && hasVacancy(building, data),
  );
  return hasFreePostOnIsland ? 'noneWithinReach' : 'noFreePostsOnIsland';
}

function workersOnIsland(state: GameState, islandId: IslandId): Worker[] {
  return Object.values(state.workers).filter((worker) => worker.islandId === islandId);
}
