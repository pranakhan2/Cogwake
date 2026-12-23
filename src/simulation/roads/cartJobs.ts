// Which job each idle cart takes. Places take turns: the place that has
// waited longest since a cart was last sent for it goes first, then by id, so
// no building is starved while another is over-served and the order never
// depends on chance. Each place gets at most one new cart per tick, and a
// job is offered only for a worthwhile load, which keeps carts from dashing
// back and forth for a unit at a time:
// - fetch when a full cart load is waiting, the producer's store is full, or
//   it has run out of inputs and will make no more;
// - supply when a full cart load is wanted, or the consumer has none left,
//   the good it is shortest of first;
// - clear a platform when a full load is spare, or the platform is full.
// Amounts count goods already promised to other carts, so two carts never
// count on the same goods or the same room.

import type { ResourceKind } from '../../game-data';
import { stockOf, wantOf, type CartPlace } from './cartPlaces';
import type { CartView } from './cartReach';
import { clearingStorehouse, comingTo, fetchingHub, platformSurplus, promisedFrom, roomFor, spareForConsumersAt, stillWanted, supplyingHub, willMakeNoMore } from './cartService';
import type { CartFleet, CartJob } from './cartState';

export interface JobOffer {
  readonly job: CartJob;
  /** The hub whose cart would do it. */
  readonly hubId: string;
}

/** Places in the order they take their turn. */
export function placesByTurn(view: CartView, fleet: CartFleet): CartPlace[] {
  const lastServed = (place: CartPlace) => fleet.lastServedSecondsByPlaceId[place.id] ?? Number.NEGATIVE_INFINITY;
  return [...view.places].sort((first, second) => lastServed(first) - lastServed(second) || (first.id < second.id ? -1 : first.id > second.id ? 1 : 0));
}

/** The first worthwhile job for this place right now, if any. */
export function jobOfferFor(view: CartView, fleet: CartFleet, place: CartPlace): JobOffer | null {
  const loadUnits = view.settings.carts.loadUnits;
  for (const resource of place.offers) {
    const offer = fetchOffer(view, fleet, place, resource, loadUnits);
    if (offer !== null) {
      return offer;
    }
  }
  for (const resource of shortestFirst(fleet, place)) {
    const offer = supplyOffer(view, fleet, place, resource, loadUnits);
    if (offer !== null) {
      return offer;
    }
  }
  if (place.role === 'station') {
    for (const resource of resourcesIn(place.storage)) {
      const offer = clearOffer(view, fleet, place, resource, loadUnits);
      if (offer !== null) {
        return offer;
      }
    }
  }
  return null;
}

function fetchOffer(view: CartView, fleet: CartFleet, producer: CartPlace, resource: ResourceKind, loadUnits: number): JobOffer | null {
  const hub = fetchingHub(view, fleet, producer, resource);
  if (hub === null) {
    return null;
  }
  const waiting = stockOf(producer, resource) - promisedFrom(fleet, producer.id, resource);
  const amount = Math.min(waiting, loadUnits, roomFor(fleet, hub.hub, resource));
  const isFull = stockOf(producer, resource) >= producer.capacityPerResource;
  return amount >= loadUnits || (amount > 0 && (isFull || willMakeNoMore(view, fleet, producer)))
    ? offer('fetch', producer.id, producer.id, hub.hub.id, resource, amount, hub.hub.id)
    : null;
}

function supplyOffer(view: CartView, fleet: CartFleet, consumer: CartPlace, resource: ResourceKind, loadUnits: number): JobOffer | null {
  const wanted = stillWanted(fleet, consumer, resource);
  const hub = wanted > 0 ? supplyingHub(view, fleet, consumer, resource) : null;
  if (hub === null) {
    return null;
  }
  const amount = Math.min(wanted, loadUnits, spareForConsumersAt(fleet, hub.hub, resource));
  const hasNone = stockOf(consumer, resource) + comingTo(fleet, consumer.id, resource) === 0;
  return amount >= loadUnits || (amount > 0 && hasNone)
    ? offer('supply', consumer.id, hub.hub.id, consumer.id, resource, amount, hub.hub.id)
    : null;
}

function clearOffer(view: CartView, fleet: CartFleet, station: CartPlace, resource: ResourceKind, loadUnits: number): JobOffer | null {
  const surplus = platformSurplus(view, fleet, station, resource);
  const storehouse = surplus > 0 ? clearingStorehouse(view, fleet, station, resource) : null;
  if (storehouse === null) {
    return null;
  }
  const amount = Math.min(surplus, loadUnits, roomFor(fleet, storehouse.hub, resource));
  const isFull = stockOf(station, resource) >= station.capacityPerResource;
  return amount >= loadUnits || (amount > 0 && isFull)
    ? offer('clearPlatform', station.id, station.id, storehouse.hub.id, resource, amount, station.id)
    : null;
}

function offer(kind: CartJob['kind'], servedPlaceId: string, pickupPlaceId: string, dropoffPlaceId: string, resource: ResourceKind, amount: number, hubId: string): JobOffer {
  return { job: { kind, servedPlaceId, pickupPlaceId, dropoffPlaceId, resource, amount }, hubId };
}

/**
 * The goods a place wants, the one it is shortest of (for its want) first, so
 * a good that keeps arriving never crowds out another the place also needs.
 * Ties go in name order, so the choice is stable.
 */
function shortestFirst(fleet: CartFleet, place: CartPlace): ResourceKind[] {
  const filledShare = (resource: ResourceKind) => (stockOf(place, resource) + comingTo(fleet, place.id, resource)) / Math.max(wantOf(place, resource), 1);
  return resourcesIn(place.wants).sort((first, second) => filledShare(first) - filledShare(second));
}

function resourcesIn(amounts: Partial<Record<ResourceKind, number>>): ResourceKind[] {
  return (Object.keys(amounts) as ResourceKind[]).filter((resource) => (amounts[resource] ?? 0) > 0).sort();
}
