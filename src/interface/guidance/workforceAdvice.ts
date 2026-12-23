// Advice about the balance of people and posts behind the population
// figures: idle hands with no post in reach or none free, posts nobody
// fills, and trips to work longer than a full walk. Each comes with the
// same kind of one-tap step the goal card gives: a cottage or a workplace.

import type { BuildingKind, GameData } from '../../game-data';
import { commuteSecondsOfWorkersOn, isBuildingUnlocked, type Building, type GameState, type IslandId } from '../../simulation';
import { buildingName } from '../queries/names';
import { postsBeyondHands, workplacesWithEmptyPosts, type PopulationFigures } from '../queries/population';
import { guidanceText, populationText } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { areFarmsFallingBehind } from './farmingAdvice';
import { homeIslandId, mainStorehouseOf, mineKindFor, storedOnIsland } from './islandFacts';
import { cottageToStaff } from './producerAdvice';

/** Beyond a full walking range (about 20 seconds), a trip to work eats noticeably into the day. */
const longCommuteSeconds = 25;

/** Free posts nobody can reach: a cottage beside the workplace fills them. */
export function adviceForJoblessOutOfReach(state: GameState, data: GameData, islandId: IslandId, count: number): Advice | null {
  const [workplace] = workplacesWithEmptyPosts(state, data, islandId);
  if (count === 0 || workplace === undefined) {
    return null;
  }
  const text = populationText.nothingInReach(count, buildingName(state, data, workplace.id));
  return buildOrSaveUp(state, data, problem('nobodyWorksThere', text, cottageToStaff(state, data, workplace), workplace.id));
}

/** Every post taken: a new workplace by the stores puts the idle hands to use. */
export function adviceForMorePeopleThanPosts(state: GameState, data: GameData, islandId: IslandId, count: number): Advice | null {
  const storehouse = mainStorehouseOf(state, data, islandId);
  const kind = usefulWorkplaceFor(state, data, islandId);
  if (storehouse === null || kind === null) {
    return null;
  }
  const action: BuildAction = { kind: 'build', buildingKind: kind, islandId, purpose: { kind: 'collectedBy', hubIds: [storehouse.id] } };
  return buildOrSaveUp(state, data, step('morePeopleThanPosts', guidanceText.morePeopleThanPosts(count, data.buildings[kind].displayName), action));
}

/** A farm while the farms fall behind; else wood, which pays for nearly everything, or stone once the stores hold less of it; overseas, the mine the island is settled for. */
export function usefulWorkplaceFor(state: GameState, data: GameData, islandId: IslandId): BuildingKind | null {
  if (islandId !== homeIslandId) {
    const mine = mineKindFor(islandId);
    return mine !== null && isBuildingUnlocked(state, data, mine) ? mine : null;
  }
  if (areFarmsFallingBehind(state, data)) {
    return 'farm';
  }
  const isShortOfStone = storedOnIsland(state, data, islandId, 'stone') < storedOnIsland(state, data, islandId, 'wood');
  return isShortOfStone && isBuildingUnlocked(state, data, 'quarry') ? 'quarry' : 'lumberCamp';
}

/** Empty posts with no hands coming: a cottage by the emptiest workplace. Hands coming: nothing to do. */
export function adviceForEmptyPosts(state: GameState, data: GameData, figures: PopulationFigures): Advice | null {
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
export function adviceForLongCommutes(state: GameState, data: GameData, figures: PopulationFigures): Advice | null {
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
