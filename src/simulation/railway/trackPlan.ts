// What planning a drawn stretch of track produces: the route as it will be
// laid, its length, cost, climbs and bridges, the lap time before and after,
// and either "buildable" or the typed reasons it cannot be built, each naming
// the tile at fault. The interface draws the plan from this while the player
// drags, and explains a refusal from its first entry.

import type { ResourceAmounts } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';
import type { TrackTile } from './railwayState';

export type TrackRefusal =
  | { readonly reason: 'dragTooShort'; readonly tile: TileCoordinate } // A stretch needs at least two tiles.
  | { readonly reason: 'offTheIsland'; readonly tile: TileCoordinate } // Off the map, out at sea, or onto another island.
  | { readonly reason: 'tooSteep'; readonly tile: TileCoordinate; readonly fromLevel: number; readonly toLevel: number }
  | { readonly reason: 'throughBuilding'; readonly tile: TileCoordinate }
  | { readonly reason: 'tileReserved'; readonly tile: TileCoordinate } // Promised to a building job already under way.
  | { readonly reason: 'crossesTrack'; readonly tile: TileCoordinate } // Track never crosses track except at a junction.
  | { readonly reason: 'crossesItself'; readonly tile: TileCoordinate }
  | { readonly reason: 'notConnectedToRailway'; readonly tile: TileCoordinate } // New track must join the island's railway.
  | { readonly reason: 'wouldMakeSecondLoop'; readonly tile: TileCoordinate } // A branch may not rejoin; a loop may not gain another.
  | { readonly reason: 'joinsMiddleOfLine'; readonly tile: TileCoordinate } // Close the loop at the other end of the line.
  | { readonly reason: 'branchNeedsStraightTrack'; readonly tile: TileCoordinate } // Junctions go on plain straight main-line track.
  | { readonly reason: 'branchesOnlyFromMainLine'; readonly tile: TileCoordinate }
  | { readonly reason: 'stationNeedsStraightTrack'; readonly tile: TileCoordinate } // This would bend the track under a station.
  | { readonly reason: 'bridgeTooLong'; readonly tile: TileCoordinate; readonly spanTiles: number; readonly longestSpanTiles: number }
  | { readonly reason: 'bridgeNotStraight'; readonly tile: TileCoordinate }
  | { readonly reason: 'bridgeNotLevel'; readonly tile: TileCoordinate; readonly fromLevel: number; readonly toLevel: number }
  | { readonly reason: 'bridgeHasNoFarBank'; readonly tile: TileCoordinate }
  | { readonly reason: 'loopTooShort'; readonly tile: TileCoordinate; readonly lengthTiles: number; readonly shortestTiles: number }
  | { readonly reason: 'roadCrossingNotSquare'; readonly tile: TileCoordinate } // Track crosses roads only straight and at right angles.
  | { readonly reason: 'cannotAfford'; readonly missingResources: ResourceAmounts };

export type TrackRefusalReason = TrackRefusal['reason'];

/** How the stretch fits the island's railway. */
export type TrackPlanKind =
  | 'firstTrack' // The island's first track: an open line.
  | 'firstLoop' // The island's first track, drawn round and back to its start.
  | 'extendMainLine' // From an end of the open main line.
  | 'closeLoop' // From one end of the main line to the other: it becomes a loop.
  | 'newBranch' // From a straight piece of the main line: a new dead-end branch.
  | 'extendBranch'; // From the far end of a branch.

export interface BridgeSpan {
  readonly fromBank: TileCoordinate;
  readonly toBank: TileCoordinate;
  readonly spanTiles: number;
}

export interface TrackPlan {
  readonly islandId: IslandId | null;
  readonly kind: TrackPlanKind | null;
  /**
   * The route after tidying the drag, from the existing track (if it joins
   * any) outwards: what to draw as the preview, and what to hand back to
   * layTrack to confirm. A plan that closes a loop ends on the tile it joins.
   */
  readonly routeTiles: readonly TileCoordinate[];
  /** The track tiles that would be laid, in laying order (from the existing railway outwards). */
  readonly newTiles: readonly TrackTile[];
  /** The existing track tile the stretch starts from, if any. */
  readonly startsFrom: TileCoordinate | null;
  /** The existing track tile the stretch ends on when it closes a loop. */
  readonly joinsOnto: TileCoordinate | null;
  readonly lengthTiles: number;
  readonly cost: ResourceAmounts;
  /** Largest level difference between neighbouring tiles of the route; more than one is refused. */
  readonly steepestClimbLevels: number;
  /** Tile-to-tile steps of one level, up or down. */
  readonly slopeCount: number;
  readonly bridges: readonly BridgeSpan[];
  /** Lap time of a reference train (round trip on an open line) now and with the stretch laid; null where there is no lap. */
  readonly lapSecondsBefore: number | null;
  readonly lapSecondsAfter: number | null;
  /** Every reason found, in route order; empty when the plan is buildable. The first is the one to show. */
  readonly refusals: readonly TrackRefusal[];
  readonly isBuildable: boolean;
}
