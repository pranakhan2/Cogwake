// Settlement system: people come to an island over time. A finished cottage
// starts empty; settlers arrive one at a time while the island has
//
// - a spare bed in a finished cottage,
// - work waiting for hands: free posts and room on building crews (of
//   construction sites and works) beyond the island's jobless workers who
//   could get to it (a settler still walking home counts as one), and
// - food within walking range of that bed, measured in time on foot (in a
//   depot, harbour or station platform, or the cottage's own pantry).
//
// The time between settlers runs from secondsBetweenSettlers down to
// secondsBetweenSettlersWhenWellFed as the share of residents who are fed
// rises, and is cut by up to hurryFromVariedFood as the share with more than
// one kind of food in the pantry rises. While anything holds settlers back the island's progress towards
// its next settler pauses (it is kept, not lost).
//
// A settler lands at the island's harbour if it has one, otherwise at a
// storehouse, takes the bed (so no one else is promised it) and walks home,
// or is set down at the door if no walk leads there.
//
// One exception keeps an island from being stuck: while nobody works a farm
// or fishery there, a finished one with free posts counts as food in reach of the beds
// whose residents could get to it, for the first farmhands bring their own
// rations (see farmhandsWithRations). Every other way out of hunger needs
// people (to farm) or a ship (to bring food), and both are there.

import { isWaitingForWorks } from '../works/worksSystem';
import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isComplete } from '../economy/constructionSites';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { secondsPerTick } from '../SimulationSystem';
import { siteNeedsBuilders, worksNeedBuilders } from './buildingCrews';
import { bedsForFarmhandsOn } from './farmhandsWithRations';
import { foodHeldIn, holdsVariedFood } from './foodKinds';
import { foodSourcesInReach } from './foodSystem';
import { spareBedsIn, takeInResident } from './housing';
import { canReachSomeWork, hasVacancy } from './jobAssignmentSystem';
import { JourneyPlanner } from './journeyPlanner';

/** Absorbs floating-point error so a settler every 9 seconds arrives after exactly 90 ticks. */
const arrivalTolerance = 1e-9;

/** What keeps settlers from coming to an island, checked in this order. */
export type SettlerHoldUp = 'noSpareBeds' | 'noWorkWaiting' | 'noFoodInReach';

export function welcomeSettlers(state: GameState, data: GameData): void {
  for (const island of Object.values(state.islands)) {
    if (whatHoldsSettlersBack(state, data, island.id) !== null) {
      continue;
    }
    island.settlerArrivalProgress += secondsPerTick(data) / secondsBetweenSettlersOn(state, data, island.id);
    if (island.settlerArrivalProgress + arrivalTolerance >= 1) {
      island.settlerArrivalProgress = Math.max(0, island.settlerArrivalProgress - 1);
      settleOne(state, data, island.id);
    }
  }
}

/** Null while settlers may come; otherwise the first thing in the way. */
export function whatHoldsSettlersBack(state: GameState, data: GameData, islandId: IslandId): SettlerHoldUp | null {
  if (spareBedsOn(state, data, islandId) === 0) {
    return 'noSpareBeds';
  }
  if (workWaitingForHands(state, data, islandId) <= 0) {
    return 'noWorkWaiting';
  }
  return cottageForNextSettler(state, data, islandId) === null ? 'noFoodInReach' : null;
}

/** Beds in the island's finished cottages that nobody has taken. */
export function spareBedsOn(state: GameState, data: GameData, islandId: IslandId): number {
  return cottagesOn(state, islandId).reduce((total, cottage) => total + spareBedsIn(cottage, residentCountOf(data, cottage)), 0);
}

/** Free posts plus room on building crews, less the jobless who could get to them (see canReachSomeWork). */
export function workWaitingForHands(state: GameState, data: GameData, islandId: IslandId): number {
  let places = 0;
  for (const building of Object.values(state.buildings)) {
    if (building.islandId !== islandId) {
      continue;
    }
    if (hasVacancy(building, data)) {
      places += data.buildings[building.kind].workerPosts - building.assignedWorkerIds.length;
    } else if (siteNeedsBuilders(data, building)) {
      places += data.construction.mostBuildersPerSite - (building.construction?.builderWorkerIds.length ?? 0);
    }
  }
  for (const works of Object.values(state.works)) {
    if (works.islandId === islandId && worksNeedBuilders(data, works) && !isWaitingForWorks(state, works)) {
      places += data.construction.mostBuildersPerSite - works.builderWorkerIds.length;
    }
  }
  if (places <= 0) {
    return places;
  }
  const planner = new JourneyPlanner(state, data);
  const jobless = Object.values(state.workers).filter(
    (worker) =>
      worker.islandId === islandId && worker.workplaceId === null && (worker.isSettlingIn === true || canReachSomeWork(state, data, planner, worker)),
  ).length;
  return places - jobless;
}

