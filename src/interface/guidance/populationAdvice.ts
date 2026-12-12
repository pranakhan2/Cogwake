// What the population figures say to do. Each figure that points at a hitch
// (people hungry, people with no work, posts nobody fills, long trips to
// work, sites nobody builds, newcomers held back) comes with one line about
// it and the same kind of one-tap step the goal card gives. The goal card
// itself raises the balance hitches (more posts than people, more people
// than posts, settlers held back for want of food or work) when it would
// otherwise only be waiting.

import type { BuildingKind, GameData } from '../../game-data';
import {
  commuteSecondsOfWorkersOn,
  isBuildingUnlocked,
  siteNeedsBuilders,
  workWaitingForHands,
  type Building,
  type GameState,
  type IslandId,
} from '../../simulation';
import { buildingName } from '../queries/names';
import { siteReportOf } from '../queries/construction';
import {
  constructionSitesOn,
  hungryCottagesOn,
  joblessCount,
  postsBeyondHands,
  workplacesWithEmptyPosts,
  type PopulationFigures,
} from '../queries/population';
import { guidanceText, populationText } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import { areFarmsFallingBehind } from './farmingAdvice';
import { homeIslandId, mainStorehouseOf, storedOnIsland } from './islandFacts';
import { adviceOnFood, adviceWhenSettlersCannotEat } from './hungerAdvice';
import { cottageToStaff } from './producerAdvice';
import { adviceToShipFoodTo } from './foodSupplyAdvice';

/** A cottage's worth of empty posts: fewer fill up from the next cottage anyway. */
const emptyPostsWorthACottage = 2;
/** A cottage's worth of idle hands: fewer find work on the next building site anyway. */
const joblessWorthAWorkplace = 4;
/** Spare beds enough to fill a workplace's posts: worth building one so settlers come. */
const spareBedsWorthAWorkplace = 2;
/** Beyond a full walking range (about 20 seconds), a trip to work eats noticeably into the day. */
export const longCommuteSeconds = 25;

export type PopulationSignalKind =
  | 'hungry'
  | 'joblessNothingInReach'
  | 'joblessNoFreePosts'
  | 'emptyPosts'
  | 'longCommute'
  | 'sitesWithoutBuilders'
  | 'settlersHeldBack';

/** A figure that points at a hitch: its label, and the advice behind it. */
export interface PopulationSignal {
  readonly kind: PopulationSignalKind;
  readonly label: string;
  readonly advice: Advice;
}

/** Every hitch the island's figures show, most pressing first. */
export function populationSignals(state: GameState, data: GameData, figures: PopulationFigures): PopulationSignal[] {
  const islandId = figures.islandId;
  const signals: PopulationSignal[] = [];
  if (figures.hungry > 0) {
    signals.push({ kind: 'hungry', label: populationText.hungryLabel(figures.hungry), advice: adviceForHunger(state, data, islandId, figures.hungry) });
  }
  const unreachable = adviceForJoblessOutOfReach(state, data, islandId, figures.joblessNothingInReach);
  if (unreachable !== null) {
    signals.push({ kind: 'joblessNothingInReach', label: populationText.joblessNothingInReachLabel(figures.joblessNothingInReach), advice: unreachable });
  }
  const morePeople = figures.joblessNoFreePosts > 0 ? adviceForMorePeopleThanPosts(state, data, islandId, figures.joblessNoFreePosts) : null;
  if (morePeople !== null) {
    signals.push({ kind: 'joblessNoFreePosts', label: populationText.joblessNoFreePostsLabel(figures.joblessNoFreePosts), advice: morePeople });
  }
  const morePosts = figures.emptyPosts > 0 ? adviceForEmptyPosts(state, data, figures) : null;
  if (morePosts !== null) {
    signals.push({ kind: 'emptyPosts', label: populationText.emptyPostsLabel(figures.emptyPosts), advice: morePosts });
  }
  const longTrips = adviceForLongCommutes(state, data, figures);
  if (longTrips !== null && figures.typicalCommuteSeconds !== null) {
    signals.push({ kind: 'longCommute', label: populationText.longCommuteLabel(Math.round(figures.typicalCommuteSeconds)), advice: longTrips });
  }
  const unbuilt = constructionSitesOn(state, islandId).filter((site) => siteReportOf(state, data, site).isCompanyCrewAlone);
  const [slowestUnbuilt] = unbuilt;
  if (slowestUnbuilt !== undefined && joblessCount(figures) === 0) {
    signals.push({
      kind: 'sitesWithoutBuilders',
      label: populationText.siteWithoutBuildersLabel(unbuilt.length),
      advice: adviceWhileUnderConstruction(state, data, slowestUnbuilt),
    });
  }
  const heldBack = adviceForSettlersHeldBack(state, data, figures);
  if (heldBack !== null) {
    signals.push({ kind: 'settlersHeldBack', label: heldBack.label, advice: heldBack.advice });
  }
  return signals;
}

