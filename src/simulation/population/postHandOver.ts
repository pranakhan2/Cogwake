// Handing a post to a neighbour. A worker with no vacancy in reach takes
// over the post of someone who travels a good deal farther to it (a long
// train ride, say), while that worker is at home between shifts. The one
// who gives it up looks for other work, nearer home if there is any. So
// posts drift to the people who live by them, and a producer is not left
// idle for want of commuters while its neighbours sit at home.

import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isComplete } from '../economy/constructionSites';
import type { GameState } from '../GameState';
import type { JourneyPlanner } from './journeyPlanner';
import { leaveJob } from './leaveJob';
import type { Journey, Worker } from './workerState';

/**
 * A post changes hands only if the newcomer's trip is at least this much
 * quicker, or if they walk where the holder rides: trip estimates leave out
 * the wait for a train, which can be the longest part.
 */
const quickerBySeconds = 30;
/** Weighing every post is costly, so the jobless look round only this often. */
const secondsBetweenLooks = 10;

/** True on the ticks when jobless workers look for a post to take over. */
export function isTimeToLookForHandOvers(state: GameState, data: GameData): boolean {
  return state.tick % Math.round(secondsBetweenLooks * data.simulation.ticksPerSecond) === 0;
}

/** Hands the jobless worker the post whose holder, now at home, has the longest trip beyond theirs; false if none qualifies. */
export function takeOverAPost(state: GameState, data: GameData, planner: JourneyPlanner, worker: Worker): boolean {
  const home = state.buildings[worker.homeId];
  if (home === undefined) {
    return false;
  }
  let best: { readonly holder: Worker; readonly workplace: Building; readonly secondsSaved: number } | null = null;
  for (const workplace of workplacesOnIsland(state, data, worker)) {
    const ownTrip = planner.plan(worker.islandId, home.tile, 'toWork', workplace);
    if (ownTrip === null) {
      continue;
    }
    for (const holder of holdersAtHome(state, workplace)) {
      const holderHome = state.buildings[holder.homeId];
      const holderTrip = holderHome === undefined ? null : planner.plan(holder.islandId, holderHome.tile, 'toWork', workplace);
      const secondsSaved = holderTrip === null ? 0 : holderTrip.estimatedSeconds - ownTrip.estimatedSeconds;
      const walksWhereHolderRides = holderTrip !== null && ridesATrain(holderTrip.journey) && !ridesATrain(ownTrip.journey);
      const isMuchQuicker = secondsSaved >= quickerBySeconds || (secondsSaved > 0 && walksWhereHolderRides);
      if (isMuchQuicker && (best === null || secondsSaved > best.secondsSaved)) {
        best = { holder, workplace, secondsSaved };
      }
    }
  }
  if (best === null) {
    return false;
  }
  leaveJob(state, best.holder);
  worker.workplaceId = best.workplace.id;
  best.workplace.assignedWorkerIds.push(worker.id);
  return true;
}

function ridesATrain(journey: Journey): boolean {
  return journey.legs.some((leg) => leg.kind === 'ride');
}

/** Finished workplaces on the worker's island with at least one post filled. */
function workplacesOnIsland(state: GameState, data: GameData, worker: Worker): Building[] {
  return Object.values(state.buildings).filter(
    (building) => building.islandId === worker.islandId && isComplete(building) && data.buildings[building.kind].workerPosts > 0 && building.assignedWorkerIds.length > 0,
  );
}

/** The workplace's workers who are at home between shifts: taking the post from one of them interrupts nothing. */
function holdersAtHome(state: GameState, workplace: Building): Worker[] {
  return workplace.assignedWorkerIds
    .map((workerId) => state.workers[workerId])
    .filter((holder): holder is Worker => holder !== undefined && holder.activity.kind === 'atHome');
}
