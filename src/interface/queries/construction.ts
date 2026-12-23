// Construction sites as the player sees them: how far along a site is, who
// is building it, and roughly how long it has left. The estimate counts the
// whole crew as if on site, since builders resting or on their way will be
// back; it is a guide for the player, not a promise.

import type { GameData } from '../../game-data';
import {
  buildersOnSite,
  companyCrewWorkPerSecond,
  constructionProgress,
  workSpeedOf,
  type Building,
  type GameState,
  type Worker,
} from '../../simulation';

export interface SiteReport {
  /** From 0 (just placed) to 1 (finished). */
  readonly progress: number;
  /** Builders on the crew, whether on site, resting or on their way. */
  readonly crewSize: number;
  readonly buildersOnSite: number;
  readonly mostBuilders: number;
  /** Seconds the work should still take at the crew's full pace; 0 for a finished building. */
  readonly secondsToGo: number;
  /** True while nobody but the company crew is building it. */
  readonly isCompanyCrewAlone: boolean;
  /** True on an island where nobody lives yet, where the pioneer crew builds. */
  readonly isPioneerCrew: boolean;
}

export function siteReportOf(state: GameState, data: GameData, site: Building): SiteReport {
  const crew = crewOf(state, site).slice(0, data.construction.mostBuildersPerSite);
  const crewWorkPerSecond = companyCrewWorkPerSecond(state, data, site.islandId);
  const buildersWorkPerSecond = crew.reduce((total, builder) => total + workSpeedOf(state, data, builder), 0);
  const construction = site.construction;
  const workLeft = construction === null ? 0 : Math.max(0, construction.workRequiredSeconds - construction.workDoneSeconds);
  return {
    progress: constructionProgress(site),
    crewSize: crew.length,
    buildersOnSite: buildersOnSite(state, site).length,
    mostBuilders: data.construction.mostBuildersPerSite,
    secondsToGo: workLeft / (crewWorkPerSecond + buildersWorkPerSecond),
    isCompanyCrewAlone: crew.length === 0,
    isPioneerCrew: crewWorkPerSecond === data.construction.pioneerCrewWorkPerSecond,
  };
}

/** Seconds the company's crew still needs to rebuild a home in place; 0 when it is not being rebuilt. */
export function secondsToFinishRebuilding(state: GameState, data: GameData, building: Building): number {
  const { rebuild } = building;
  return rebuild === undefined ? 0 : Math.max(0, rebuild.workRequiredSeconds - rebuild.workDoneSeconds) / companyCrewWorkPerSecond(state, data, building.islandId);
}

/** Rounds a time up to the next five seconds, so the figure does not flicker as it counts down. */
export function roundedUpToFiveSeconds(seconds: number): number {
  const step = 5;
  return Math.max(step, Math.ceil(seconds / step) * step);
}

function crewOf(state: GameState, site: Building): Worker[] {
  return (site.construction?.builderWorkerIds ?? [])
    .map((workerId) => state.workers[workerId])
    .filter((worker): worker is Worker => worker !== undefined);
}
