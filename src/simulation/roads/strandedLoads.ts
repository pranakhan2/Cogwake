// Goods a cart is left holding at home. A delivery that only partly fits
// sends the rest home aboard, and a full home cannot take it either; without
// help that cart would sit loaded, and so out of work, for good. Instead it
// takes the goods on: to a building in its reach that still wants them,
// else to the quickest storehouse in its reach with room. If there is
// nowhere yet, it waits at home and tries again next tick.

import type { CartPlace } from './cartPlaces';
import type { CartView } from './cartReach';
import { roomFor, stillWanted } from './cartService';
import type { Cart, CartFleet, CartJob } from './cartState';
import { continueJob } from './cartTrips';
import { sameTile } from '../railway/tileSteps';

/** True for a cart at home with no job and goods its home cannot take. */
export function isStrandedAtHome(cart: Cart, home: CartPlace): boolean {
  return cart.job === null && cart.leg === null && cart.load !== null && sameTile(cart.tile, home.tile);
}

/** Sends a stranded cart on with its goods; false if nowhere in reach can take them yet. */
export function carryStrandedLoad(view: CartView, fleet: CartFleet, cart: Cart, home: CartPlace): boolean {
  const load = cart.load;
  if (load === null) {
    return false;
  }
  const destination = destinationFor(view, fleet, home, load.resource);
  if (destination === null) {
    return false;
  }
  const job: CartJob = {
    kind: 'clearPlatform',
    servedPlaceId: home.id,
    pickupPlaceId: home.id,
    dropoffPlaceId: destination.id,
    resource: load.resource,
    amount: load.amount,
  };
  cart.job = job;
  continueJob(view, cart, home);
  return cart.job !== null;
}

function destinationFor(view: CartView, fleet: CartFleet, home: CartPlace, resource: CartJob['resource']): CartPlace | null {
  const inReach = view.places
    .filter((place) => place.id !== home.id && place.islandId === home.islandId)
    .map((place) => ({ place, tripSeconds: view.tripSeconds(home, place) }))
    .filter((entry): entry is { place: CartPlace; tripSeconds: number } => entry.tripSeconds !== null)
    .sort((first, second) => first.tripSeconds - second.tripSeconds || (first.place.id < second.place.id ? -1 : first.place.id > second.place.id ? 1 : 0));
  const consumer = inReach.find((entry) => stillWanted(fleet, entry.place, resource) > 0);
  const storehouse = inReach.find((entry) => entry.place.role === 'storehouse' && roomFor(fleet, entry.place, resource) > 0);
  return (consumer ?? storehouse)?.place ?? null;
}
