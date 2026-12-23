// Goods are never stranded. A producer whose goods no hub in cart range will
// take (none reaches it, or only a station no train calls at), and a
// building (or harbour) no hub in range can supply, are still served by a
// long haul: the nearest storehouse on the island by cart, however far,
// sends a cart at the usual pace, off-road crawl and all. A platform no
// train calls at is drained the same way; one a train serves keeps its
// goods for the train. Long hauls go only to carts left idle after every job
// in range has been handed out, so they never take a cart from nearer work,
// and they are slow enough that a road, a nearer storehouse or a station
// with a train is still well worth building.
//
// This is what keeps an island from a dead end such as a full quarry beyond
// the depot's range, no train yet, and no stone left to build a road or buy
// a train.

import type { ResourceKind } from '../../game-data';
import { stockOf, type CartPlace } from './cartPlaces';
import type { CartView } from './cartReach';
import { comingTo, fetchingHub, promisedFrom, roomFor, spareAt, stillWanted, supplyingHub, willMakeNoMore, type HubInReach } from './cartService';
import type { CartFleet, CartJob } from './cartState';

export interface LongHaulOffer {
  readonly job: CartJob;
  readonly hubId: string;
}

/** The nearest storehouse, by cart and with no range limit, that passes the test; null if none can get there. */
export function nearestStorehouseFor(view: CartView, place: CartPlace, isSuitable: (hub: CartPlace) => boolean): HubInReach | null {
  const found = view.hubs
    .filter((hub) => hub.role === 'storehouse' && hub.islandId === place.islandId && hub.id !== place.id && isSuitable(hub))
    .map((hub) => ({ hub, tripSeconds: view.longTripSeconds(hub, place) }))
    .filter((entry): entry is HubInReach => entry.tripSeconds !== null)
    .sort((first, second) => first.tripSeconds - second.tripSeconds || (first.hub.id < second.hub.id ? -1 : 1));
  return found[0] ?? null;
}

/** The storehouse that would long-haul this good from the producer, when nobody in range takes it; null otherwise. */
export function longHaulCollector(view: CartView, fleet: CartFleet, producer: CartPlace, resource: ResourceKind): HubInReach | null {
  if (!mayBeLongHauledFrom(producer) || fetchingHub(view, fleet, producer, resource) !== null) {
    return null;
  }
  return nearestStorehouseFor(view, producer, (hub) => roomFor(fleet, hub, resource) > 0);
}

/**
 * A cart load of food for an empty pantry (none of any kind in it or on its
 * way), from the nearest storehouse with some to spare.
 */
function longHaulToPantry(view: CartView, fleet: CartFleet, place: CartPlace): LongHaulOffer | null {
  const foods = Object.keys(place.longHaulWants ?? {}) as ResourceKind[];
  if (foods.some((resource) => stockOf(place, resource) + comingTo(fleet, place.id, resource) > 0)) {
    return null;
  }
  for (const resource of foods) {
    const hub = nearestStorehouseFor(view, place, (candidate) => spareAt(fleet, candidate, resource) > 0);
    const amount = hub === null ? 0 : Math.min(place.longHaulWants?.[resource] ?? 0, view.settings.carts.loadUnits, spareAt(fleet, hub.hub, resource));
    if (hub !== null && amount > 0) {
      return { hubId: hub.hub.id, job: { kind: 'supply', servedPlaceId: place.id, pickupPlaceId: hub.hub.id, dropoffPlaceId: place.id, resource, amount } };
    }
  }
  return null;
}

/**
 * Producers, and platforms no train serves, are long-hauled from. A storehouse
 * keeps what it has, and a platform a train calls at keeps its goods for the train.
 */
function mayBeLongHauledFrom(place: CartPlace): boolean {
  return place.role === 'station' ? !place.hasTrainService : place.role !== 'storehouse';
}

/** The storehouse that would long-haul this good to the consumer, when nobody in range can; null otherwise. */
export function longHaulSupplier(view: CartView, fleet: CartFleet, consumer: CartPlace, resource: ResourceKind): HubInReach | null {
  if (supplyingHub(view, fleet, consumer, resource) !== null) {
    return null;
  }
  return nearestStorehouseFor(view, consumer, (hub) => spareAt(fleet, hub, resource) > 0);
}

/** A worthwhile long haul for the place (a full cart load, or a full store or empty pantry), if it needs one. */
export function longHaulOfferFor(view: CartView, fleet: CartFleet, place: CartPlace): LongHaulOffer | null {
  const loadUnits = view.settings.carts.loadUnits;
  for (const resource of place.offers) {
    const hub = longHaulCollector(view, fleet, place, resource);
    const waiting = stockOf(place, resource) - promisedFrom(fleet, place.id, resource);
    const amount = hub === null ? 0 : Math.min(waiting, loadUnits, roomFor(fleet, hub.hub, resource));
    const isFull = stockOf(place, resource) >= place.capacityPerResource;
    if (hub !== null && (amount >= loadUnits || (amount > 0 && (isFull || willMakeNoMore(view, fleet, place))))) {
      return { hubId: hub.hub.id, job: { kind: 'fetch', servedPlaceId: place.id, pickupPlaceId: place.id, dropoffPlaceId: hub.hub.id, resource, amount } };
    }
  }
  const pantry = longHaulToPantry(view, fleet, place);
  if (pantry !== null) {
    return pantry;
  }
  // Hubs are stocked by trains, ships and their own carts; long hauls bring supplies to buildings,
  // and to a harbour whose ship wants goods no storehouse in range can send it.
  const takesSupplies = place.role === 'workplace' || place.role === 'other' || place.role === 'storehouse';
  for (const resource of takesSupplies ? (Object.keys(place.wants) as ResourceKind[]).sort() : []) {
    const wanted = stillWanted(fleet, place, resource);
    const hub = wanted > 0 ? longHaulSupplier(view, fleet, place, resource) : null;
    const amount = hub === null ? 0 : Math.min(wanted, loadUnits, spareAt(fleet, hub.hub, resource));
    const hasNone = stockOf(place, resource) + comingTo(fleet, place.id, resource) === 0;
    if (hub !== null && (amount >= loadUnits || (amount > 0 && hasNone))) {
      return { hubId: hub.hub.id, job: { kind: 'supply', servedPlaceId: place.id, pickupPlaceId: hub.hub.id, dropoffPlaceId: place.id, resource, amount } };
    }
  }
  return null;
}
