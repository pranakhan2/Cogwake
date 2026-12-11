// A cart's trip: setting off on a job, the leg to each stop, and what it
// does on arrival. Goods only ever move between a place's storage and a
// cart's load, by takeFrom and putInto, so none are lost or made: goods a
// cart cannot put down stay aboard and go home with it.

import type { TileCoordinate } from '../world/worldState';
import { putInto, takeFrom, type CartPlace } from './cartPlaces';
import type { CartView } from './cartReach';
import type { Cart, CartJob } from './cartState';
import { reversedPath, type TimedPath } from './timedPath';
import { pathTo, quickestPath } from './travelSearch';
import { sameTile } from '../railway/tileSteps';

export interface CartDelivery {
  readonly cartId: string;
  readonly job: CartJob;
  readonly placeId: string;
  readonly amount: number;
}

/** The quickest path for the cart from `from` to the place, using its home's remembered reach where it can. */
export function pathForCart(view: CartView, home: CartPlace, from: TileCoordinate, to: CartPlace): TimedPath | null {
  const reach = view.reachFrom(home);
  if (sameTile(from, home.tile)) {
    const outward = pathTo(reach, to.tile);
    if (outward !== null) {
      return outward;
    }
  } else if (to.id === home.id) {
    const outward = pathTo(reach, from);
    if (outward !== null) {
      return reversedPath(outward);
    }
  }
  return quickestPath(view.grid(home.islandId), from, to.tile, view.settings.carts.pace);
}

/** Sets the cart off towards a place; false if there is no way there. */
export function headFor(view: CartView, cart: Cart, home: CartPlace, to: CartPlace): boolean {
  const path = pathForCart(view, home, cart.tile, to);
  if (path === null) {
    return false;
  }
  cart.leg = { toPlaceId: to.id, path, secondsAlong: 0, networkKey: view.networkKey(cart.islandId) };
  return true;
}

/** Starts a job from home: loads at once if home is the pickup, then heads for the next stop. */
export function startJob(view: CartView, cart: Cart, home: CartPlace, job: CartJob): void {
  cart.job = job;
  if (job.pickupPlaceId === home.id) {
    pickUp(cart, home, job);
  }
  continueJob(view, cart, home);
}

/** Heads for the job's next stop, or home when the job is over or cannot go on. */
export function continueJob(view: CartView, cart: Cart, home: CartPlace): void {
  const job = cart.job;
  const nextId = job === null ? home.id : cart.load === null ? job.pickupPlaceId : job.dropoffPlaceId;
  const next = view.placeById.get(nextId);
  if (nextId === home.id && sameTile(cart.tile, home.tile)) {
    cart.job = null;
    cart.leg = null;
    unloadAtHome(cart, home);
    return;
  }
  if (next === undefined || !headFor(view, cart, home, next)) {
    cart.job = null;
    if (!sameTile(cart.tile, home.tile)) {
      headFor(view, cart, home, home);
    }
  }
}

function pickUp(cart: Cart, place: CartPlace, job: CartJob): void {
  const taken = takeFrom(place, job.resource, job.amount);
  cart.load = taken > 0 ? { resource: job.resource, amount: taken } : null;
  if (taken === 0) {
    cart.job = null;
  }
}

/** What happens when the cart reaches a place at the end of its leg. */
export function arriveAt(view: CartView, cart: Cart, home: CartPlace, place: CartPlace, deliveries: CartDelivery[]): void {
  cart.tile = place.tile;
  cart.leg = null;
  const job = cart.job;
  if (job !== null && cart.load === null && place.id === job.pickupPlaceId) {
    pickUp(cart, place, job);
  } else if (job !== null && cart.load !== null && place.id === job.dropoffPlaceId) {
    const putDown = putInto(place, cart.load.resource, cart.load.amount);
    cart.load.amount -= putDown;
    deliveries.push({ cartId: cart.id, job, placeId: place.id, amount: putDown });
    cart.load = cart.load.amount > 0 ? cart.load : null;
    cart.job = null;
  }
  if (place.id === home.id && cart.job === null) {
    unloadAtHome(cart, home);
    return;
  }
  continueJob(view, cart, home);
}

/** A cart home with goods aboard puts down what there is room for; the rest waits aboard. */
export function unloadAtHome(cart: Cart, home: CartPlace): void {
  if (cart.load !== null) {
    cart.load.amount -= putInto(home, cart.load.resource, cart.load.amount);
    cart.load = cart.load.amount > 0 ? cart.load : null;
  }
}
