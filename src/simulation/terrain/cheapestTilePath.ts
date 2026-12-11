// The cheapest path across the tile grid in edge steps, where each tile has
// its own price to enter. Rivers and inlets are carved along such paths so
// they wander through open grass rather than through forest or rock.

import { MinimumPriorityQueue } from '../transport/minimumPriorityQueue';
import { edgeNeighboursOf, isSameTile } from '../world/tileMap';
import type { MapDimensions, TileCoordinate } from '../world/worldState';

/** The price of stepping onto a tile, or null if it may not be entered. */
export type TileEntryPrice = (coordinate: TileCoordinate) => number | null;

export function cheapestTilePath(
  map: MapDimensions,
  start: TileCoordinate,
  destination: TileCoordinate,
  entryPrice: TileEntryPrice,
): TileCoordinate[] | null {
  const frontier = new MinimumPriorityQueue<{ tile: TileCoordinate; cost: number }>();
  const cameFrom = new Map<string, TileCoordinate | null>([[keyOf(start), null]]);
  const bestCost = new Map<string, number>([[keyOf(start), 0]]);
  frontier.add({ tile: start, cost: 0 }, 0);
  for (let entry = frontier.takeSmallest(); entry !== undefined; entry = frontier.takeSmallest()) {
    if (entry.cost > (bestCost.get(keyOf(entry.tile)) ?? Number.POSITIVE_INFINITY)) {
      continue;
    }
    if (isSameTile(entry.tile, destination)) {
      return pathTo(entry.tile, cameFrom);
    }
    for (const neighbour of edgeNeighboursOf(map, entry.tile)) {
      const price = entryPrice(neighbour);
      const cost = entry.cost + (price ?? 0);
      if (price !== null && cost < (bestCost.get(keyOf(neighbour)) ?? Number.POSITIVE_INFINITY)) {
        bestCost.set(keyOf(neighbour), cost);
        cameFrom.set(keyOf(neighbour), entry.tile);
        frontier.add({ tile: neighbour, cost }, cost);
      }
    }
  }
  return null;
}

function pathTo(end: TileCoordinate, cameFrom: ReadonlyMap<string, TileCoordinate | null>): TileCoordinate[] {
  const path: TileCoordinate[] = [];
  for (let step: TileCoordinate | null | undefined = end; step !== null && step !== undefined; step = cameFrom.get(keyOf(step))) {
    path.push(step);
  }
  return path.reverse();
}

function keyOf(coordinate: TileCoordinate): string {
  return `${coordinate.column},${coordinate.row}`;
}