/**
 * From secondsBetweenSettlers with nobody fed to secondsBetweenSettlersWhenWellFed with everyone fed,
 * less up to hurryFromVariedFood of it with everyone's table varied.
 */
export function secondsBetweenSettlersOn(state: GameState, data: GameData, islandId: IslandId): number {
  let residents = 0;
  let fed = 0;
  let eatingVaried = 0;
  for (const cottage of cottagesOn(state, islandId)) {
    const count = cottage.housing?.residentWorkerIds.length ?? 0;
    residents += count;
    fed += cottage.housing?.residentsAreFed === true ? count : 0;
    eatingVaried += holdsVariedFood(cottage.storage, data) ? count : 0;
  }
  const shareFed = residents === 0 ? 0 : fed / residents;
  const shareEatingVaried = residents === 0 ? 0 : eatingVaried / residents;
  const { secondsBetweenSettlers, secondsBetweenSettlersWhenWellFed, hurryFromVariedFood } = data.settlement;
  const secondsAsFed = secondsBetweenSettlers - (secondsBetweenSettlers - secondsBetweenSettlersWhenWellFed) * shareFed;
  return secondsAsFed * (1 - hurryFromVariedFood * shareEatingVaried);
}

/** Where settlers come ashore: the island's first finished dock (harbour or airship dock), else its first storehouse. */
export function landingPlaceOn(state: GameState, data: GameData, islandId: IslandId): Building | null {
  const storehouses = Object.values(state.buildings).filter(
    (building) => building.islandId === islandId && isComplete(building) && data.buildings[building.kind].isStorehouse,
  );
  return storehouses.find((storehouse) => data.buildings[storehouse.kind].berths !== undefined) ?? storehouses[0] ?? null;
}

/** The cottage with a spare bed and food in reach nearest the landing place; null if there is none. */
export function cottageForNextSettler(state: GameState, data: GameData, islandId: IslandId): Building | null {
  const landing = landingPlaceOn(state, data, islandId);
  const isBedForFarmhands = bedsForFarmhandsOn(state, data, islandId);
  const candidates = cottagesOn(state, islandId).filter(
    (cottage) =>
      spareBedsIn(cottage, residentCountOf(data, cottage)) > 0 &&
      (hasFoodInReach(state, data, cottage) || isBedForFarmhands?.(cottage) === true),
  );
  if (landing === null) {
    return candidates[0] ?? null;
  }
  const distance = (cottage: Building) =>
    Math.hypot(cottage.tile.column - landing.tile.column, cottage.tile.row - landing.tile.row);
  return [...candidates].sort((first, second) => distance(first) - distance(second))[0] ?? null;
}

/** Food in the cottage's pantry, or in a depot, harbour or station platform its residents can walk to. */
export function hasFoodInReach(state: GameState, data: GameData, cottage: Building): boolean {
  return foodHeldIn(cottage.storage, data) > 0 || foodSourcesInReach(state, data, cottage).length > 0;
}

/**
 * A settler takes a bed and walks to it from where they came ashore. Where
 * there is no way on foot (a river between the harbour and the cottage), the
 * company's boat sets them down at the door instead.
 */
function settleOne(state: GameState, data: GameData, islandId: IslandId): void {
  const cottage = cottageForNextSettler(state, data, islandId);
  if (cottage === null) {
    return;
  }
  const landingTile = landingPlaceOn(state, data, islandId)?.tile ?? cottage.tile;
  const walk = new JourneyPlanner(state, data).planLongWalk(islandId, landingTile, 'toHome', cottage);
  const settler = takeInResident(state, cottage, walk === null ? cottage.tile : landingTile);
  if (walk !== null) {
    settler.isSettlingIn = true;
    settler.activity = { kind: 'walking', journey: walk.journey, secondsAlongLeg: 0 };
  }
}

function cottagesOn(state: GameState, islandId: IslandId): Building[] {
  return Object.values(state.buildings).filter(
    (building) => building.islandId === islandId && building.housing !== null && isComplete(building),
  );
}

function residentCountOf(data: GameData, cottage: Building): number {
  return data.buildings[cottage.kind].housing?.residentCount ?? 0;
}
