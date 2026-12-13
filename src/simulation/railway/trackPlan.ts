// The tile-by-tile reasons drawn track cannot be built, each naming the tile
// at fault, and the bridges a route spans: shared by the loop railway's
// circuit checks (loopRailway/circuitChecks) and its plans.

import type { ResourceAmounts } from '../../game-data';
import type { TileCoordinate } from '../world/worldState';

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

export interface BridgeSpan {
  readonly fromBank: TileCoordinate;
  readonly toBank: TileCoordinate;
  readonly spanTiles: number;
}