/**
 * Why newcomers are not coming, when it matters: no beds although there is
 * work for them, no food by the spare beds, or spare beds with no work.
 */
function adviceForSettlersHeldBack(
  state: GameState,
  data: GameData,
  figures: PopulationFigures,
): { readonly label: string; readonly advice: Advice } | null {
  const islandId = figures.islandId;
  switch (figures.settlerHoldUp) {
    case null:
      return null;
    case 'noSpareBeds': {
      if (workWaitingForHands(state, data, islandId) <= 0) {
        return null;
      }
      return { label: populationText.noSpareBedsLabel, advice: adviceToHouseNewcomers(state, data, islandId) };
    }
    case 'noFoodInReach':
      return { label: populationText.noFoodInReachLabel, advice: adviceWhenSettlersCannotEat(state, data, islandId) };
    case 'noWorkWaiting': {
      const advice = figures.spareBeds > 0 ? adviceToGiveNewcomersWork(state, data, islandId) : null;
      return advice === null ? null : { label: populationText.noWorkWaitingLabel, advice };
    }
  }
}

/** A cottage by the workplace or site with the most work waiting, or by the stores. */
function adviceToHouseNewcomers(state: GameState, data: GameData, islandId: IslandId): Advice {
  const [workplace] = workplacesWithEmptyPosts(state, data, islandId);
  const site = constructionSitesOn(state, islandId).find((candidate) => siteNeedsBuilders(data, candidate));
  const target = workplace ?? site ?? mainStorehouseOf(state, data, islandId);
  if (target === null || target === undefined) {
    return waiting('settlersHeldBack', populationText.noSpareBedsAnywhere);
  }
  const text = target.id === workplace?.id ? populationText.noSpareBeds(buildingName(state, data, target.id)) : populationText.noSpareBedsAnywhere;
  return buildOrSaveUp(state, data, step('settlersHeldBack', text, cottageToStaff(state, data, target), target.id));
}

/** Spare beds but no work: a producer by the stores brings newcomers. */
function adviceToGiveNewcomersWork(state: GameState, data: GameData, islandId: IslandId): Advice | null {
  const storehouse = mainStorehouseOf(state, data, islandId);
  const kind = usefulWorkplaceFor(state, data, islandId);
  if (storehouse === null || kind === null) {
    return null;
  }
  const action: BuildAction = { kind: 'build', buildingKind: kind, islandId, purpose: { kind: 'collectedBy', hubIds: [storehouse.id] } };
  return buildOrSaveUp(state, data, step('settlersHeldBack', guidanceText.settlersNeedWork(data.buildings[kind].displayName), action));
}

/**
 * For the goal card, while it would otherwise only wait: a hitch in the
 * balance of people and posts big enough to be worth a building.
 */
export function adviceOnPopulationBalance(state: GameState, data: GameData, figures: PopulationFigures): Advice | null {
  if (figures.settlerHoldUp === 'noFoodInReach') {
    return adviceWhenSettlersCannotEat(state, data, figures.islandId);
  }
  if (figures.settlerHoldUp === 'noWorkWaiting' && figures.spareBeds >= spareBedsWorthAWorkplace && figures.sitesUnderConstruction === 0) {
    const advice = adviceToGiveNewcomersWork(state, data, figures.islandId);
    if (advice !== null) {
      return advice;
    }
  }
  if (postsBeyondHands(figures) >= emptyPostsWorthACottage) {
    const advice = adviceForEmptyPosts(state, data, figures);
    if (advice?.tone === 'problem' || advice?.tone === 'step') {
      return advice;
    }
  }
  if (figures.joblessNoFreePosts >= joblessWorthAWorkplace && figures.sitesUnderConstruction === 0) {
    return adviceForMorePeopleThanPosts(state, data, figures.islandId, figures.joblessNoFreePosts);
  }
  return null;
}

/** No food in reach, or none in store: the food advice. Food in store: it is on its way. */
function adviceForHunger(state: GameState, data: GameData, islandId: IslandId, hungry: number): Advice {
  const foodFix = adviceOnFood(state, data, islandId);
  if (foodFix !== null) {
    return foodFix;
  }
  const [firstHungry] = hungryCottagesOn(state, islandId);
  if (storedOnIsland(state, data, islandId, 'food') >= 1) {
    return waiting('pantriesRefilling', populationText.pantriesRefilling(hungry), firstHungry?.id ?? null);
  }
  if (islandId !== homeIslandId) {
    return adviceToShipFoodTo(state, data, islandId);
  }
  const storehouse = mainStorehouseOf(state, data, islandId);
  if (storehouse === null) {
    return waiting('pantriesRefilling', populationText.pantriesRefilling(hungry), firstHungry?.id ?? null);
  }
  const action: BuildAction = { kind: 'build', buildingKind: 'farm', islandId, purpose: { kind: 'collectedBy', hubIds: [storehouse.id] } };
  return buildOrSaveUp(state, data, problem('storesOutOfFood', populationText.farmCannotKeepUp(hungry), action, null));
}

