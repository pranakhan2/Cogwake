// Job assignment system: gives each unemployed worker the nearest workplace
// with a vacant post that they can reach (on foot within the walking range,
// or by walking to a station, riding a train and walking from the station
// where they get off). Sets worker.workplaceId and adds the worker to
// building.assignedWorkerIds.
//
// "Nearest" means the quickest trip from home, so a workplace a short train
// ride away can be nearer than one at the far edge of walking range.
// Reachability is judged from home, wherever the worker is at the moment;
// the commuting system plans the actual trip when they next leave home.
// Unemployed workers look again every tick, so new track, a new road or a
// new workplace finds them work at once.
//
// A worker with no vacancy in reach joins the crew of the nearest
// construction site or works (track, road, station) they can reach that
// still wants builders (see buildingCrews). A site is not a workplace: it
// has no vacancies until it is complete. Workers with a job are never
// moved, to build or otherwise, except that one with nothing in reach may
// take over the post of someone who lives much farther from it (see
// postHandOver).

import { isWaitingForWorks } from '../works/worksSystem';
import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isComplete } from '../economy/constructionSites';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { joinBuildingCrew, joinWorksCrew, siteNeedsBuilders, worksNeedBuilders } from './buildingCrews';
import { JourneyPlanner } from './journeyPlanner';
import { isTimeToLookForHandOvers, takeOverAPost } from './postHandOver';
import { workSiteOf, type WorkSite } from './workplaces';
import type { Worker } from './workerState';

export function assignJobs(state: GameState, data: GameData): void {
  const unemployedWorkers = Object.values(state.workers).filter((worker) => worker.workplaceId === null);
  if (unemployedWorkers.length === 0) {
    return;
  }
  const planner = new JourneyPlanner(state, data);
  const mayTakeOverPosts = isTimeToLookForHandOvers(state, data);
  for (const worker of unemployedWorkers) {
    const workplace = nearestReachable(state, planner, worker, workplacesWithVacanciesOnIsland(state, data, worker.islandId));
    if (workplace !== null) {
      employ(state, worker, workplace);
      continue;
    }
    const site = nearestReachable(state, planner, worker, sitesWantingBuildersOnIsland(state, data, worker.islandId));
    if (site !== null) {
      joinCrewOf(state, worker, site);
    } else if (mayTakeOverPosts) {
      takeOverAPost(state, data, planner, worker);
    }
  }
}

/**
 * True if the worker could reach some vacancy or some site wanting builders
 * from home. A jobless worker for whom this is false waits for work to come
 * within reach (new track, a road, a workplace near home).
 */
export function canReachSomeWork(state: GameState, data: GameData, planner: JourneyPlanner, worker: Worker): boolean {
  const candidates = [...workplacesWithVacanciesOnIsland(state, data, worker.islandId), ...sitesWantingBuildersOnIsland(state, data, worker.islandId)];
  return nearestReachable(state, planner, worker, candidates) !== null;
}

/** A complete workplace with a post nobody holds. */
export function hasVacancy(workplace: Building, data: GameData): boolean {
  return isComplete(workplace) && workplace.assignedWorkerIds.length < data.buildings[workplace.kind].workerPosts;
}

/** The candidate with the quickest trip from the worker's home, or null if none can be reached. */
function nearestReachable(state: GameState, planner: JourneyPlanner, worker: Worker, candidates: readonly WorkSite[]): WorkSite | null {
  const home = state.buildings[worker.homeId];
  if (home === undefined) {
    return null;
  }
  let nearest: { readonly site: WorkSite; readonly estimatedSeconds: number } | null = null;
  for (const candidate of candidates) {
    const trip = planner.plan(worker.islandId, home.tile, 'toWork', candidate);
    if (trip !== null && (nearest === null || trip.estimatedSeconds < nearest.estimatedSeconds)) {
      nearest = { site: candidate, estimatedSeconds: trip.estimatedSeconds };
    }
  }
  return nearest?.site ?? null;
}

/** Workers stay on their home island, so only workplaces there are candidates. */
function workplacesWithVacanciesOnIsland(state: GameState, data: GameData, islandId: IslandId): Building[] {
  return Object.values(state.buildings).filter((building) => building.islandId === islandId && hasVacancy(building, data));
}

/** Construction sites, then works, on the island that want another builder. */
function sitesWantingBuildersOnIsland(state: GameState, data: GameData, islandId: IslandId): WorkSite[] {
  const buildingSites = Object.values(state.buildings).filter((building) => building.islandId === islandId && siteNeedsBuilders(data, building));
  const worksSites = Object.values(state.works)
    .filter((works) => works.islandId === islandId && worksNeedBuilders(data, works) && !isWaitingForWorks(state, works))
    .map((works) => workSiteOf(state, works.id))
    .filter((site): site is WorkSite => site !== null);
  return [...buildingSites, ...worksSites];
}

function employ(state: GameState, worker: Worker, workplace: WorkSite): void {
  const building = state.buildings[workplace.id];
  if (building !== undefined) {
    worker.workplaceId = building.id;
    building.assignedWorkerIds.push(worker.id);
  }
}

function joinCrewOf(state: GameState, worker: Worker, site: WorkSite): void {
  const building = state.buildings[site.id];
  const works = state.works[site.id];
  if (building !== undefined) {
    joinBuildingCrew(worker, building);
  } else if (works !== undefined) {
    joinWorksCrew(worker, works);
  }
}
