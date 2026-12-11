// GameState types for hand carts. Integration adds one CartFleet to the
// GameState; carts belong to storehouses and stations (by place id).
//
// A cart always sets out from its home and comes back to it, and on every
// job its home is either where it picks goods up or where it puts them down:
// - fetch: from a producer back home (producer output into a storehouse, or
//   onto the platform of a station a train calls at);
// - supply: from home to a consumer (a producer's inputs, a harbour's ship
//   goods, the goods trains want waiting at a station);
// - clearPlatform: a station's cart takes platform goods nobody nearby wants
//   on to a storehouse.

import type { ResourceKind } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';
import type { TimedPath } from './timedPath';

export type CartJobKind = 'fetch' | 'supply' | 'clearPlatform';

export interface CartJob {
  readonly kind: CartJobKind;
  /** The place the job is for, which takes its turn by it (the producer, the consumer, or the station cleared). */
  readonly servedPlaceId: string;
  readonly pickupPlaceId: string;
  readonly dropoffPlaceId: string;
  readonly resource: ResourceKind;
  /** Goods promised to this job, so other carts do not count on them too. */
  readonly amount: number;
}

export interface CartLoad {
  readonly resource: ResourceKind;
  amount: number;
}

export interface CartLeg {
  readonly toPlaceId: string;
  path: TimedPath;
  secondsAlong: number;
  /** The travel network the path was searched on (see CartReachCache.networkKeyOf). */
  networkKey: string;
}

export interface Cart {
  readonly id: string;
  readonly homePlaceId: string;
  readonly islandId: IslandId;
  /** Where the cart is when standing still, or the tile it last reached. */
  tile: TileCoordinate;
  job: CartJob | null;
  load: CartLoad | null;
  leg: CartLeg | null;
}

export interface CartFleet {
  readonly carts: Record<string, Cart>;
  /** When each place last had a cart sent for it, in fleet seconds; places take turns by this. */
  readonly lastServedSecondsByPlaceId: Record<string, number>;
  secondsElapsed: number;
}

export function createEmptyCartFleet(): CartFleet {
  return { carts: {}, lastServedSecondsByPlaceId: {}, secondsElapsed: 0 };
}

/** Goods aboard every cart, for checks that nothing is lost or made. */
export function goodsAboardCarts(fleet: CartFleet, resource: ResourceKind): number {
  return Object.values(fleet.carts).reduce((total, cart) => total + (cart.load?.resource === resource ? cart.load.amount : 0), 0);
}
