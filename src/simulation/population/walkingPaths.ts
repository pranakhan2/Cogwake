// Where workers can walk, and by which way.
//
// Workers walk over the land of their own island, buildings and track
// included, stepping to any of the eight neighbouring tiles. A diagonal step
// is √2 tiles long and may not cut a corner past water. Distances on foot are
// measured along such paths, so a worker cannot "reach" a tile across a bay.

import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { allNeighboursOf, tileAt } from '../world/tileMap';
import type { MapDimensions, TileCoordinate, TileMap, WorldPosition } from '../world/worldState';
import { NearestFirstQueue } from './nearestFirstQueue';

export interface WalkingPath {
  /** From the starting tile to the destination tile inclusive; consecutive tiles are neighbours. */
  readonly tiles: readonly TileCoordinate[];
  readonly lengthTiles: number;
}

interface ReachedTile {
  readonly distanceTiles: number;
  /** The tile the shortest way arrives from; null for the starting tile. */
  readonly previousTileIndex: number | null;
}

/** Every tile reachable on foot from one starting tile, within a distance limit. */
export interface WalkingReach {
  readonly map: MapDimensions;
  readonly start: TileCoordinate;
  readonly reachedTiles: ReadonlyMap<number, ReachedTile>;
}

/** Absorbs floating-point error when a path is exactly as long as the limit. */
const distanceTolerance = 1e-9;

/** Searches outwards from `start` over `islandId`'s land, nearest first, up to `maximumDistanceTiles`. */
export function walkingReachFrom(
  state: GameState,
  islandId: IslandId,
  start: TileCoordinate,
  maximumDistanceTiles: number,
): WalkingReach {
  const reachedTiles = new Map<number, ReachedTile>();
  const reach: WalkingReach = { map: state.map, start, reachedTiles };
  if (!isWalkable(state.map, islandId, start)) {
    return reach;
  }
  const settledTileIndices = new Set<number>();
  const queue = new NearestFirstQueue<number>();
  reachedTiles.set(tileIndexOf(state.map, start), { distanceTiles: 0, previousTileIndex: null });
  queue.add(tileIndexOf(state.map, start), 0);
  for (let next = queue.takeNearest(); next !== null; next = queue.takeNearest()) {
    if (settledTileIndices.has(next.item)) {
      continue;
    }
    settledTileIndices.add(next.item);
    const here = coordinateOfIndex(state.map, next.item);
    for (const neighbour of walkableStepsFrom(state.map, islandId, here)) {
      const neighbourIndex = tileIndexOf(state.map, neighbour);
      const distanceTiles = next.distance + stepLengthTiles(here, neighbour);
      const known = reachedTiles.get(neighbourIndex);
      if (distanceTiles > maximumDistanceTiles + distanceTolerance) {
        continue;
      }
      if (known === undefined || distanceTiles < known.distanceTiles) {
        reachedTiles.set(neighbourIndex, { distanceTiles, previousTileIndex: next.item });
        queue.add(neighbourIndex, distanceTiles);
      }
    }
  }
  return reach;
}

/** How far `destination` is from the reach's start on foot, or null if it is out of reach. */
export function walkingDistanceTo(reach: WalkingReach, destination: TileCoordinate): number | null {
  return reach.reachedTiles.get(tileIndexOf(reach.map, destination))?.distanceTiles ?? null;
}

/** The shortest path from the reach's start to `destination`, or null if it is out of reach. */
export function walkingPathTo(reach: WalkingReach, destination: TileCoordinate): WalkingPath | null {
  const destinationIndex = tileIndexOf(reach.map, destination);
  const destinationTile = reach.reachedTiles.get(destinationIndex);
  if (destinationTile === undefined) {
    return null;
  }
  const tilesBackwards: TileCoordinate[] = [];
  let tileIndex: number | null = destinationIndex;
  while (tileIndex !== null) {
    tilesBackwards.push(coordinateOfIndex(reach.map, tileIndex));
    tileIndex = reach.reachedTiles.get(tileIndex)?.previousTileIndex ?? null;
  }
  return { tiles: tilesBackwards.reverse(), lengthTiles: destinationTile.distanceTiles };
}

/** The same path walked the other way. */
export function reversedPath(path: WalkingPath): WalkingPath {
  return { tiles: [...path.tiles].reverse(), lengthTiles: path.lengthTiles };
}

export function pathLengthTiles(tiles: readonly TileCoordinate[]): number {
  let lengthTiles = 0;
  for (let index = 1; index < tiles.length; index += 1) {
    const from = tiles[index - 1];
    const to = tiles[index];
    if (from !== undefined && to !== undefined) {
      lengthTiles += stepLengthTiles(from, to);
    }
  }
  return lengthTiles;
}

/** The point `distanceTiles` along a path; the path's end if the distance is longer than the path. */
export function positionAlongPath(tiles: readonly TileCoordinate[], distanceTiles: number): WorldPosition {
  let distanceLeft = distanceTiles;
  for (let index = 1; index < tiles.length; index += 1) {
    const from = tiles[index - 1];
    const to = tiles[index];
    if (from === undefined || to === undefined) {
      break;
    }
    const stepLength = stepLengthTiles(from, to);
    if (distanceLeft < stepLength) {
      const fraction = distanceLeft / stepLength;
      return {
        column: from.column + (to.column - from.column) * fraction,
        row: from.row + (to.row - from.row) * fraction,
      };
    }
    distanceLeft -= stepLength;
  }
  const end = tiles[tiles.length - 1];
  return end === undefined ? { column: 0, row: 0 } : { column: end.column, row: end.row };
}

/** The whole tile a point on the map lies on. */
export function tileUnder(position: WorldPosition): TileCoordinate {
  return { column: Math.round(position.column), row: Math.round(position.row) };
}

function isWalkable(map: TileMap, islandId: IslandId, coordinate: TileCoordinate): boolean {
  return tileAt(map, coordinate)?.islandId === islandId;
}

/** Neighbours a walker may step to: on the island, and diagonals only where both corner tiles are too. */
function walkableStepsFrom(map: TileMap, islandId: IslandId, here: TileCoordinate): TileCoordinate[] {
  return allNeighboursOf(map, here).filter((neighbour) => {
    if (!isWalkable(map, islandId, neighbour)) {
      return false;
    }
    const isDiagonal = neighbour.column !== here.column && neighbour.row !== here.row;
    return (
      !isDiagonal ||
      (isWalkable(map, islandId, { column: neighbour.column, row: here.row }) &&
        isWalkable(map, islandId, { column: here.column, row: neighbour.row }))
    );
  });
}

function stepLengthTiles(from: TileCoordinate, to: TileCoordinate): number {
  return Math.hypot(to.column - from.column, to.row - from.row);
}

function tileIndexOf(map: MapDimensions, coordinate: TileCoordinate): number {
  return coordinate.row * map.widthTiles + coordinate.column;
}

function coordinateOfIndex(map: MapDimensions, tileIndex: number): TileCoordinate {
  return { column: tileIndex % map.widthTiles, row: Math.floor(tileIndex / map.widthTiles) };
}
