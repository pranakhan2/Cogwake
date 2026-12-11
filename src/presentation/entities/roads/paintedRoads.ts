// Which edges of each road tile the road leaves by, worked out from its
// neighbours: a road runs on into every road tile beside it, so bends,
// T-junctions and crossroads come out of the layout itself. Finished roads
// and roads still being built are painted alike, the latter at their stage.

import type { TileCoordinate } from '../../../simulation';
import type { RoadNetwork, RoadTile } from '../../../simulation/roads';
import type { PaintedRoadTile, RoadEdges, RoadPreviewTile, RoadPreviewVerdict } from '../../world/GroundOverlay';
import type { RoadWork } from '../../transportWorld';
import { tileKeyOf } from '../railway/drawnTrackPieces';

/** Every road tile, finished or being built, with its edges and how far it is built. */
export function paintedRoadTiles(roads: RoadNetwork, works: readonly RoadWork[]): PaintedRoadTile[] {
  const builtFractionByKey = new Map<string, number>();
  const tileByKey = new Map<string, RoadTile>(Object.entries(roads.tilesByKey));
  for (const work of works) {
    for (const road of work.newTiles) {
      const key = tileKeyOf(road.tile);
      tileByKey.set(key, road);
      builtFractionByKey.set(key, work.builtFractionByTileKey[key] ?? 0);
    }
  }
  const hasRoad = (tile: TileCoordinate) => tileByKey.has(tileKeyOf(tile));
  return [...tileByKey.entries()].map(([key, road]) => ({
    tile: road.tile,
    edges: edgesTowards(road.tile, hasRoad),
    builtFraction: builtFractionByKey.get(key) ?? 1,
    isBridge: road.isBridge,
  }));
}

/** A planned or doomed stretch as a ghost: edges follow the route and join existing road beside it. */
export function previewRoadTiles(routeTiles: readonly TileCoordinate[], roads: RoadNetwork, verdict: RoadPreviewVerdict): RoadPreviewTile[] {
  const routeKeys = new Set(routeTiles.map(tileKeyOf));
  return routeTiles.map((tile, index) => {
    const before = routeTiles[index - 1];
    const after = routeTiles[index + 1];
    const isOnRoute = (other: TileCoordinate) => (before !== undefined && sameTile(other, before)) || (after !== undefined && sameTile(other, after));
    const joinsExisting = (other: TileCoordinate) => !routeKeys.has(tileKeyOf(other)) && roads.tilesByKey[tileKeyOf(other)] !== undefined;
    return { tile, edges: edgesTowards(tile, (other) => isOnRoute(other) || joinsExisting(other)), verdict };
  });
}

/** The edges on which the neighbour passes the test. */
export function edgesTowards(tile: TileCoordinate, passes: (neighbour: TileCoordinate) => boolean): RoadEdges {
  return {
    north: passes({ column: tile.column, row: tile.row - 1 }),
    east: passes({ column: tile.column + 1, row: tile.row }),
    south: passes({ column: tile.column, row: tile.row + 1 }),
    west: passes({ column: tile.column - 1, row: tile.row }),
  };
}

function sameTile(first: TileCoordinate, second: TileCoordinate): boolean {
  return first.column === second.column && first.row === second.row;
}
