// Construction system: raises every construction site a little each tick
// and turns finished sites into working buildings.
//
// Each tick a site gains, in work-seconds: the company crew's work (the
// pioneer crew's on an island where nobody lives yet, the slower standing
// crew's elsewhere), plus each builder on site at their work speed (1 when
// fed, the hungry work-speed factor when not), counting at most
// mostBuildersPerSite builders. The crew means no site is ever stuck, even
// with nobody free to build; free hands make it go much faster.
//
// When the work is done the site becomes the building: construction is
// cleared and its builders stay on as its workers as far as it has posts
// (see buildingCrews). A finished cottage starts empty; settlers come to it
// (see population/settlementSystem).

import type { GameData } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { buildersOnSite, handOverBuildersOfFinishedSite } from '../population/buildingCrews';
import type { Worker } from '../population/workerState';
import { secondsPerTick } from '../SimulationSystem';
import type { Building, ConstructionState } from './buildingState';
import { workSpeedOf } from './productionSystem';

/** Absorbs floating-point error so 40 work-seconds at one per second take exactly 400 ticks. */
const completionTolerance = 1e-9;

export function advanceConstruction(state: GameState, data: GameData): void {
  for (const building of Object.values(state.buildings)) {
    const construction = building.construction;
    if (construction === null) {
      continue;
    }
    construction.workDoneSeconds += secondsPerTick(data) * constructionWorkRate(state, data, building);
    if (construction.workDoneSeconds + completionTolerance >= construction.workRequiredSeconds) {
      completeConstruction(state, data, building);
    }
  }
}

/** Work-seconds the site gains per second right now, from the company crew and the builders on site. */
export function constructionWorkRate(state: GameState, data: GameData, site: Building): number {
  return constructionWorkRateFor(state, data, site.islandId, buildersOnSite(state, site));
}

/** The company crew's work plus that of the builders at work, counting at most mostBuildersPerSite of them. */
export function constructionWorkRateFor(state: GameState, data: GameData, islandId: IslandId, buildersAtWork: readonly Worker[]): number {
  const builders = buildersAtWork.slice(0, data.construction.mostBuildersPerSite);
  const buildersWork = builders.reduce((total, builder) => total + workSpeedOf(state, data, builder), 0);
  return companyCrewWorkPerSecond(state, data, islandId) + buildersWork;
}

/** The pioneer crew works where nobody lives yet; once people live on the island, only the slower standing crew. */
export function companyCrewWorkPerSecond(state: GameState, data: GameData, islandId: IslandId): number {
  const somebodyLivesThere = Object.values(state.workers).some((worker) => worker.islandId === islandId);
  return somebodyLivesThere ? data.construction.standingCrewWorkPerSecond : data.construction.pioneerCrewWorkPerSecond;
}

/** The site becomes the building it was meant to be. */
export function completeConstruction(state: GameState, data: GameData, building: Building): void {
  const construction: ConstructionState | null = building.construction;
  if (construction === null) {
    return;
  }
  building.construction = null;
  handOverBuildersOfFinishedSite(state, data, building, construction.builderWorkerIds);
}
