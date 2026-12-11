// Shortest-time searches over a travel grid: everywhere reachable from a
// tile within a number of seconds, the time to each, and the quickest path.
// Places other than the start are reached but never passed through.
// Because step costs are the same both ways, a reach from a building also
// gives the time and path to it from everywhere it reaches.

import type { TravelPace } from '../../game-data/roads';
import { MinimumPriorityQueue } from '../transport/minimumPriorityQueue';
import type { TileCoordinate } from '../world/worldState';
import type { TimedPath } from './timedPath';
import { indexOfTile, neighbourIndices, stepSeconds, tileOfIndex, type TravelGrid } from './travelGrid';

export interface TravelReach {
  readonly grid: TravelGrid;
  readonly start: TileCoordinate;
  readonly secondsByIndex: ReadonlyMap<number, number>;
  readonly previousByIndex: ReadonlyMap<number, number>;
}

/** Absorbs floating-point error when a trip is exactly as long as the limit. */
const timeTolerance = 1e-9;

export function travelReachFrom(
  grid: TravelGrid,
  start: TileCoordinate,
  pace: TravelPace,
  maximumSeconds: number,
  stopAt: TileCoordinate | null = null,
): TravelReach {
  const secondsByIndex = new Map<number, number>();
  const previousByIndex = new Map<number, number>();
  const reach: TravelReach = { grid, start, secondsByIndex, previousByIndex };
  const startIndex = indexOfTile(grid, start);
  const stopIndex = stopAt === null ? null : indexOfTile(grid, stopAt);
  if (startIndex === null) {
    return reach;
  }
  const settled = new Set<number>();
  const queue = new MinimumPriorityQueue<number>();
  secondsByIndex.set(startIndex, 0);
  queue.add(startIndex, 0);
  for (let index = queue.takeSmallest(); index !== undefined; index = queue.takeSmallest()) {
    if (settled.has(index)) {
      continue;
    }
    settled.add(index);
    if (index === stopIndex || (index !== startIndex && grid.cells[index] === 'place')) {
      if (index === stopIndex) {
        break;
      }
      continue;
    }
    const here = secondsByIndex.get(index) ?? 0;
    for (const neighbour of neighbourIndices(grid, index)) {
      const step = stepSeconds(grid, pace, index, neighbour);
      const seconds = step === null ? Number.POSITIVE_INFINITY : here + step;
      if (seconds <= maximumSeconds + timeTolerance && seconds < (secondsByIndex.get(neighbour) ?? Number.POSITIVE_INFINITY)) {
        secondsByIndex.set(neighbour, seconds);
        previousByIndex.set(neighbour, index);
        queue.add(neighbour, seconds);
      }
    }
  }
  return reach;
}

export function secondsTo(reach: TravelReach, tile: TileCoordinate): number | null {
  const index = indexOfTile(reach.grid, tile);
  return index === null ? null : (reach.secondsByIndex.get(index) ?? null);
}

/** The quickest path from the reach's start to `tile`, or null if out of reach. */
export function pathTo(reach: TravelReach, tile: TileCoordinate): TimedPath | null {
  const end = indexOfTile(reach.grid, tile);
  if (end === null || !reach.secondsByIndex.has(end)) {
    return null;
  }
  const tiles: TileCoordinate[] = [];
  const secondsAtTile: number[] = [];
  for (let index: number | undefined = end; index !== undefined; index = reach.previousByIndex.get(index)) {
    tiles.push(tileOfIndex(reach.grid, index));
    secondsAtTile.push(reach.secondsByIndex.get(index) ?? 0);
  }
  return { tiles: tiles.reverse(), secondsAtTile: secondsAtTile.reverse() };
}

export function quickestPath(grid: TravelGrid, from: TileCoordinate, to: TileCoordinate, pace: TravelPace, maximumSeconds = Number.POSITIVE_INFINITY): TimedPath | null {
  return pathTo(travelReachFrom(grid, from, pace, maximumSeconds, to), to);
}

/** Every tile reachable within the reach's limit. */
export function tilesWithin(reach: TravelReach): TileCoordinate[] {
  return [...reach.secondsByIndex.keys()].map((index) => tileOfIndex(reach.grid, index));
}