/** Free posts nobody can reach: a cottage beside the workplace fills them. */
function adviceForJoblessOutOfReach(state: GameState, data: GameData, islandId: IslandId, count: number): Advice | null {
  const [workplace] = workplacesWithEmptyPosts(state, data, islandId);
  if (count === 0 || workplace === undefined) {
    return null;
  }
  const text = populationText.nothingInReach(count, buildingName(state, data, workplace.id));
  return buildOrSaveUp(state, data, problem('nobodyWorksThere', text, cottageToStaff(state, data, workplace), workplace.id));
}

/** Every post taken: a new workplace by the stores puts the idle hands to use. */
function adviceForMorePeopleThanPosts(state: GameState, data: GameData, islandId: IslandId, count: number): Advice | null {
  const storehouse = mainStorehouseOf(state, data, islandId);
  const kind = usefulWorkplaceFor(state, data, islandId);
  if (storehouse === null || kind === null) {
    return null;
  }
  const action: BuildAction = { kind: 'build', buildingKind: kind, islandId, purpose: { kind: 'collectedBy', hubIds: [storehouse.id] } };
  return buildOrSaveUp(state, data, step('morePeopleThanPosts', guidanceText.morePeopleThanPosts(count, data.buildings[kind].displayName), action));
}

/** A farm while the farms fall behind; else wood, which pays for nearly everything, or stone once the stores hold less of it; ore on the iron island. */
function usefulWorkplaceFor(state: GameState, data: GameData, islandId: IslandId): BuildingKind | null {
  if (islandId !== homeIslandId) {
    return isBuildingUnlocked(state, data, 'ironMine') ? 'ironMine' : null;
  }
  if (areFarmsFallingBehind(state, data)) {
    return 'farm';
  }
  const isShortOfStone = storedOnIsland(state, data, islandId, 'stone') < storedOnIsland(state, data, islandId, 'wood');
  return isShortOfStone && isBuildingUnlocked(state, data, 'quarry') ? 'quarry' : 'lumberCamp';
}

/** Empty posts with no hands coming: a cottage by the emptiest workplace. Hands coming: nothing to do. */
function adviceForEmptyPosts(state: GameState, data: GameData, figures: PopulationFigures): Advice | null {
  const [workplace] = workplacesWithEmptyPosts(state, data, figures.islandId);
  if (workplace === undefined) {
    return null;
  }
  const beyond = postsBeyondHands(figures);
  if (beyond <= 0) {
    return waiting('morePostsThanPeople', populationText.emptyPostsCovered(figures.emptyPosts), workplace.id);
  }
  const text = guidanceText.morePostsThanPeople(beyond, buildingName(state, data, workplace.id));
  return buildOrSaveUp(state, data, problem('morePostsThanPeople', text, cottageToStaff(state, data, workplace), workplace.id));
}

/** Trips longer than a full walk: a cottage by the workplace the longest trips lead to. */
function adviceForLongCommutes(state: GameState, data: GameData, figures: PopulationFigures): Advice | null {
  if (figures.typicalCommuteSeconds === null || figures.typicalCommuteSeconds <= longCommuteSeconds) {
    return null;
  }
  const workplace = workplaceWithLongestCommute(state, data, figures.islandId);
  if (workplace === null) {
    return null;
  }
  const text = populationText.longCommute(Math.round(figures.typicalCommuteSeconds), buildingName(state, data, workplace.id));
  return buildOrSaveUp(state, data, step('longCommute', text, cottageToStaff(state, data, workplace), workplace.id));
}

function workplaceWithLongestCommute(state: GameState, data: GameData, islandId: IslandId): Building | null {
  let longest: { readonly workplace: Building; readonly seconds: number } | null = null;
  for (const [workerId, seconds] of commuteSecondsOfWorkersOn(state, data, islandId)) {
    const workplaceId = state.workers[workerId]?.workplaceId;
    const workplace = workplaceId === null || workplaceId === undefined ? undefined : state.buildings[workplaceId];
    if (workplace !== undefined && (longest === null || seconds > longest.seconds)) {
      longest = { workplace, seconds };
    }
  }
  return longest?.workplace ?? null;
}
