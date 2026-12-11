// The geometry of a train line's route: its track segments joined end to end
// from the first stop to the last. A train's place on its line is a single
// number, the distance along this route in tiles; these helpers turn that
// number into a map position and a heading, and tell where each stop lies.

import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import type { TileCoordinate, WorldPosition } from '../world/worldState';
import { pathLengthTiles } from './gentlestPathSearch';
import type { TrainLine, TrainTravelDirection } from './transportState';

/**
 * A map direction as one edge step, such as { column: 1, row: 0 } for east.
 * On screen (see the isometric convention): +column faces south-east,
 * −column north-west, +row south-west, −row north-east.
 */
export interface MapHeading {
  readonly column: number;
  readonly row: number;
}

/** A point on a route and the way a vehicle there faces. */
export interface RoutePlacement {
  readonly position: WorldPosition;
  readonly heading: MapHeading;
}

/** The tiles of the whole route, first stop to last stop, with each stop's tile listed once. */
export function trainRouteTiles(state: GameState, line: TrainLine): TileCoordinate[] {
  const routeTiles: TileCoordinate[] = [];
  for (const segmentId of line.trackSegmentIds) {
    const segmentTiles = state.trackSegments[segmentId]?.tiles ?? [];
    const tilesToAdd = routeTiles.length === 0 ? segmentTiles : segmentTiles.slice(1);
    routeTiles.push(...tilesToAdd);
  }
  return routeTiles;
}

export function trainRouteLengthTiles(state: GameState, line: TrainLine): number {
  return pathLengthTiles(trainRouteTiles(state, line));
}

/** How far along the route each stop lies, in stop order. The first stop is at 0. */
export function stopDistancesAlongRoute(state: GameState, line: TrainLine): number[] {
  const distances = [0];
  let distanceSoFar = 0;
  for (const segmentId of line.trackSegmentIds) {
    distanceSoFar += pathLengthTiles(state.trackSegments[segmentId]?.tiles ?? []);
    distances.push(distanceSoFar);
  }
  return distances;
}

export function stopIndexOf(line: TrainLine, stationId: BuildingId): number {
  return line.stopStationIds.indexOf(stationId);
}

/** True if a train leaving `fromStopIndex` in `direction` will reach `toStopIndex` before turning back. */
export function isStopAhead(fromStopIndex: number, toStopIndex: number, direction: TrainTravelDirection): boolean {
  return direction === 'towardsLastStop' ? toStopIndex > fromStopIndex : toStopIndex < fromStopIndex;
}

/** Stop indices the train will call at, nearest first, after leaving `fromStopIndex` in `direction`. */
export function stopIndicesAhead(line: TrainLine, fromStopIndex: number, direction: TrainTravelDirection): number[] {
  return line.stopStationIds
    .map((_stationId, stopIndex) => stopIndex)
    .filter((stopIndex) => isStopAhead(fromStopIndex, stopIndex, direction))
    .sort((first, second) => Math.abs(first - fromStopIndex) - Math.abs(second - fromStopIndex));
}

/**
 * The map position at `distanceTiles` along a path of edge-adjacent tiles,
 * and the heading of the path there in the direction of increasing distance.
 * Distances beyond either end are held at that end.
 */
export function placementAlongPath(tiles: readonly TileCoordinate[], distanceTiles: number): RoutePlacement {
  const lastIndex = tiles.length - 1;
  const clampedDistance = Math.min(Math.max(distanceTiles, 0), Math.max(lastIndex, 0));
  const fromIndex = Math.min(Math.floor(clampedDistance), Math.max(lastIndex - 1, 0));
  const fromTile = tiles[fromIndex] ?? { column: 0, row: 0 };
  const toTile = tiles[fromIndex + 1] ?? fromTile;
  const fraction = clampedDistance - fromIndex;
  return {
    position: {
      column: fromTile.column + (toTile.column - fromTile.column) * fraction,
      row: fromTile.row + (toTile.row - fromTile.row) * fraction,
    },
    heading: { column: toTile.column - fromTile.column, row: toTile.row - fromTile.row },
  };
}

/**
 * The way a vehicle faces, given the path's heading along increasing distance
 * and whether the vehicle is travelling back towards the start of the path.
 */
export function headingForTravel(heading: MapHeading, travelsTowardsStart: boolean): MapHeading {
  // Subtracting from zero rather than negating keeps a zero component +0, not −0.
  return travelsTowardsStart ? { column: 0 - heading.column, row: 0 - heading.row } : heading;
}
