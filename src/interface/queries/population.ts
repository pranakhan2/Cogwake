// The population of an island as figures the player can read at a glance:
// how many people live there, how many work, build or have nothing to do
// (and why), how many are fed, how long they travel to work, how many posts
// stand empty, the homes and posts still being built, and how the island is
// growing: spare beds, settlers on their way and what holds more back. Every figure is
// worked out afresh from the GameState with the simulation's own rules;
// nothing here is stored.

import type { GameData } from '../../game-data';
import {
  isBuilder,
  isUnderConstruction,
  secondsBetweenSettlersOn,
  spareBedsOn,
  typicalCommuteSeconds,
  whatHoldsSettlersBack,
  type SettlerHoldUp,
  type Building,
  type GameState,
  type IslandId,
  type Worker,
} from '../../simulation';
import { whyWorkerHasNoJob } from './staffing';

export interface PopulationFigures {
  readonly islandId: IslandId;
  /** Everyone on the island: every worker lives in a cottage. */
  readonly housed: number;
  /** Holding a post at a finished workplace. */
  readonly employed: number;
  /** On the crew of a construction site. */
  readonly building: number;
  /** Jobless because every post on the island is taken. */
  readonly joblessNoFreePosts: number;
  /** Jobless although posts are free: none of them is within their reach. */
  readonly joblessNothingInReach: number;
  readonly fed: number;
  readonly hungry: number;
  /** The middle trip time from home to work, in seconds; null with nobody at work. */
  readonly typicalCommuteSeconds: number | null;
  /** Posts at finished workplaces that nobody holds. */
  readonly emptyPosts: number;
  /** Posts at workplaces still under construction. */
  readonly postsToCome: number;
  /** Residents who will move into cottages still under construction. */
  readonly housingToCome: number;
  readonly sitesUnderConstruction: number;
  /** Beds in finished cottages nobody has taken: room for settlers. */
  readonly spareBeds: number;
  /** Settlers who have come ashore and are walking to their new home. */
  readonly settlersOnTheirWay: number;
  /** What keeps more settlers from coming; null while they are coming. */
  readonly settlerHoldUp: SettlerHoldUp | null;
  /** Seconds between settlers at the island's present rate of welcome. */
  readonly secondsPerSettler: number;
}

/** Figures that need only a count of the workers and buildings, cheap enough for the top bar. */
export function populationFiguresOf(state: GameState, data: GameData, islandId: IslandId): PopulationFigures {
  return { ...countsWithoutCommute(state, data, islandId), typicalCommuteSeconds: null };
}

/** Every figure, including the typical commute, which plans a trip for each worker. */
export function populationFiguresWithCommuteOf(state: GameState, data: GameData, islandId: IslandId): PopulationFigures {
  return { ...countsWithoutCommute(state, data, islandId), typicalCommuteSeconds: typicalCommuteSeconds(state, data, islandId) };
}

/** Jobless workers of every kind. */
export function joblessCount(figures: PopulationFigures): number {
  return figures.joblessNoFreePosts + figures.joblessNothingInReach;
}

/**
 * Posts still waiting for someone, finished or not, beyond the hands that
 * are free or on their way (jobless, builders, settlers to come for spare
 * beds and for cottages being built). Positive: more posts than people. Negative: more people than posts.
 */
export function postsBeyondHands(figures: PopulationFigures): number {
  const postsWaiting = figures.emptyPosts + figures.postsToCome;
  const handsComing = joblessCount(figures) + figures.building + figures.spareBeds + figures.housingToCome;
  return postsWaiting - handsComing;
}

/** The workers on the island who have no job and are not building. */
export function joblessWorkersOn(state: GameState, islandId: IslandId): Worker[] {
  return Object.values(state.workers).filter((worker) => worker.islandId === islandId && worker.workplaceId === null);
}

/** Finished workplaces on the island with posts nobody holds, the emptiest first. */
export function workplacesWithEmptyPosts(state: GameState, data: GameData, islandId: IslandId): Building[] {
  const emptyPostsAt = (building: Building) => data.buildings[building.kind].workerPosts - building.assignedWorkerIds.length;
  return Object.values(state.buildings)
    .filter((building) => building.islandId === islandId && !isUnderConstruction(building) && emptyPostsAt(building) > 0)
    .sort((first, second) => emptyPostsAt(second) - emptyPostsAt(first));
}

/** The island's construction sites, nearest to finished first. */
export function constructionSitesOn(state: GameState, islandId: IslandId): Building[] {
  const workLeft = (site: Building) => (site.construction === null ? 0 : site.construction.workRequiredSeconds - site.construction.workDoneSeconds);
  return Object.values(state.buildings)
    .filter((building) => building.islandId === islandId && isUnderConstruction(building))
    .sort((first, second) => workLeft(first) - workLeft(second));
}

/** Cottages on the island whose residents are hungry. */
export function hungryCottagesOn(state: GameState, islandId: IslandId): Building[] {
  return Object.values(state.buildings).filter(
    (building) =>
      building.islandId === islandId &&
      building.housing !== null &&
      building.housing.residentWorkerIds.length > 0 &&
      !building.housing.residentsAreFed,
  );
}

function countsWithoutCommute(state: GameState, data: GameData, islandId: IslandId): Omit<PopulationFigures, 'typicalCommuteSeconds'> {
  const workers = Object.values(state.workers).filter((worker) => worker.islandId === islandId);
  const building = workers.filter((worker) => isBuilder(state, worker)).length;
  const employed = workers.filter((worker) => worker.workplaceId !== null).length - building;
  const jobless = workers.filter((worker) => worker.workplaceId === null);
  const joblessNothingInReach = jobless.filter((worker) => whyWorkerHasNoJob(state, data, worker) === 'noneWithinReach').length;
  const hungry = hungryCottagesOn(state, islandId).reduce((total, cottage) => total + (cottage.housing?.residentWorkerIds.length ?? 0), 0);
  const sites = constructionSitesOn(state, islandId);
  return {
    islandId,
    housed: workers.length,
    employed,
    building,
    joblessNoFreePosts: jobless.length - joblessNothingInReach,
    joblessNothingInReach,
    fed: workers.length - hungry,
    hungry,
    emptyPosts: workplacesWithEmptyPosts(state, data, islandId).reduce(
      (total, workplace) => total + data.buildings[workplace.kind].workerPosts - workplace.assignedWorkerIds.length,
      0,
    ),
    postsToCome: sites.reduce((total, site) => total + data.buildings[site.kind].workerPosts, 0),
    housingToCome: sites.reduce((total, site) => total + (data.buildings[site.kind].housing?.residentCount ?? 0), 0),
    sitesUnderConstruction: sites.length,
    spareBeds: spareBedsOn(state, data, islandId),
    settlersOnTheirWay: workers.filter((worker) => worker.isSettlingIn === true).length,
    settlerHoldUp: whatHoldsSettlersBack(state, data, islandId),
    secondsPerSettler: secondsBetweenSettlersOn(state, data, islandId),
  };
}

/** Islands worth a section in the overview: any with people or buildings, the one being viewed first. */
export function islandsWithPeopleOrBuildings(state: GameState, viewedIslandId: IslandId): IslandId[] {
  const settled = new Set<IslandId>([
    ...Object.values(state.workers).map((worker) => worker.islandId),
    ...Object.values(state.buildings).map((building) => building.islandId),
  ]);
  return Object.keys(state.islands)
    .filter((islandId) => settled.has(islandId))
    .sort((first, second) => Number(second === viewedIslandId) - Number(first === viewedIslandId));
}
