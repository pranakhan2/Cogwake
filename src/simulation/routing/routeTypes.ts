// What the player asks of the router (where from, where to, and the finger's
// way between), and why a drawn route stops short of where they aimed. The
// router never refuses mid-drag: it offers the longest useful part towards
// the target and one plain reason for where it stops, which the interface
// shows beside the end of the preview.

import type { ResourceAmounts } from '../../game-data';
import type { TileCoordinate } from '../world/worldState';

export type RouteStopReason =
  | 'waterTooWide' // No bridge reaches the far side here (too wide, or the far bank is higher or lower).
  | 'tooSteep' // The land climbs more than a level per tile here and there is no way round.
  | 'blocked' // Buildings, tiles promised to other works, or the island's edge are in the way.
  | 'trackInTheWay' // Other track is in the way, and it cannot be joined here.
  | 'cannotJoinHere' // New track cannot leave or join the track here (no plain straight piece clear of stations).
  | 'cannotAffordMore' // The island's stores pay only for the part offered.
  | 'otherIsland'; // The target is on another island (or out at sea): islands are not joined.

export interface RouteStop {
  readonly reason: RouteStopReason;
  /** The tile the route was trying to reach when it stopped: where to show the reason. */
  readonly tile: TileCoordinate;
  /** Where the cause lies, when known: the first tile of the wide water, the steep climb, the track in the way. */
  readonly causeTile?: TileCoordinate;
  /** What the whole route would cost, where the stores pay only for a part of it. */
  readonly wholeCost?: ResourceAmounts;
}

export interface RouteRequest {
  /** Where the finger went down. */
  readonly from: TileCoordinate;
  /** Where the finger is now (or was lifted). */
  readonly to: TileCoordinate;
  /** Tiles the finger passed on the way, in order; they steer the route. */
  readonly through?: readonly TileCoordinate[];
}
