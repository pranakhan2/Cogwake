// Job assignment system: gives each unemployed worker the nearest workplace
// with a vacant post that they can reach (on foot within walking range, or by
// walking to a station, riding a train line and walking from the destination
// station). Workers with no reachable vacancy stay unemployed at home. Sets
// worker.workplaceId and adds the worker to building.assignedWorkerIds.
//
// "Nearest" means the quickest trip from home, so a workplace a short train
// ride away can be nearer than one at the far edge of walking range.
// Reachability is judged from home, wherever the worker is at the moment;
// the commuting system plans the actual trip when they next leave home.
// Unemployed workers look again every tick, so a new line or a new
// workplace finds them work at once.

import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { JourneyPlanner } from './journeyPlanner';
import type { Worker } from './workerState';

export function assignJobs(state: GameState, data: GameData): void {
  const unemployedWorkers = Object.values(state.workers).filter((worker) => worker.workplaceId === null);
  if (unemployedWorkers.length === 0) {
    return;
  }
  const planner = new JourneyPlanner(state, data);
  for (const worker of unemployedWorkers) {
    const workplace = nearestReachableVacancy(state, data, planner, worker);
    if (workplace !== null) {
      employ(worker, workplace);
    }
  }
}

export function hasVacancy(workplace: Building, data: GameData): boolean {
  return workplace.assignedWorkerIds.length < data.buildings[workplace.kind].workerPosts;
}

function nearestReachableVacancy(
  state: GameState,
  data: GameData,
  planner: JourneyPlanner,
  worker: Worker,
): Building | null {
  const home = state.buildings[worker.homeId];
  if (home === undefined) {
    return null;
  }
  let nearest: { readonly workplace: Building; readonly estimatedSeconds: number } | null = null;
  for (const workplace of workplacesWithVacanciesOnIsland(state, data, worker.islandId)) {
    const trip = planner.plan(worker.islandId, home.tile, 'toWork', workplace);
    if (trip !== null && (nearest === null || trip.estimatedSeconds < nearest.estimatedSeconds)) {
      nearest = { workplace, estimatedSeconds: trip.estimatedSeconds };
    }
  }
  return nearest?.workplace ?? null;
}

/** Workers stay on their home island, so only workplaces there are candidates. */
function workplacesWithVacanciesOnIsland(state: GameState, data: GameData, islandId: IslandId): Building[] {
  return Object.values(state.buildings).filter(
    (building) => building.islandId === islandId && hasVacancy(building, data),
  );
}

function employ(worker: Worker, workplace: Building): void {
  worker.workplaceId = workplace.id;
  workplace.assignedWorkerIds.push(worker.id);
}
