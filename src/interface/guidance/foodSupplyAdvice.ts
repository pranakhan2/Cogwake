// Food that has to reach a particular store: the harbour a ship carries food
// from, or the store a cottage's residents walk to. A ship can only carry
// what its harbour holds, and newcomers only settle where the store in reach
// has food, so when that store is empty waiting would be waiting forever.
// The advice is a farm: one the store itself collects from where the soil
// allows, otherwise one the island's main store collects from (trains and the
// harbour's own pull, or a long haul, carry food on from there). One farm at a time: a farm
// still being built, unstaffed or uncollected is seen to first, and while the
// island holds a shipload of food there is nothing to build.

import type { GameData } from '../../game-data';
import { nearestStorehouseByCart, seaRoutesUsingHarbour, type Building, type GameState, type IslandId } from '../../simulation';
import { guidanceText } from '../text';
import { buildOrSaveUp, problem, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { buildingsOfKind, mainStorehouseOf, storedOnIsland, storehousesOf, theIslandWords } from './islandFacts';
import { adviceForProducer } from './producerAdvice';
import { adviceToShipIn } from './shippingAdvice';
import { suggestedSites } from './siteSuggestions';

/** Food for an overseas island: load it, wait for it, or give the sending harbour some to send. */
export function adviceToShipFoodTo(state: GameState, data: GameData, islandId: IslandId): Advice {
  const shipping = adviceToShipIn(state, data, islandId, 'food', {
    toLoad: guidanceText.shipFoodOverseas(theIslandWords(state, islandId)),
    onItsWay: guidanceText.foodOnTheShip(theIslandWords(state, islandId)),
  });
  if (shipping.id !== 'shipBringsSupplies') {
    return shipping;
  }
  const sendingHarbour = harbourSendingTo(state, data, islandId);
  if (sendingHarbour === null || (sendingHarbour.storage.food ?? 0) >= 1 || isFoodInAHoldFor(state, sendingHarbour)) {
    return shipping;
  }
  // Food in the island's stores reaches the harbour by cart, however far (a long haul if need be).
  if (storedOnIsland(state, data, sendingHarbour.islandId, 'food') >= 1 && nearestStorehouseByCart(state, data, sendingHarbour.id) !== null) {
    return shipping;
  }
  return adviceToStockFoodAt(state, data, sendingHarbour, guidanceText.noFoodToShip) ?? shipping;
}

/**
 * A farm so `store` gets food, or what an existing farm needs first; null
 * when the island already holds plenty of food and it only has to travel.
 */
export function adviceToStockFoodAt(state: GameState, data: GameData, store: Building, text: string): Advice | null {
  const islandId = store.islandId;
  if (isWeighingFarms) {
    return null;
  }
  const farmFix = whatAFarmNeedsFirst(state, data, islandId);
  if (farmFix !== null) {
    return farmFix;
  }
  if (storedOnIsland(state, data, islandId, 'food') >= data.vehicles.steamship.cargoCapacityUnits) {
    return null;
  }
  const collector = hasRoomForAFarmBy(state, data, store) ? store : mainStorehouseOf(state, data, islandId);
  if (collector === null) {
    return null;
  }
  const action: BuildAction = { kind: 'build', buildingKind: 'farm', islandId, purpose: { kind: 'collectedBy', hubIds: [collector.id] } };
  const advice = buildOrSaveUp(state, data, problem('noFoodToShip', text, action, store.id));
  // Nowhere left with soil to till (all worked bare or built over): nothing to build until it grows back.
  const farmHasNoSite = advice.action?.kind === 'build' && suggestedSites(state, data, advice.action).length === 0;
  return farmHasNoSite ? null : advice;
}

/**
 * Set while a farm's own advice is being worked out. A farm short of hands
 * asks why settlers are not coming, which can lead straight back here; the
 * inner question then answers "nothing more to add" instead of going round.
 */
let isWeighingFarms = false;

function whatAFarmNeedsFirst(state: GameState, data: GameData, islandId: IslandId): Advice | null {
  isWeighingFarms = true;
  try {
    for (const farm of buildingsOfKind(state, islandId, 'farm')) {
      const fix = adviceForProducer(state, data, farm);
      if (fix !== null) {
        return fix;
      }
    }
    return null;
  } finally {
    isWeighingFarms = false;
  }
}

function hasRoomForAFarmBy(state: GameState, data: GameData, store: Building): boolean {
  const action: BuildAction = {
    kind: 'build',
    buildingKind: 'farm',
    islandId: store.islandId,
    purpose: { kind: 'collectedBy', hubIds: [store.id] },
  };
  return suggestedSites(state, data, action).length > 0;
}

/** The harbour at the other end of the island's first sea route, or null without one. */
function harbourSendingTo(state: GameState, data: GameData, islandId: IslandId): Building | null {
  const harbour = storehousesOf(state, data, islandId).find((storehouse) => storehouse.kind === 'harbour');
  const route = harbour === undefined ? undefined : seaRoutesUsingHarbour(state, harbour.id)[0];
  if (route === undefined || harbour === undefined) {
    return null;
  }
  const otherEndId = route.originHarbourId === harbour.id ? route.destinationHarbourId : route.originHarbourId;
  return state.buildings[otherEndId] ?? null;
}

function isFoodInAHoldFor(state: GameState, sendingHarbour: Building): boolean {
  return seaRoutesUsingHarbour(state, sendingHarbour.id).some((route) => (route.ship.cargo.food ?? 0) >= 1);
}
