// Loading and unloading a train's cargo at a stop (GAME_DESIGN section 8).
// See stopService for what a stop's receiving place, storehouse access and
// consumer target are.
//
// Unloading, on arrival: every load bound for this stop goes into the stop's
// receiving place as far as it has room. Whatever does not fit stays aboard
// and is put down on a later call. Then, at a stop with storehouse access,
// goods waiting on the platform are carried across into the storehouses as
// far as they have room (local delivery leaves output on a platform when the
// storehouses do not reach the producer, and leaves this step to trains).
//
// Loading, just before departure, only for stops the train will reach before
// it turns back (stops ahead), nearest stop first, up to the train's capacity:
// 1. Consumer supplies: for each stop ahead whose stock of a resource is below
//    its consumer target (counting goods already aboard for it), carry the
//    difference, as far as its receiving place has room. Taken first from
//    this stop's platform, then from its storehouses.
// 2. Producer output: whatever is left on this platform goes to the stops
//    ahead with storehouse access, nearest first, as far as their storehouses
//    have room.
// This stop always keeps the stock its own consumers are due (its consumer
// target) in its receiving place, so nothing it was sent is carried off again.

import type { GameData, ResourceKind } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { storeInBuilding, takeFromBuilding } from '../economy/buildingStorage';
import { recordDeliveryToStorehouse } from '../economy/deliveryStatistics';
import { amountOf, positiveEntriesOf } from '../economy/resourceAmounts';
import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import {
  consumerTargetAtStop,
  hasStorehouseAccess,
  receivingPlaceOf,
  roomAtStop,
  stockAtStop,
  storehousesServedBy,
} from './stopService';
import { stopIndicesAhead } from './trainRoute';
import type { CargoLoad, Train, TrainLine } from './transportState';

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

export function loadCargoAt(state: GameState, data: GameData, line: TrainLine, stopIndex: number): void {
  const station = stationAtStop(state, line, stopIndex);
  if (station === null) {
    return;
  }
  const stopsAhead = stopIndicesAhead(line, stopIndex, line.train.travelDirection)
    .map((index) => stationAtStop(state, line, index))
    .filter((stop): stop is Building => stop !== null);
  for (const destination of stopsAhead) {
    loadConsumerSupplies(state, data, line.train, station, destination);
  }
  for (const destination of stopsAhead.filter((stop) => hasStorehouseAccess(state, data, stop))) {
    loadProducerOutput(state, data, line.train, station, destination);
  }
}

function loadConsumerSupplies(
  state: GameState,
  data: GameData,
  train: Train,
  origin: Building,
  destination: Building,
): void {
  for (const resource of data.resourceKinds) {
    const shortOfTarget =
      consumerTargetAtStop(state, data, destination, resource) -
      stockAtStop(state, data, destination, resource) -
      amountAboardFor(train, destination.id, resource);
    const wanted = Math.min(
      shortOfTarget,
      roomAheadFor(state, data, train, destination, resource),
      spareCapacityOf(train, data),
    );
    if (wanted <= negligibleAmount) {
      continue;
    }
    const fromPlatform = Math.min(wanted, platformSurplus(state, data, origin, resource));
    const loadedFromPlatform = loadFrom(train, [origin], destination, resource, fromPlatform);
    const fromStorehouses = Math.min(wanted - loadedFromPlatform, storehouseSurplus(state, data, origin, resource));
    loadFrom(train, storehousesServedBy(state, data, origin), destination, resource, fromStorehouses);
  }
}

function loadProducerOutput(
  state: GameState,
  data: GameData,
  train: Train,
  origin: Building,
  destination: Building,
): void {
  for (const resource of data.resourceKinds) {
    const loadable = Math.min(
      platformSurplus(state, data, origin, resource),
      roomAheadFor(state, data, train, destination, resource),
      spareCapacityOf(train, data),
    );
    loadFrom(train, [origin], destination, resource, loadable);
  }
}

/** Platform goods free to leave: all of them at a stop with storehouse access, else all beyond the consumer target. */
function platformSurplus(state: GameState, data: GameData, station: Building, resource: ResourceKind): number {
  const onPlatform = amountOf(station.storage, resource);
  if (hasStorehouseAccess(state, data, station)) {
    return onPlatform;
  }
  return Math.max(0, onPlatform - consumerTargetAtStop(state, data, station, resource));
}

/** Storehouse goods free to leave: all beyond what the stop's own consumers are due. */
function storehouseSurplus(state: GameState, data: GameData, station: Building, resource: ResourceKind): number {
  const inStorehouses = storehousesServedBy(state, data, station).reduce(
    (total, storehouse) => total + amountOf(storehouse.storage, resource),
    0,
  );
  return Math.max(0, inStorehouses - consumerTargetAtStop(state, data, station, resource));
}

/** Takes up to `amount` from the sources in order, puts it aboard for `destination`, and returns how much was loaded. */
function loadFrom(
  train: Train,
  sources: readonly Building[],
  destination: Building,
  resource: ResourceKind,
  amount: number,
): number {
  let stillToLoad = Math.max(0, amount);
  for (const source of sources) {
    if (stillToLoad <= negligibleAmount) {
      break;
    }
    stillToLoad -= takeFromBuilding(source, resource, stillToLoad);
  }
  const loaded = Math.max(0, amount) - stillToLoad;
  if (loaded > negligibleAmount) {
    addToCargo(train, destination.id, resource, loaded);
  }
  return loaded;
}

function addToCargo(train: Train, destinationStationId: BuildingId, resource: ResourceKind, amount: number): void {
  const existing = train.cargo.find(
    (load) => load.resource === resource && load.destinationStationId === destinationStationId,
  );
  if (existing !== undefined) {
    existing.amount += amount;
  } else {
    const load: CargoLoad = { resource, amount, destinationStationId };
    train.cargo.push(load);
  }
}

/** Room left at the destination once the goods already aboard for it are put down. */
function roomAheadFor(
  state: GameState,
  data: GameData,
  train: Train,
  destination: Building,
  resource: ResourceKind,
): number {
  return roomAtStop(state, data, destination, resource) - amountAboardFor(train, destination.id, resource);
}

function amountAboardFor(train: Train, destinationStationId: BuildingId, resource: ResourceKind): number {
  return train.cargo
    .filter((load) => load.resource === resource && load.destinationStationId === destinationStationId)
    .reduce((total, load) => total + load.amount, 0);
}

export function cargoAboardUnits(train: Train): number {
  return train.cargo.reduce((total, load) => total + load.amount, 0);
}

function spareCapacityOf(train: Train, data: GameData): number {
  return Math.max(0, data.vehicles.train.cargoCapacityUnits - cargoAboardUnits(train));
}

function stationAtStop(state: GameState, line: TrainLine, stopIndex: number): Building | null {
  const stationId = line.stopStationIds[stopIndex];
  return stationId === undefined ? null : (state.buildings[stationId] ?? null);
}
