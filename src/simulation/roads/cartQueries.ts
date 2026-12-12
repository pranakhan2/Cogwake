// Read-only questions about carts for the interface, the 3D world and the
// train cargo rules: where each cart is and which way it faces, which
// storehouse or station serves a building and how long the trip takes, and
// everything a hub serves (for the train rules, "what a station serves").

import type { ResourceKind } from '../../game-data';
import type { WorldPosition } from '../world/worldState';
import type { CartPlace } from './cartPlaces';
import type { CartView } from './cartReach';
import { fetchingHub, hubsInReach, supplyingHub, type HubInReach } from './cartService';
import type { CartFleet, CartLoad } from './cartState';
import { longHaulCollector, longHaulSupplier } from './longHaul';
import { pointAtSeconds } from './timedPath';

export interface CartPlacement {
  readonly cartId: string;
  readonly position: WorldPosition;
  /** Unit vector on the map; a cart standing at home faces south. */
  readonly heading: { readonly column: number; readonly row: number };
  readonly load: CartLoad | null;
  readonly isMoving: boolean;
}

export function cartPlacements(fleet: CartFleet): CartPlacement[] {
  return Object.values(fleet.carts)
    .sort((first, second) => (first.id < second.id ? -1 : 1))
    .map((cart) => {
      const point = cart.leg === null ? null : pointAtSeconds(cart.leg.path, cart.leg.secondsAlong);
      return {
        cartId: cart.id,
        position: point?.position ?? { column: cart.tile.column, row: cart.tile.row },
        heading: point?.heading ?? { column: 0, row: 1 },
        load: cart.load === null ? null : { ...cart.load },
        isMoving: cart.leg !== null,
      };
    });
}

export interface BuildingService {
  /** Every hub whose carts reach the building, quickest first. Empty means the building is not served. */
  readonly hubsInReach: readonly HubInReach[];
  /** For each good the building makes, the hub that fetches it now (null if none can take it). */
  readonly collectedBy: Readonly<Partial<Record<ResourceKind, HubInReach | null>>>;
  /** For each good the building wants, the hub that would bring it now (null if none in reach has any). */
  readonly suppliedBy: Readonly<Partial<Record<ResourceKind, HubInReach | null>>>;
  /** For each good the building makes that no hub in range takes, the storehouse that long-hauls it (see longHaul); tripSeconds is the slow one-way trip. */
  readonly longHauledBy: Readonly<Partial<Record<ResourceKind, HubInReach | null>>>;
  /** For each good the building wants that no hub in range brings, the storehouse that long-hauls it. */
  readonly longHaulSuppliedBy: Readonly<Partial<Record<ResourceKind, HubInReach | null>>>;
}

export function serviceOf(view: CartView, fleet: CartFleet, place: CartPlace): BuildingService {
  const collectedBy: Partial<Record<ResourceKind, HubInReach | null>> = {};
  const suppliedBy: Partial<Record<ResourceKind, HubInReach | null>> = {};
  const longHauledBy: Partial<Record<ResourceKind, HubInReach | null>> = {};
  const longHaulSuppliedBy: Partial<Record<ResourceKind, HubInReach | null>> = {};
  for (const resource of place.offers) {
    collectedBy[resource] = fetchingHub(view, fleet, place, resource);
    longHauledBy[resource] = longHaulCollector(view, fleet, place, resource);
  }
  for (const resource of Object.keys(place.wants) as ResourceKind[]) {
    suppliedBy[resource] = supplyingHub(view, fleet, place, resource);
    longHaulSuppliedBy[resource] = longHaulSupplier(view, fleet, place, resource);
  }
  return { hubsInReach: hubsInReach(view, place), collectedBy, suppliedBy, longHauledBy, longHaulSuppliedBy };
}

/** The quickest hub serving the building and the trip time, or null if no cart reaches it. */
export function servingHubOf(view: CartView, place: CartPlace): HubInReach | null {
  return hubsInReach(view, place)[0] ?? null;
}

/** Everything the hub's carts reach, quickest first: for a station, the buildings it serves for the train rules. */
export function placesServedBy(view: CartView, hub: CartPlace): { readonly place: CartPlace; readonly tripSeconds: number }[] {
  return view.places
    .filter((place) => place.id !== hub.id && place.islandId === hub.islandId)
    .map((place) => ({ place, tripSeconds: view.tripSeconds(hub, place) }))
    .filter((entry): entry is { place: CartPlace; tripSeconds: number } => entry.tripSeconds !== null)
    .sort((first, second) => first.tripSeconds - second.tripSeconds || (first.place.id < second.place.id ? -1 : 1));
}
