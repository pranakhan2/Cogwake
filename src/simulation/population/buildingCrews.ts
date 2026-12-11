// Builders: free workers who raise construction sites.
//
// A builder is an ordinary worker whose workplace (`workplaceId`) is a
// construction site: the site is their temporary workplace, and they are
// listed in its `construction.builderWorkerIds` rather than its
// `assignedWorkerIds` (a site has no worker posts). Builders therefore keep
// the same day as everyone else: they travel to the site, work a shift there
// ('atWork'), go home to rest, eat at home and build at half speed when
// hungry. Only workers without a job become builders; nobody is taken off a
// job to build.
//
// When the site is complete its builders stay on as the building's first
// workers, as far as it has posts; the rest are let go and look for work again.

import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isUnderConstruction } from '../economy/constructionSites';
import type { WorkerId } from '../entityIds';
import type { GameState } from '../GameState';
import { releaseWorkers } from './releaseWorkersFromWorkplace';
import type { Worker } from './workerState';

/** A site that has room for another builder. */
export function siteNeedsBuilders(data: GameData, building: Building): boolean {
  const construction = building.construction;
  return construction !== null && construction.builderWorkerIds.length < data.construction.mostBuildersPerSite;
}

export function joinBuildingCrew(worker: Worker, site: Building): void {
  worker.workplaceId = site.id;
  site.construction?.builderWorkerIds.push(worker.id);
}

/** True if the worker's workplace is a construction site. */
export function isBuilder(state: GameState, worker: Worker): boolean {
  const workplace = worker.workplaceId === null ? undefined : state.buildings[worker.workplaceId];
  return workplace !== undefined && isUnderConstruction(workplace);
}

/** Builders of the site who are at work on it right now. */
export function buildersOnSite(state: GameState, site: Building): Worker[] {
  return (site.construction?.builderWorkerIds ?? [])
    .map((workerId) => state.workers[workerId])
    .filter(
      (worker): worker is Worker =>
        worker !== undefined && worker.workplaceId === site.id && worker.activity.kind === 'atWork',
    );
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
