// Builders: free workers who raise construction sites and works (track,
// roads, stations).
//
// A builder is an ordinary worker whose workplace (`workplaceId`) is a
// construction site or works: their temporary workplace. They are listed in
// the site's `construction.builderWorkerIds` (or the works'
// `builderWorkerIds`), never in its posts. Builders therefore keep the same
// day as everyone else: they travel to the site, work a shift there
// ('atWork'), go home to rest, eat at home and build at half speed when
// hungry. Only workers without a job become builders; nobody is taken off a
// job to build.
//
// When a building site is complete its builders stay on as the building's
// first workers, as far as it has posts; the rest are let go and look for
// work again. When works are finished every builder is let go.

import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isUnderConstruction } from '../economy/constructionSites';
import type { WorkerId } from '../entityIds';
import type { GameState } from '../GameState';
import type { Works } from '../works/worksState';
import { releaseWorkers } from './releaseWorkersFromWorkplace';
import type { Worker } from './workerState';

/** A site that has room for another builder. */
export function siteNeedsBuilders(data: GameData, building: Building): boolean {
  const construction = building.construction;
  return construction !== null && construction.builderWorkerIds.length < data.construction.mostBuildersPerSite;
}

/** Works with a step still to build and room for another builder. */
export function worksNeedBuilders(data: GameData, works: Works): boolean {
  return works.remainingSteps.length > 0 && works.builderWorkerIds.length < data.construction.mostBuildersPerSite;
}

export function joinBuildingCrew(worker: Worker, site: Building): void {
  worker.workplaceId = site.id;
  site.construction?.builderWorkerIds.push(worker.id);
}

export function joinWorksCrew(worker: Worker, works: Works): void {
  worker.workplaceId = works.id;
  works.builderWorkerIds.push(worker.id);
}

/** True if the worker's workplace is a construction site or works. */
export function isBuilder(state: GameState, worker: Worker): boolean {
  if (worker.workplaceId === null) {
    return false;
  }
  const workplace = state.buildings[worker.workplaceId];
  return (workplace !== undefined && isUnderConstruction(workplace)) || state.works[worker.workplaceId] !== undefined;
}

/** Builders of the site who are at work on it right now. */
export function buildersOnSite(state: GameState, site: Building): Worker[] {
  return crewAtWork(state, site.id, site.construction?.builderWorkerIds ?? []);
}

/** Builders of the works who are at work on them right now. */
export function buildersOnWorks(state: GameState, works: Works): Worker[] {
  return crewAtWork(state, works.id, works.builderWorkerIds);
}

function crewAtWork(state: GameState, workplaceId: string, builderWorkerIds: readonly WorkerId[]): Worker[] {
  return builderWorkerIds
    .map((workerId) => state.workers[workerId])
    .filter((worker): worker is Worker => worker !== undefined && worker.workplaceId === workplaceId && worker.activity.kind === 'atWork');
}

/**
 * The site is finished: its builders become its workers while posts remain,
 * those on site first so the work starts at once, and the others are let go.
 */
export function handOverBuildersOfFinishedSite(state: GameState, data: GameData, building: Building, builderWorkerIds: readonly WorkerId[]): void {
  const builders = builderWorkerIds
    .map((workerId) => state.workers[workerId])
    .filter((worker): worker is Worker => worker !== undefined && worker.workplaceId === building.id);
  const onSiteFirst = [
    ...builders.filter((worker) => worker.activity.kind === 'atWork'),
    ...builders.filter((worker) => worker.activity.kind !== 'atWork'),
  ];
  const posts = data.buildings[building.kind].workerPosts;
  const stayingOn = onSiteFirst.slice(0, posts);
  for (const worker of stayingOn) {
    building.assignedWorkerIds.push(worker.id);
  }
  releaseWorkers(state, onSiteFirst.slice(posts));
}

/** The works are finished or cancelled: everyone on the crew is let go. */
export function releaseWorksCrew(state: GameState, works: Works): void {
  const crew = works.builderWorkerIds
    .map((workerId) => state.workers[workerId])
    .filter((worker): worker is Worker => worker !== undefined && worker.workplaceId === works.id);
  releaseWorkers(state, crew);
  works.builderWorkerIds = [];
}
