// The buildings and stations carts work between, as the cart rules see
// them. Integration builds one CartPlace per building (and per railway
// station) each tick from the GameState, passing each building's own
// storage object, so goods carts pick up and put down change the building
// directly.
//
// - storehouse: a depot or harbour; keeps carts. A harbour also `wants` the
//   goods its ship loads there (a hold load each).
// - station: a railway station's platform; keeps carts. It `wants` what the
//   train cargo rules want waiting there for trains to load.
// - workplace: a producer; `offers` its outputs and `wants` its inputs.
// - other: anything else that stands on a tile (cottages, construction
//   sites); carts go round it.

import type { ResourceAmounts, ResourceKind } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';

export type CartPlaceRole = 'storehouse' | 'station' | 'workplace' | 'other';

export interface CartPlace {
  readonly id: string;
  readonly islandId: IslandId;
  readonly tile: TileCoordinate;
  readonly role: CartPlaceRole;
  /** The goods held here; carts change this object in place. */
  readonly storage: ResourceAmounts;
  readonly capacityPerResource: number;
  /** Goods made here for carts to take away. */
  readonly offers: readonly ResourceKind[];
  /** Goods to keep in stock here, and how much of each. */
  readonly wants: ResourceAmounts;
  /** Stations: true when a train calls to carry goods on. Producer output waits only at such a station. */
  readonly hasTrainService: boolean;
  /**
   * Goods only a long haul brings, and only once none is left or on its way:
   * a cottage's pantry, which its residents otherwise fill on foot (see
   * longHaul). Missing for every other place.
   */
  readonly longHaulWants?: ResourceAmounts;
  /** Producers: true while work stands still for want of something it is made from. */
  readonly isOutOfInputs?: boolean;
}

export function isHub(place: CartPlace): boolean {
  return place.role === 'storehouse' || place.role === 'station';
}

export function stockOf(place: CartPlace, resource: ResourceKind): number {
  return place.storage[resource] ?? 0;
}

export function freeSpaceAt(place: CartPlace, resource: ResourceKind): number {
  return Math.max(0, place.capacityPerResource - stockOf(place, resource));
}

export function wantOf(place: CartPlace, resource: ResourceKind): number {
  return place.wants[resource] ?? 0;
}

/** Takes up to `quantity` and returns what was taken. */
export function takeFrom(place: CartPlace, resource: ResourceKind, quantity: number): number {
  const taken = Math.max(0, Math.min(quantity, stockOf(place, resource)));
  place.storage[resource] = stockOf(place, resource) - taken;
  return taken;
}

/** Puts down as much of `quantity` as there is room for and returns what was put down. */
export function putInto(place: CartPlace, resource: ResourceKind, quantity: number): number {
  const stored = Math.max(0, Math.min(quantity, freeSpaceAt(place, resource)));
  place.storage[resource] = stockOf(place, resource) + stored;
  return stored;
}
