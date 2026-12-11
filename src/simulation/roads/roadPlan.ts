// What planRoad reports about a drawn road before the player confirms it:
// the route, what it costs, its climbs, bridges and level crossings, and
// every reason it cannot be built, each naming the tile at fault.

import type { ResourceAmounts } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { Railway } from '../railway/railwayState';
import type { HeightField } from '../terrain/heightField';
import type { TileCoordinate, TileMap } from '../world/worldState';
import type { RoadTile } from './roadState';

export type RoadRefusal =
  | { readonly reason: 'dragTooShort' }
  | { readonly reason: 'nothingNew' }
  | { readonly reason: 'offTheIsland'; readonly tile: TileCoordinate }
  | { readonly reason: 'tooSteep'; readonly tile: TileCoordinate; readonly fromLevel: number; readonly toLevel: number }
  | { readonly reason: 'throughBuilding'; readonly tile: TileCoordinate }
  | { readonly reason: 'tileReserved'; readonly tile: TileCoordinate }
  | { readonly reason: 'bridgeTooLong'; readonly tile: TileCoordinate; readonly spanTiles: number; readonly longestSpanTiles: number }
  | { readonly reason: 'bridgeNotStraight'; readonly tile: TileCoordinate }
  | { readonly reason: 'bridgeNotLevel'; readonly tile: TileCoordinate; readonly fromLevel: number; readonly toLevel: number }
  | { readonly reason: 'bridgeHasNoFarBank'; readonly tile: TileCoordinate }
  /** Roads cross track only straight over, at right angles, on a plain straight piece of track. */
  | { readonly reason: 'trackCrossingNotSquare'; readonly tile: TileCoordinate }
  /** Not on a station, bridge, junction or end of track. */
  | { readonly reason: 'trackCrossingNotOnPlainTrack'; readonly tile: TileCoordinate }
  /** Two crossings side by side would join the roads along the rails. */
  | { readonly reason: 'trackCrossingNextToCrossing'; readonly tile: TileCoordinate }
  | { readonly reason: 'cannotAfford'; readonly missingResources: ResourceAmounts };

export interface RoadBridge {
  readonly fromBank: TileCoordinate;
  readonly toBank: TileCoordinate;
  readonly spanTiles: number;
}

export interface RoadPlan {
  readonly islandId: IslandId | null;
  /** The cleaned route, existing road tiles included. */
  readonly routeTiles: readonly TileCoordinate[];
  /** Road tiles the plan would add (each tile once, in route order). */
  readonly newTiles: readonly RoadTile[];
  readonly lengthTiles: number;
  readonly cost: ResourceAmounts;
  readonly steepestClimbLevels: number;
  readonly bridges: readonly RoadBridge[];
  /** Track tiles the road would cross, which layRoad marks as level crossings. */
  readonly levelCrossings: readonly TileCoordinate[];
  readonly refusals: readonly RoadRefusal[];
  readonly isBuildable: boolean;
}

/** What planning reads: the map, its heights, the railways it may cross, and tiles promised to building jobs. */
export interface RoadGround {
  readonly map: TileMap;
  readonly heights: HeightField;
  readonly railways: Readonly<Record<IslandId, Railway>>;
  readonly reservedTileKeys?: ReadonlySet<string>;
}
