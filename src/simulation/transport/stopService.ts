// What a train stop offers and needs, judged by the buildings around it.
//
// - A stop has storehouse access when a depot or harbour lies in the
//   station's catchment.
// - A stop's receiving place is where trains put goods down there: straight
//   into its storehouses when it has storehouse access (so goods reach island
//   storage at once and never wait on a platform to be carried off again),
//   otherwise onto the station's platform (its storage), from which local
//   delivery and the food system supply the consumers around it.
// - A stop serves the consumers of a resource that the station supplies:
//   producers whose recipe takes the resource, in the catchment; harbours in
//   the catchment whose ship loads the resource there (a ship loads only from
//   its harbour, so the railway must bring the goods its manifest names);
//   and, for food, cottages within walking range (the reach of the food system).
// - A stop's consumer target for a resource is one full storage load for each
//   consumer it serves (one hold load for a harbour), kept in stock at its
//   receiving place. Trains bring
//   goods only while the stock is below the target, and a stop never sends
//   away the stock its own consumers are due, so goods cannot shuttle back
//   and forth between stops.

import type { GameData, ResourceKind } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { freeSpaceFor } from '../economy/buildingStorage';
import { isComplete } from '../economy/constructionSites';
import { amountOf } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { chebyshevDistanceTiles } from '../world/tileMap';
import { resourcesShippedFrom } from './transportQueries';

/** Depots and harbours in the station's catchment, nearest first. */
export function storehousesServedBy(state: GameState, data: GameData, station: Building): Building[] {
  return buildingsAround(state, station, catchmentRadiusOf(data, station)).filter(
    (building) => data.buildings[building.kind].isStorehouse,
  );
}

export function hasStorehouseAccess(state: GameState, data: GameData, station: Building): boolean {
  return storehousesServedBy(state, data, station).length > 0;
}

/** Where a train puts goods down at this stop: its storehouses, or else the platform. */
export function receivingPlaceOf(state: GameState, data: GameData, station: Building): Building[] {
  const storehouses = storehousesServedBy(state, data, station);
  return storehouses.length > 0 ? storehouses : [station];
}

/** Buildings around the stop that use up `resource` or ship it overseas. */
export function consumersServedBy(
  state: GameState,
  data: GameData,
  station: Building,
  resource: ResourceKind,
): Building[] {
  const inCatchment = buildingsAround(state, station, catchmentRadiusOf(data, station));
  const producersTakingIt = inCatchment.filter(
    (building) => amountOf(data.buildings[building.kind].production?.inputs ?? {}, resource) > 0,
  );
  const harboursShippingIt = inCatchment.filter(
    (building) => building.kind === 'harbour' && resourcesShippedFrom(state, building.id).includes(resource),
  );
  if (resource !== 'food') {
    return [...producersTakingIt, ...harboursShippingIt];
  }
  const cottages = buildingsAround(state, station, data.workers.walkingRangeTiles).filter(
    (building) => building.housing !== null,
  );
  return [...producersTakingIt, ...harboursShippingIt, ...cottages];
}

/** How much of a resource a consumer wants kept in stock for it: a storage load, or a ship's hold load. */
function stockWantedBy(data: GameData, consumer: Building): number {
  return consumer.kind === 'harbour'
    ? data.vehicles.steamship.cargoCapacityUnits
    : data.buildings[consumer.kind].storageCapacityPerResource;
}

/** How much of `resource` the stop's receiving place holds. */
export function stockAtStop(state: GameState, data: GameData, station: Building, resource: ResourceKind): number {
  return receivingPlaceOf(state, data, station).reduce((total, place) => total + amountOf(place.storage, resource), 0);
}

/** How much more of `resource` the stop's receiving place can take. */
export function roomAtStop(state: GameState, data: GameData, station: Building, resource: ResourceKind): number {
  return receivingPlaceOf(state, data, station).reduce(
    (total, place) => total + freeSpaceFor(place, resource, data),
    0,
  );
}

/** One full load of `resource` per consumer served, at most what the receiving place can hold. */
export function consumerTargetAtStop(
  state: GameState,
  data: GameData,
  station: Building,
  resource: ResourceKind,
): number {
  const wanted = consumersServedBy(state, data, station, resource).reduce(
    (total, consumer) => total + stockWantedBy(data, consumer),
    0,
  );
  const receivingCapacity = receivingPlaceOf(state, data, station).reduce(
    (total, place) => total + data.buildings[place.kind].storageCapacityPerResource,
    0,
  );
  return Math.min(wanted, receivingCapacity);
}

/**
 * Complete buildings on the station's island within `radiusTiles`, the
 * station itself excluded, nearest first. Construction sites neither store
 * nor consume anything.
 */
function buildingsAround(state: GameState, station: Building, radiusTiles: number): Building[] {
  return Object.values(state.buildings)
    .filter(
      (building) =>
        building.id !== station.id &&
        isComplete(building) &&
        building.islandId === station.islandId &&
        chebyshevDistanceTiles(building.tile, station.tile) <= radiusTiles,
    )
    .sort(
      (first, second) =>
        chebyshevDistanceTiles(first.tile, station.tile) - chebyshevDistanceTiles(second.tile, station.tile),
    );
}

function catchmentRadiusOf(data: GameData, station: Building): number {
  return data.buildings[station.kind].catchmentRadiusTiles ?? 0;
}
