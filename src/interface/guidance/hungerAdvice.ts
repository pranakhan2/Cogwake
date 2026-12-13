// Advice about food: a cottage nobody can feed, an island whose stores have
// run dry, and settlers held back because no spare bed has food in reach.
// Each names the building, so a tap brings the camera to it.

import type { GameData } from '../../game-data';
import { hasFoodInReach, isUnderConstruction, type Building, type GameState } from '../../simulation';
import { foodSourcesWithinWalk, isStorehouseSource } from '../queries/foodSupply';
import { buildingName } from '../queries/names';
import { guidanceText, populationText } from '../text';
import { buildOrSaveUp, problem, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviceWhenFoodRunsShort } from './farmingAdvice';
import { adviceToShipFoodTo, adviceToStockFoodAt } from './foodSupplyAdvice';
import { adviceToFreeHandsForTheFarm } from './farmHands';
import { buildingsOfKind, canGetFoodByCart, hasWorkersAssigned, homeIslandId, isHungryWithNoFoodInReach, storedOnIsland, storehousesOf, workingProducers } from './islandFacts';
import { adviceForProducer } from './producerAdvice';
import { adviceWhenCartsCannotKeepUp } from './storesAdvice';
import { isLinkedToStoresByTrain } from './trainFreight';

/** A cottage nobody can feed, or an island whose stores have run dry. Null when everyone can eat. */
export function adviceOnFood(state: GameState, data: GameData, islandId: string): Advice | null {
  const unreachable = buildingsOfKind(state, islandId, 'cottage').find((cottage) =>
    isHungryWithNoFoodInReach(state, data, cottage),
  );
  if (unreachable !== undefined) {
    return problem(
      'cottageOutOfReachOfFood',
      guidanceText.cottageOutOfReachOfFood(buildingName(state, data, unreachable.id)),
      { kind: 'demolish', buildingId: unreachable.id },
      unreachable.id,
    );
  }
  const someoneHungry = buildingsOfKind(state, islandId, 'cottage').some(
    (cottage) => (cottage.housing?.residentWorkerIds.length ?? 0) > 0 && cottage.housing?.residentsAreFed === false,
  );
  const isOutOfFood = storedOnIsland(state, data, islandId, 'food') < 1;
  if (!someoneHungry || !isOutOfFood || workingProducers(state, data, islandId, 'farm').length > 0) {
    return null;
  }
  if (islandId !== homeIslandId) {
    // Overseas there is no farmland to speak of: food comes by ship.
    return adviceToShipFoodTo(state, data, islandId);
  }
  const farm = buildingsOfKind(state, islandId, 'farm')[0];
  if (farm !== undefined) {
    return adviceForProducer(state, data, farm);
  }
  const storehouse = storehousesOf(state, data, islandId)[0];
  if (storehouse === undefined) {
    return null;
  }
  const action: BuildAction = {
    kind: 'build',
    buildingKind: 'farm',
    islandId,
    purpose: { kind: 'collectedBy', hubIds: [storehouse.id] },
  };
  return buildOrSaveUp(state, data, problem('storesOutOfFood', guidanceText.storesOutOfFood, action, null));
}

/**
 * Settlers are held back because no spare bed has food in reach: the food
 * fix for the island if its stores are bare; a farm for an empty store by
 * the spare beds; a wait while carts bring food to a pantry nothing is in
 * walking reach of; otherwise, for beds no food can reach at all, rebuild
 * the cottage nearer the stores (a full refund).
 */
export function adviceWhenSettlersCannotEat(state: GameState, data: GameData, islandId: string): Advice {
  // Mending a farm can lead back here (its staff are the settlers held back): say what is wrong instead of going round.
  if (isWorkingOutSettlers) {
    return waiting('settlersHeldBack', populationText.noFoodForNewcomers, null);
  }
  isWorkingOutSettlers = true;
  try {
    return adviceForHeldBackSettlers(state, data, islandId);
  } finally {
    isWorkingOutSettlers = false;
  }
}

let isWorkingOutSettlers = false;

