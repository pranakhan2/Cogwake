// Keeps carts valid while the world changes under them, before they move
// each tick:
// - every storehouse and station has its carts (made with stable ids);
// - carts whose home is gone are taken off, and the goods aboard are handed
//   back to integration (to put into the nearest storehouse);
// - a job whose producer, consumer or storehouse is gone is dropped, and the
//   cart goes home with whatever it carries;
// - after a road, building or track change, a cart on the move searches its
//   way again from the tile it has reached. If its stop can no longer be
//   reached it goes home; if even home cannot be reached (it was across a
//   bridge that has gone), it is set back down at home at once. No cart is
//   ever left with nowhere to go.

import type { ResourceKind } from '../../game-data';
import { isHub, type CartPlace } from './cartPlaces';
import type { CartView } from './cartReach';
import type { Cart, CartFleet } from './cartState';
import { headFor, unloadAtHome } from './cartTrips';
import { pointAtSeconds } from './timedPath';

export interface StrandedLoad {
  readonly cartId: string;
  readonly homePlaceId: string;
  readonly resource: ResourceKind;
  readonly amount: number;
}

export interface CartRecoveryReport {
  readonly strandedLoads: StrandedLoad[];
  readonly cartsSetDownAtHome: string[];
}

export function reconcileCarts(view: CartView, fleet: CartFleet): CartRecoveryReport {
  const report: CartRecoveryReport = { strandedLoads: [], cartsSetDownAtHome: [] };
  removeHomelessCarts(view, fleet, report);
  for (const hub of view.hubs) {
    provideCarts(view, fleet, hub);
  }
  for (const cart of Object.values(fleet.carts).sort((first, second) => (first.id < second.id ? -1 : 1))) {
    const home = view.placeById.get(cart.homePlaceId);
    if (home !== undefined) {
      keepCartGoing(view, cart, home, report);
    }
  }
  return report;
}

function removeHomelessCarts(view: CartView, fleet: CartFleet, report: CartRecoveryReport): void {
  for (const cart of Object.values(fleet.carts)) {
    const home = view.placeById.get(cart.homePlaceId);
    if (home === undefined || !isHub(home)) {
      if (cart.load !== null) {
        report.strandedLoads.push({ cartId: cart.id, homePlaceId: cart.homePlaceId, resource: cart.load.resource, amount: cart.load.amount });
      }
      delete fleet.carts[cart.id];
    }
  }
}

function provideCarts(view: CartView, fleet: CartFleet, hub: CartPlace): void {
  const count = hub.role === 'station' ? view.settings.carts.cartsPerStation : view.settings.carts.cartsPerStorehouse;
  for (let number = 1; number <= count; number += 1) {
    const id = `${hub.id}/cart-${number}`;
    if (fleet.carts[id] === undefined) {
      fleet.carts[id] = { id, homePlaceId: hub.id, islandId: hub.islandId, tile: { ...hub.tile }, job: null, load: null, leg: null };
    }
  }
}

function keepCartGoing(view: CartView, cart: Cart, home: CartPlace, report: CartRecoveryReport): void {
  const job = cart.job;
  const jobBroken = job !== null && (!view.placeById.has(job.pickupPlaceId) || !view.placeById.has(job.dropoffPlaceId));
  if (jobBroken) {
    cart.job = null;
  }
  const leg = cart.leg;
  const target = leg === null ? undefined : view.placeById.get(leg.toPlaceId);
  const networkChanged = leg !== null && leg.networkKey !== view.networkKey(cart.islandId);
  if (leg === null || (!jobBroken && !networkChanged && target !== undefined)) {
    return;
  }
  const reached = pointAtSeconds(leg.path, leg.secondsAlong);
  cart.tile = leg.path.tiles[reached.tileIndex] ?? cart.tile;
  cart.leg = null;
  const stillHeadingFor = cart.job === null || target === undefined ? home : target;
  if (headFor(view, cart, home, stillHeadingFor)) {
    return;
  }
  cart.job = null;
  if (!headFor(view, cart, home, home)) {
    cart.tile = { ...home.tile };
    cart.leg = null;
    unloadAtHome(cart, home);
    report.cartsSetDownAtHome.push(cart.id);
  }
}
