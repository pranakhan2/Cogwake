// Job assignment system: gives each unemployed worker the nearest workplace
// with a vacant post that they can reach (on foot within walking range, or by
// walking to a station, riding a train line and walking from the destination
// station). Workers with no reachable vacancy (and no site to build, below) stay unemployed at home. Sets
// worker.workplaceId and adds the worker to building.assignedWorkerIds.
//
// "Nearest" means the quickest trip from home, so a workplace a short train
// ride away can be nearer than one at the far edge of walking range.
// Reachability is judged from home, wherever the worker is at the moment;
// the commuting system plans the actual trip when they next leave home.
// Unemployed workers look again every tick, so a new line or a new
// workplace finds them work at once.
//
// A worker with no vacancy in reach joins the crew of the nearest
// construction site they can reach that still wants builders (see
// buildingCrews). A site is not a workplace: it has no vacancies until it
// is complete. Workers with a job are never moved, to build or otherwise.

import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isComplete } from '../economy/constructionSites';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { joinBuildingCrew, siteNeedsBuilders } from './buildingCrews';
import { JourneyPlanner } from './journeyPlanner';
import type { Worker } from './workerState';

export function assignJobs(state: GameState, data: GameData): void {
  const unemployedWorkers = Object.values(state.workers).filter((worker) => worker.workplaceId === null);
  if (unemployedWorkers.length === 0) {
    return;
  }
  const planner = new JourneyPlanner(state, data);
  for (const worker of unemployedWorkers) {
    const workplace = nearestReachable(state, planner, worker, workplacesWithVacanciesOnIsland(state, data, worker.islandId));
    if (workplace !== null) {
      employ(worker, workplace);
      continue;
    }
    const site = nearestReachable(state, planner, worker, sitesWantingBuildersOnIsland(state, data, worker.islandId));
    if (site !== null) {
      joinBuildingCrew(worker, site);
    }
  }
}

/** A complete workplace with a post nobody holds. */
export function hasVacancy(workplace: Building, data: GameData): boolean {
  return isComplete(workplace) && workplace.assignedWorkerIds.length < data.buildings[workplace.kind].workerPosts;
}

/** The candidate with the quickest trip from the worker's home, or null if none can be reached. */
function nearestReachable(
  state: GameState,
  planner: JourneyPlanner,
  worker: Worker,
  candidates: readonly Building[],
): Building | null {
  const home = state.buildings[worker.homeId];
  if (home === undefined) {
    return null;
  }
  let nearest: { readonly building: Building; readonly estimatedSeconds: number } | null = null;
  for (const candidate of candidates) {
    const trip = planner.plan(worker.islandId, home.tile, 'toWork', candidate);
    if (trip !== null && (nearest === null || trip.estimatedSeconds < nearest.estimatedSeconds)) {
      nearest = { building: candidate, estimatedSeconds: trip.estimatedSeconds };
    }
  }
  return nearest?.building ?? null;
}

/** Workers stay on their home island, so only workplaces there are candidates. */
function workplacesWithVacanciesOnIsland(state: GameState, data: GameData, islandId: IslandId): Building[] {
  return Object.values(state.buildings).filter(
    (building) => building.islandId === islandId && hasVacancy(building, data),
  );
}

function sitesWantingBuildersOnIsland(state: GameState, data: GameData, islandId: IslandId): Building[] {
  return Object.values(state.buildings).filter(
    (building) => building.islandId === islandId && siteNeedsBuilders(data, building),
  );
}

function employ(worker: Worker, workplace: Building): void {
  worker.workplaceId = workplace.id;
  workplace.assignedWorkerIds.push(worker.id);
}
