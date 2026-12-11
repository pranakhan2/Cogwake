// How long workers spend getting to work, as the job assignment system
// judges it: the quickest planned trip from home to their workplace (or the
// site or works they are building), not counting any wait for a train. A read-only
// measure for the population overview; nothing is stored.

import type { GameData } from '../../game-data';
import type { IslandId, WorkerId } from '../entityIds';
import type { GameState } from '../GameState';
import { JourneyPlanner } from './journeyPlanner';
import { workSiteOf } from './workplaces';

/** Each working worker (and builder) on the island, with their trip time to work in seconds. */
export function commuteSecondsOfWorkersOn(state: GameState, data: GameData, islandId: IslandId): Map<WorkerId, number> {
  const planner = new JourneyPlanner(state, data);
  const commutes = new Map<WorkerId, number>();
  for (const worker of Object.values(state.workers)) {
    const home = state.buildings[worker.homeId];
    const workplace = worker.workplaceId === null ? null : workSiteOf(state, worker.workplaceId);
    if (worker.islandId !== islandId || home === undefined || workplace === null) {
      continue;
    }
    const trip = planner.plan(islandId, home.tile, 'toWork', workplace);
    if (trip !== null) {
      commutes.set(worker.id, trip.estimatedSeconds);
    }
  }
  return commutes;
}

/** The middle value: half the workers take longer, half less. Null with nobody at work. */
export function typicalCommuteSeconds(state: GameState, data: GameData, islandId: IslandId): number | null {
  const sorted = [...commuteSecondsOfWorkersOn(state, data, islandId).values()].sort((first, second) => first - second);
  if (sorted.length === 0) {
    return null;
  }
  const middle = Math.floor(sorted.length / 2);
  const lower = sorted[middle - 1];
  const upper = sorted[middle];
  if (upper === undefined) {
    return null;
  }
  return sorted.length % 2 === 1 || lower === undefined ? upper : (lower + upper) / 2;
}
