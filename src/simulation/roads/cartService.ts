// Who serves whom. A building is served by a storehouse or station only if
// that hub's carts reach it within the cart range (one way, in seconds).
//
// - Producer output is fetched by the quickest storehouse in range that has
//   room for it, else the quickest station in range that a train calls at
//   and that has room; never anywhere else, so goods never pile up where no
//   train or store will take them.
// - A consumer's wants come from the quickest hub in range with goods to
//   spare: a storehouse's stock (a harbour's ship goods excepted), or a
//   station's platform beyond what trains want waiting there.
// - A station's platform goods beyond what trains and the consumers it
//   serves want go to the quickest storehouse in range with room.
// Ties go to the storehouse, then the lower id, so choices are stable.

import type { ResourceKind } from '../../game-data';
import { freeSpaceAt, stockOf, wantOf, type CartPlace } from './cartPlaces';
import type { CartView } from './cartReach';
import type { CartFleet } from './cartState';

export interface HubInReach {
  readonly hub: CartPlace;
  readonly tripSeconds: number;
}

/** Hubs whose carts reach the place within range, quickest first. */
export function hubsInReach(view: CartView, place: CartPlace): HubInReach[] {
  return view.hubs
    .filter((hub) => hub.id !== place.id && hub.islandId === place.islandId)
    .map((hub) => ({ hub, tripSeconds: view.tripSeconds(hub, place) }))
    .filter((entry): entry is HubInReach => entry.tripSeconds !== null)
    .sort(byTripThenStorehouseThenId);
}

function byTripThenStorehouseThenId(first: HubInReach, second: HubInReach): number {
  const storehouseFirst = (entry: HubInReach) => (entry.hub.role === 'storehouse' ? 0 : 1);
  return (
    first.tripSeconds - second.tripSeconds ||
    storehouseFirst(first) - storehouseFirst(second) ||
    (first.hub.id < second.hub.id ? -1 : first.hub.id > second.hub.id ? 1 : 0)
  );
}

/** Goods already promised to carts that have not picked them up yet. */
export function promisedFrom(fleet: CartFleet, placeId: string, resource: ResourceKind): number {
  return Object.values(fleet.carts).reduce(
    (total, cart) => total + (cart.job !== null && cart.load === null && cart.job.pickupPlaceId === placeId && cart.job.resource === resource ? cart.job.amount : 0),
    0,
  );
}

/** Goods on their way to a place, aboard or about to be picked up. */
export function comingTo(fleet: CartFleet, placeId: string, resource: ResourceKind): number {
  return Object.values(fleet.carts).reduce((total, cart) => {
    const job = cart.job;
    if (job === null || job.dropoffPlaceId !== placeId || job.resource !== resource) {
      return total;
    }
    return total + (cart.load === null ? job.amount : cart.load.amount);
  }, 0);
}

export function roomFor(fleet: CartFleet, place: CartPlace, resource: ResourceKind): number {
  return Math.max(0, freeSpaceAt(place, resource) - comingTo(fleet, place.id, resource));
}

/**
 * Goods a hub can give carts beyond what it keeps: a station keeps what
 * trains want waiting; a harbour keeps a hold load of each good its ships
 * load. Anything more is spare, like any storehouse's stock.
 */
export function spareAt(fleet: CartFleet, hub: CartPlace, resource: ResourceKind): number {
  const kept = wantOf(hub, resource);
  return Math.max(0, stockOf(hub, resource) - kept - promisedFrom(fleet, hub.id, resource));
}

export function fetchingHub(view: CartView, fleet: CartFleet, producer: CartPlace, resource: ResourceKind): HubInReach | null {
  const inReach = hubsInReach(view, producer).filter((entry) => roomFor(fleet, entry.hub, resource) > 0);
  return (
    inReach.find((entry) => entry.hub.role === 'storehouse') ??
    inReach.find((entry) => entry.hub.role === 'station' && entry.hub.hasTrainService) ??
    null
  );
}

export function supplyingHub(view: CartView, fleet: CartFleet, consumer: CartPlace, resource: ResourceKind): HubInReach | null {
  return hubsInReach(view, consumer).find((entry) => spareForConsumersAt(fleet, entry.hub, resource) > 0) ?? null;
}

/**
 * Goods a hub's carts may take to a consumer in their reach. A station's
 * platform goods all count: what it keeps waiting for trains is meant for
 * consumers somewhere, and one in reach is served first. A harbour still
 * keeps a hold load for its ships.
 */
export function spareForConsumersAt(fleet: CartFleet, hub: CartPlace, resource: ResourceKind): number {
  return hub.role === 'station' ? Math.max(0, stockOf(hub, resource) - promisedFrom(fleet, hub.id, resource)) : spareAt(fleet, hub, resource);
}

/** What still needs bringing to a consumer: its want, less stock and goods on the way, within its room. */
export function stillWanted(fleet: CartFleet, consumer: CartPlace, resource: ResourceKind): number {
  const wanted = wantOf(consumer, resource) - stockOf(consumer, resource) - comingTo(fleet, consumer.id, resource);
  return Math.max(0, Math.min(wanted, roomFor(fleet, consumer, resource)));
}

/**
 * The goods a place wants, the one it is shortest of (for its want) first, so
 * a good that keeps arriving never crowds out another the place also needs.
 * Ties go in name order, so the choice is stable.
 */
export function shortestFirst(fleet: CartFleet, place: CartPlace): ResourceKind[] {
  const filledShare = (resource: ResourceKind) => (stockOf(place, resource) + comingTo(fleet, place.id, resource)) / Math.max(wantOf(place, resource), 1);
  const wanted = (Object.keys(place.wants) as ResourceKind[]).filter((resource) => wantOf(place, resource) > 0).sort();
  return wanted.sort((first, second) => filledShare(first) - filledShare(second));
}

/**
 * True when a producer has stopped and nobody in reach has what it lacks,
 * nor is any on its way: what it has made will not grow into a full load, so
 * it is worth fetching as it is.
 */
export function willMakeNoMore(view: CartView, fleet: CartFleet, producer: CartPlace): boolean {
  if (producer.isOutOfInputs !== true) {
    return false;
  }
  const wanted = Object.keys(producer.wants) as ResourceKind[];
  return wanted.every((resource) => comingTo(fleet, producer.id, resource) === 0) && wanted.some((resource) => supplyingHub(view, fleet, producer, resource) === null);
}

/** Platform goods at a station that neither trains nor the consumers it serves want. */
export function platformSurplus(view: CartView, fleet: CartFleet, station: CartPlace, resource: ResourceKind): number {
  const consumersNeed = view.places
    .filter((place) => place.id !== station.id && wantOf(place, resource) > 0 && place.islandId === station.islandId)
    .filter((place) => view.tripSeconds(station, place) !== null)
    .reduce((total, place) => total + Math.max(0, wantOf(place, resource) - stockOf(place, resource)), 0);
  return Math.max(0, spareAt(fleet, station, resource) - consumersNeed);
}

export function clearingStorehouse(view: CartView, fleet: CartFleet, station: CartPlace, resource: ResourceKind): HubInReach | null {
  return hubsInReach(view, station).find((entry) => entry.hub.role === 'storehouse' && roomFor(fleet, entry.hub, resource) > 0) ?? null;
}
