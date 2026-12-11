// Food for the iron island comes by ship, and a ship can only carry what the
// harbour it sails from holds. When that harbour has no food to send and none
// is in the hold, waiting for the ship would be waiting forever: the advice
// is a farm the sending harbour collects from, or the fix for the one it has.

import type { GameData } from '../../game-data';
import { seaRoutesUsingHarbour, type Building, type GameState, type IslandId } from '../../simulation';
import { buildingsWithinCatchmentOf } from '../queries/catchment';
import { guidanceText } from '../text';
import { buildOrSaveUp, problem, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { storehousesOf } from './islandFacts';
import { adviceForProducer } from './producerAdvice';
import { adviceToShipIn } from './shippingAdvice';

/** Food for an overseas island: load it, wait for it, or give the sending harbour some to send. */
export function adviceToShipFoodTo(state: GameState, data: GameData, islandId: IslandId): Advice {
  const shipping = adviceToShipIn(state, data, islandId, 'food', {
    toLoad: guidanceText.shipFoodOverseas,
    onItsWay: guidanceText.foodOnTheShip,
  });
  if (shipping.id !== 'shipBringsSupplies') {
    return shipping;
  }
  const sendingHarbour = harbourSendingTo(state, data, islandId);
  if (sendingHarbour === null || (sendingHarbour.storage.food ?? 0) >= 1 || isFoodInAHoldFor(state, sendingHarbour)) {
    return shipping;
  }
  const farm = buildingsWithinCatchmentOf(state, data, sendingHarbour).find((building) => building.kind === 'farm');
  if (farm !== undefined) {
    return adviceForProducer(state, data, farm) ?? shipping;
  }
  const action: BuildAction = {
    kind: 'build',
    buildingKind: 'farm',
    islandId: sendingHarbour.islandId,
    purpose: { kind: 'collectedBy', serverIds: [sendingHarbour.id] },
  };
  return buildOrSaveUp(state, data, problem('noFoodToShip', guidanceText.noFoodToShip, action, sendingHarbour.id));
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
