// Enough farms for the mouths at home. One farm feeds several cottages, but
// as the island grows (and once a ship carries food overseas) a single farm
// falls behind: the pantries empty one by one and newcomers stop coming.
// When food is running short and the farms together grow less than the
// island eats with plenty to spare, another farm near the depot catches up.

import type { GameData } from '../../game-data';
import { isUnderConstruction, seaRoutesUsingHarbour, type GameState } from '../../simulation';
import { guidanceText } from '../text';
import { buildOrSaveUp, problem, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { buildingsOfKind, homeIslandId, homesOn, mainStorehouseOf, storehousesOf, foodStoredOn } from './islandFacts';

/**
 * Farms should grow twice what the island eats: farmhands walk to work,
 * fields wait for carts, and the pantries along the way fill up first.
 */
const foodToSpareFactor = 2;
/** Below this much food per cottage in store, the island is living hand to mouth. */
const lowFoodPerCottage = 4;

/** Another farm when the home island's food runs short and its farms cannot keep up; null otherwise. */
export function adviceWhenFoodRunsShort(state: GameState, data: GameData): Advice | null {
  const farms = buildingsOfKind(state, homeIslandId, 'farm');
  const cottages = homesOn(state, homeIslandId);
  const depot = mainStorehouseOf(state, data, homeIslandId);
  const isRunningShort =
    foodStoredOn(state, data, homeIslandId) < lowFoodPerCottage * cottages.length ||
    cottages.some((cottage) => (cottage.housing?.residentWorkerIds.length ?? 0) > 0 && cottage.housing?.residentsAreFed === false);
  const isFarmOnItsWay = farms.some((farm) => isUnderConstruction(farm) || farm.assignedWorkerIds.length === 0);
  if (depot === null || !isRunningShort || isFarmOnItsWay || !areFarmsFallingBehind(state, data)) {
    return null;
  }
  const action: BuildAction = { kind: 'build', buildingKind: 'farm', islandId: homeIslandId, purpose: { kind: 'collectedBy', hubIds: [depot.id] } };
  return buildOrSaveUp(state, data, problem('foodRunningShort', guidanceText.foodRunningShort, action, null));
}

/** True when the home farms together grow less than the island eats, with plenty to spare. */
export function areFarmsFallingBehind(state: GameState, data: GameData): boolean {
  return farmFoodPerMinute(data) * buildingsOfKind(state, homeIslandId, 'farm').length < foodWantedPerMinute(state, data);
}

function farmFoodPerMinute(data: GameData): number {
  const production = data.buildings.farm.production;
  return production === null ? 0 : ((production.outputs.food ?? 0) * 60) / production.cycleSeconds;
}

/** What everyone at home eats, plus a cottage's worth for each ship or airship carrying food away, with plenty to spare. */
function foodWantedPerMinute(state: GameState, data: GameData): number {
  const eatenPerCottage = data.buildings.cottage.housing?.foodEatenPerMinute ?? 0;
  const eatenAtHome = homesOn(state, homeIslandId).reduce((total, home) => total + (data.buildings[home.kind].housing?.foodEatenPerMinute ?? 0), 0);
  const shipCount = storehousesOf(state, data, homeIslandId).flatMap((store) => seaRoutesUsingHarbour(state, store.id)).length;
  return (eatenAtHome + shipCount * shipFoodInCottages * eatenPerCottage) * foodToSpareFactor;
}

/** A ship feeding an overseas island carries off about as much food as this many cottages eat. */
const shipFoodInCottages = 4;
