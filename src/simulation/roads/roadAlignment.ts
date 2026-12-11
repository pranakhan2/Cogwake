// What track planning needs to know about roads: which way a road runs over
// a tile, so new track crosses it only at right angles. Integration passes
// roadAlignmentLookup(roads) as TrackGround.roadAt. A road bend, junction,
// lone road tile or road bridge counts as 'bendOrJunction', which track may
// not cross.

import type { RoadAlignment } from '../railway/trackGround';
import { allTileEdges, stepFrom, type TileEdge } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { hasRoad, roadAt, type RoadNetwork } from './roadState';

export function roadAlignmentAt(roads: RoadNetwork, tile: TileCoordinate): RoadAlignment | null {
  const road = roadAt(roads, tile);
  if (road === null) {
    return null;
  }
  const joined = allTileEdges.filter((edge) => hasRoad(roads, stepFrom(tile, edge)));
  const only = (edges: readonly TileEdge[]) => joined.length > 0 && joined.every((edge) => edges.includes(edge));
  if (road.isBridge) {
    return 'bendOrJunction';
  }
  if (only(['east', 'west'])) {
    return 'straightAlongRow';
  }
  if (only(['north', 'south'])) {
    return 'straightAlongColumn';
  }
  return 'bendOrJunction';
}

export function roadAlignmentLookup(roads: RoadNetwork): (tile: TileCoordinate) => RoadAlignment | null {
  return (tile) => roadAlignmentAt(roads, tile);
}
