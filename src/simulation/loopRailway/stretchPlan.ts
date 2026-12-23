// What planning a hand-drawn stretch of track produces, for the preview and
// for laying it: the line the finger drew, tile by tile, the track it
// starts from and ends on (if any), its length, cost, climbs and bridges,
// and either "buildable" or typed reasons it cannot be built, each naming
// the tile at fault. It also says what the stretch will do once built: stay
// dormant (the line is not a loop yet), wake (and as what), or close a line
// that still cannot wake, and why.

import type { ResourceAmounts } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { BridgeSpan, TrackRefusal } from '../railway/trackPlan';
import type { RouteStop } from '../routing/routeTypes';
import type { TileCoordinate } from '../world/worldState';
import type { WakingOutlook } from './waking';

/** A tile of track to be laid, with the level its rails will lie at. */
export interface PlannedTrackTile {
  readonly tile: TileCoordinate;
  readonly railLevel: number;
  readonly isBridge: boolean;
  readonly hasLevelCrossing: boolean;
}

/** The hand-drawn railway's tile rules. */
type TileRuleRefusal = Extract<
  TrackRefusal,
  {
    reason:
      | 'dragTooShort'
      | 'offTheIsland'
      | 'tooSteep'
      | 'throughBuilding'
      | 'tileReserved'
      | 'crossesTrack'
      | 'crossesItself'
      | 'roadCrossingNotSquare'
      | 'bridgeTooLong'
      | 'bridgeNotStraight'
      | 'bridgeNotLevel'
      | 'bridgeHasNoFarBank'
      | 'cannotAfford';
  }
>;

export type StretchRefusal =
  | TileRuleRefusal
  /** New track may join dormant track only at an open end, and only once there. */
  | { readonly reason: 'cannotJoinHere'; readonly tile: TileCoordinate }
  /** New track may not take a building's last open side: carts and workers could never get in or out again. */
  | { readonly reason: 'wallsInBuilding'; readonly tile: TileCoordinate }
  /** A safeguard: the tiles handed back do not follow on from one another. */
  | { readonly reason: 'notALine'; readonly tile: TileCoordinate };

export type StretchRefusalReason = StretchRefusal['reason'];

/** Where a stretch starts or ends on existing track. */
export interface StretchJoin {
  readonly tile: TileCoordinate;
  readonly isInService: boolean;
}

export interface StretchPlan {
  readonly islandId: IslandId | null;
  /**
   * The line as drawn: the track it starts from (if any), its new tiles in
   * the order drawn, and the track it ends on (if any); a stretch that comes
   * back round to its own first tile ends with that tile again. Hand it back
   * to layStretch to confirm.
   */
  readonly lineTiles: readonly TileCoordinate[];
  readonly newTiles: readonly PlannedTrackTile[];
  readonly startsOn: StretchJoin | null;
  readonly endsOn: StretchJoin | null;
  readonly lengthTiles: number;
  readonly cost: ResourceAmounts;
  readonly steepestClimbLevels: number;
  readonly slopeCount: number;
  readonly bridges: readonly BridgeSpan[];
  /** Every reason found, in line order; empty when buildable. The first is the one to show. */
  readonly refusals: readonly StretchRefusal[];
  readonly isBuildable: boolean;
  /** What the line it becomes part of will do once built; null when it cannot be built. */
  readonly outlook: WakingOutlook | null;
}

/** The answer while the player drags: the stretch along the finger, and why it stops short of it, if it does. */
export interface StretchRoute {
  readonly plan: StretchPlan;
  readonly stop: RouteStop | null;
  /** True when the stretch goes all the way to where the finger is and can be built. */
  readonly reachesTarget: boolean;
}
