// Unloading a train at a stop (GAME_DESIGN section 8). See stopService for
// what a stop's receiving place and storehouse access are.
//
// On arrival every load bound for this stop goes into the stop's receiving
// place as far as it has room. Whatever does not fit stays aboard and is put
// down on a later call. Then, at a stop with storehouse access, goods waiting
// on the platform are carried across into the storehouses as far as they have
// room (local delivery leaves output on a platform when the storehouses do
// not reach the producer, and leaves this step to trains).

import type { GameData, ResourceKind } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { storeInBuilding, takeFromBuilding } from '../economy/buildingStorage';
import { recordDeliveryToStorehouse } from '../economy/deliveryStatistics';
import { amountOf, positiveEntriesOf } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { hasStorehouseAccess, receivingPlaceOf } from './stopService';
import type { Train } from './transportState';

/** Amounts smaller than this are rounding left-overs, not goods. */
const negligibleAmount = 1e-9;

export function unloadCargoAt(state: GameState, data: GameData, train: Train, station: Building): void {
  for (const load of train.cargo.filter((cargoLoad) => cargoLoad.destinationStationId === station.id)) {
    const delivered = putDownAtStop(state, data, station, load.resource, load.amount);
    load.amount -= delivered;
    state.statistics.cargoUnitsDeliveredByTrain += delivered;
  }
  train.cargo = train.cargo.filter((load) => load.amount > negligibleAmount);
}

export function movePlatformGoodsIntoStorehouses(state: GameState, data: GameData, station: Building): void {
  if (!hasStorehouseAccess(state, data, station)) {
    return;
  }
  for (const [resource, quantity] of positiveEntriesOf(station.storage)) {
    const stored = putDownAtStop(state, data, station, resource, quantity);
    takeFromBuilding(station, resource, stored);
  }
}

/** Puts goods into the stop's receiving place and returns how much fitted. */
function putDownAtStop(
  state: GameState,
  data: GameData,
  station: Building,
  resource: ResourceKind,
  amount: number,
): number {
  let stillToPutDown = amount;
  for (const place of receivingPlaceOf(state, data, station)) {
    const leftOver = amountOf(storeInBuilding(place, { [resource]: stillToPutDown }, data), resource);
    const stored = stillToPutDown - leftOver;
    if (data.buildings[place.kind].isStorehouse) {
      recordDeliveryToStorehouse(state, resource, stored);
    }
    stillToPutDown = leftOver;
  }
  return amount - stillToPutDown;
}
