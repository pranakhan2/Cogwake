// The cart system's tick: keep carts valid (cartRecovery), move every cart
// along its path and act on arrival (cartTrips), send carts left holding
// goods their home cannot take on with them (strandedLoads), then give idle
// carts jobs in turn (cartJobs), and carts still idle long hauls for goods no
// hub in range would take or bring (longHaul). Carts are handled in id order and places in turn
// order, so the same state always gives the same result.

import type { CartView } from './cartReach';
import { reconcileCarts, type CartRecoveryReport } from './cartRecovery';
import { jobOfferFor, placesByTurn } from './cartJobs';
import type { CartPlace } from './cartPlaces';
import type { Cart, CartFleet, CartJob } from './cartState';
import { longHaulOfferFor } from './longHaul';
import { arriveAt, startJob, unloadAtHome, type CartDelivery } from './cartTrips';
import { carryStrandedLoad, isStrandedAtHome } from './strandedLoads';
import { pointAtSeconds, totalSeconds } from './timedPath';
import { sameTile } from '../railway/tileSteps';

export interface CartTickReport extends CartRecoveryReport {
  /** Goods put down at the end of a job; integration counts fetches into storehouses as deliveries. */
  readonly deliveries: CartDelivery[];
}

export function advanceCarts(view: CartView, fleet: CartFleet, seconds: number): CartTickReport {
  fleet.secondsElapsed += seconds;
  const recovery = reconcileCarts(view, fleet);
  const deliveries: CartDelivery[] = [];
  for (const cart of cartsInOrder(fleet)) {
    moveCart(view, cart, seconds, deliveries);
  }
  assignJobs(view, fleet);
  return { ...recovery, deliveries };
}

function cartsInOrder(fleet: CartFleet): Cart[] {
  return Object.values(fleet.carts).sort((first, second) => (first.id < second.id ? -1 : first.id > second.id ? 1 : 0));
}

function moveCart(view: CartView, cart: Cart, seconds: number, deliveries: CartDelivery[]): void {
  const home = view.placeById.get(cart.homePlaceId);
  const leg = cart.leg;
  if (home === undefined) {
    return;
  }
  if (leg === null) {
    if (sameTile(cart.tile, home.tile)) {
      unloadAtHome(cart, home);
    }
    return;
  }
  leg.secondsAlong += seconds;
  const reached = pointAtSeconds(leg.path, leg.secondsAlong);
  cart.tile = leg.path.tiles[reached.tileIndex] ?? cart.tile;
  const target = view.placeById.get(leg.toPlaceId);
  if (target !== undefined && leg.secondsAlong >= totalSeconds(leg.path)) {
    arriveAt(view, cart, home, target, deliveries);
  }
}

function isIdleAtHome(cart: Cart, homeTile: { column: number; row: number }): boolean {
  return cart.job === null && cart.leg === null && cart.load === null && sameTile(cart.tile, homeTile);
}

function assignJobs(view: CartView, fleet: CartFleet): void {
  const idleByHub = new Map<string, Cart[]>();
  for (const cart of cartsInOrder(fleet)) {
    const home = view.placeById.get(cart.homePlaceId);
    if (home !== undefined && isStrandedAtHome(cart, home)) {
      carryStrandedLoad(view, fleet, cart, home);
    } else if (home !== undefined && isIdleAtHome(cart, home.tile)) {
      idleByHub.set(home.id, [...(idleByHub.get(home.id) ?? []), cart]);
    }
  }
  if (idleByHub.size === 0) {
    return;
  }
  const places = placesByTurn(view, fleet);
  const offerJobs = (offerFor: (place: CartPlace) => { readonly job: CartJob; readonly hubId: string } | null) => {
    for (const place of places) {
      const offer = offerFor(place);
      const cart = offer === null ? undefined : idleByHub.get(offer.hubId)?.shift();
      const home = offer === null ? undefined : view.placeById.get(offer.hubId);
      if (offer !== null && cart !== undefined && home !== undefined) {
        startJob(view, cart, home, offer.job);
        fleet.lastServedSecondsByPlaceId[place.id] = fleet.secondsElapsed;
      }
    }
  };
  offerJobs((place) => jobOfferFor(view, fleet, place));
  // Carts with nothing to do in range take long hauls, so no goods are stranded (see longHaul).
  if ([...idleByHub.values()].some((carts) => carts.length > 0)) {
    offerJobs((place) => longHaulOfferFor(view, fleet, place));
  }
}
