// Drag-to-erase for roads: the road between two road tiles the player marks
// (the shortest way along the road), with what taking it up gives back. A
// bridge on the way comes up whole (planRoadRemoval). Tiles not joined by
// road give only the marked tiles that are road.

import type { ResourceAmounts } from '../../game-data';
import type { RoadSettings } from '../../game-data/roads';
import { allTileEdges, stepFrom } from '../railway/tileSteps';
import { stretchBetween } from '../routing/stretchBetween';
import type { TileCoordinate } from '../world/worldState';
import { planRoadRemoval, roadRemovalRefund } from './roadRemoval';
import { hasRoad, type RoadNetwork, type RoadTile } from './roadState';

export interface RoadStretch {
  readonly tilesToRemove: readonly RoadTile[];
  readonly refund: ResourceAmounts;
}

export function roadStretchBetween(roads: RoadNetwork, from: TileCoordinate, to: TileCoordinate, settings: RoadSettings): RoadStretch {
  const roadNeighbours = (tile: TileCoordinate) => allTileEdges.map((edge) => stepFrom(tile, edge)).filter((next) => hasRoad(roads, next));
  const stretch = hasRoad(roads, from) ? stretchBetween(from, to, roadNeighbours) : null;
  const tilesToRemove = planRoadRemoval(roads, stretch ?? [from, to]);
  return { tilesToRemove, refund: roadRemovalRefund(tilesToRemove, settings) };
}