function adviceForHeldBackSettlers(state: GameState, data: GameData, islandId: string): Advice {
  const foodFix = adviceOnFood(state, data, islandId) ?? adviceOnBareStores(state, data, islandId) ?? (islandId === homeIslandId ? (adviceWhenCartsCannotKeepUp(state, data) ?? adviceWhenFoodRunsShort(state, data)) : null);
  if (foodFix !== null) {
    return foodFix;
  }
  const residentCount = data.buildings.cottage.housing?.residentCount ?? 0;
  const hungryForSettlers = buildingsOfKind(state, islandId, 'cottage').filter(
    (cottage) =>
      !isUnderConstruction(cottage) &&
      (cottage.housing?.residentWorkerIds.length ?? residentCount) < residentCount &&
      !hasFoodInReach(state, data, cottage),
  );
  for (const cottage of hungryForSettlers) {
    const [emptyStore] = foodSourcesWithinWalk(state, data, cottage, 'evenIfUnfinished').filter((source) => isStorehouseSource(state, source));
    const farmFix = emptyStore === undefined ? null : adviceToStockFoodAt(state, data, emptyStore, populationText.emptyStoreByTheBeds(buildingName(state, data, emptyStore.id)));
    if (farmFix !== null) {
      return farmFix;
    }
  }
  // A platform feeds walkers only once trains bring food to it: a cottage with neither a storehouse nor such a platform in walking range is stranded.
  const isFedSomehow = (cottage: Building) =>
    foodSourcesWithinWalk(state, data, cottage, 'evenIfUnfinished').some(
      (source) => isStorehouseSource(state, source) || isLinkedToStoresByTrain(state, data, source.id),
    );
  const strandedCottage = hungryForSettlers.find((cottage) => !isFedSomehow(cottage) && !canGetFoodByCart(state, data, cottage));
  const byCart = hungryForSettlers.find((cottage) => !isFedSomehow(cottage));
  if (strandedCottage === undefined && byCart !== undefined) {
    // Nothing to walk to, but carts long-haul food to its pantry: wait for them.
    return waiting('foodComingByCart', populationText.foodComingByCart(buildingName(state, data, byCart.id)), byCart.id);
  }
  if (strandedCottage === undefined) {
    const byTrain = hungryForSettlers.find((cottage) => !foodSourcesWithinWalk(state, data, cottage).some((source) => isStorehouseSource(state, source)));
    return byTrain === undefined
      ? waiting('settlersHeldBack', populationText.noFoodForNewcomers, null)
      : waiting('foodComingByTrain', populationText.foodComingByTrain(buildingName(state, data, byTrain.id)), byTrain.id);
  }
  return problem(
    'settlersHeldBack',
    populationText.noFoodByTheBeds(buildingName(state, data, strandedCottage.id)),
    { kind: 'demolish', buildingId: strandedCottage.id },
    strandedCottage.id,
  );
}

/** The stores hold no food at all: a farm at home (or hands for one), food on the ship overseas. */
function adviceOnBareStores(state: GameState, data: GameData, islandId: string): Advice | null {
  if (storedOnIsland(state, data, islandId, 'food') >= 1) {
    return null;
  }
  if (islandId !== homeIslandId) {
    return adviceToShipFoodTo(state, data, islandId);
  }
  const farm = buildingsOfKind(state, islandId, 'farm').find((candidate) => adviceForProducer(state, data, candidate) !== null);
  if (farm !== undefined) {
    const fix = adviceForProducer(state, data, farm);
    // Staffing the farm waits on settlers, who wait on food: hands already on the island must take it up.
    const isWaitingOnItself = fix?.id === 'settlersHeldBack' && fix.action === null && !hasWorkersAssigned(farm);
    return (isWaitingOnItself ? adviceToFreeHandsForTheFarm(state, data, farm) : null) ?? fix;
  }
  const storehouse = storehousesOf(state, data, islandId)[0];
  if (storehouse === undefined || workingProducers(state, data, islandId, 'farm').length > 0) {
    return null;
  }
  const action: BuildAction = { kind: 'build', buildingKind: 'farm', islandId, purpose: { kind: 'collectedBy', hubIds: [storehouse.id] } };
  return buildOrSaveUp(state, data, problem('storesOutOfFood', guidanceText.storesOutOfFood, action, null));
}
