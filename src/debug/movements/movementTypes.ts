// What the movement log records: one change in where goods are.

import type { ResourceKind } from '../../game-data';
import type { MovementEnd } from './holdingsSnapshot';

export type MovementKind =
  /** A production cycle finished and its outputs appeared at the producer. */
  | 'produced'
  /** A production cycle started and took its inputs out of the producer's storage. */
  | 'consumed'
  /** A cottage ate a unit of food from its pantry. */
  | 'eaten'
  /** Producer output taken away: onto a cart that fetches it, or straight into a storehouse or onto a platform. */
  | 'collected'
  /** Goods brought to a consumer: a producer's inputs (off a cart), a cottage's pantry. */
  | 'supplied'
  /** Put aboard a train (from a station platform) or a ship (from a harbour). */
  | 'loaded'
  /** Taken off a train onto a platform, or off a ship into a harbour. */
  | 'unloaded'
  /** Taken from a storehouse or station platform onto one of the carts. */
  | 'loadedOntoCart'
  /** Put down by a cart in a storehouse or on a station platform. */
  | 'unloadedFromCart'
  /** Between two holders that are neither producer, consumer nor vehicle (a removed station's goods into storage). */
  | 'transferred'
  /** Into a construction site's own storage. */
  | 'deliveredToSite'
  /** Goods left or arrived somewhere, but several places changed at once and the other end cannot be told. */
  | 'moved'
  /** Taken from island storage to pay for a building, works (track, a road, a station), a train or its wagons. */
  | 'paidForConstruction'
  /** Returned to island storage when a building was demolished or works were cancelled. */
  | 'refunded'
  /** Disappeared with no explanation, or with a demolished building. */
  | 'lost'
  /** Appeared with no explanation. */
  | 'appeared'
  /** Added or removed by a debug tool. */
  | 'addedByDebug'
  | 'removedByDebug';

export interface Movement {
  /** The tick after which the change was seen. */
  readonly tick: number;
  readonly kind: MovementKind;
  readonly resource: ResourceKind;
  readonly amount: number;
  /** Null when the goods came from nowhere in particular (produced, appeared) or the source is unclear. */
  readonly from: MovementEnd | null;
  /** Null when the goods went nowhere in particular (consumed, eaten, lost) or the destination is unclear. */
  readonly to: MovementEnd | null;
}

/** Why a change happened, when the debug mode knows better than the comparison can tell. */
export type MovementCause = 'simulation' | 'debugTool';
