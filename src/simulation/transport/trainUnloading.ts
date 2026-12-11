// Unloading a train at a stop (GAME_DESIGN section 8). See stopService for
// what a stop's receiving place and storehouse access are.
//
// On arrival every load bound for this stop goes into the stop's receiving
// place as far as it has room. Whatever does not fit stays aboard and is put
// down on a later call. Then, at a stop with storehouse access, goods waiting
// on the platform are carried across into the storehouses as far as they have
// room (local delivery leaves output on a platform when the storehouses do
// not reach the producer, and leaves this step to trains).
//
// A stop whose reach takes in a harbour and other storehouses (a depot next
// door, say) also has the goods the harbour's ship loads carried across into
// the harbour, up to one hold load each. Trains put goods down in the nearest
// storehouse, and the ship loads only from its harbour, so without this a
// harbour beside the depot would stay empty however full the depot was.

import type { GameData, ResourceKind } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { freeSpaceFor, storeInBuilding, takeFromBuilding } from '../economy/buildingStorage';
import { recordDeliveryToStorehouse } from '../economy/deliveryStatistics';
import { amountOf, positiveEntriesOf } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { hasStorehouseAccess, receivingPlaceOf, storehousesServedBy } from './stopService';
import { resourcesShippedFrom } from './transportQueries';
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

export function stockHarboursForTheirShips(state: GameState, data: GameData, station: Building): void {
  const storehouses = storehousesServedBy(state, data, station);
  for (const harbour of storehouses.filter((storehouse) => storehouse.kind === 'harbour')) {
    for (const resource of resourcesShippedFrom(state, harbour.id)) {
      const suppliers = storehouses.filter(
        (storehouse) => storehouse.id !== harbour.id && !resourcesShippedFrom(state, storehouse.id).includes(resource),
      );
      carryAcross(data, suppliers, harbour, resource);
    }
  }
}

/** Tops the harbour up to one hold load of `resource` from the suppliers, nearest first. */
function carryAcross(data: GameData, suppliers: readonly Building[], harbour: Building, resource: ResourceKind): void {
  const holdLoad = data.vehicles.steamship.cargoCapacityUnits;
  let wanted = Math.min(holdLoad - amountOf(harbour.storage, resource), freeSpaceFor(harbour, resource, data));
  for (const supplier of suppliers) {
    if (wanted <= 0) {
      return;
    }
    const carried = takeFromBuilding(supplier, resource, wanted);
    storeInBuilding(harbour, { [resource]: carried }, data);
    wanted -= carried;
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
