// A path over tiles with the time at which each tile centre is reached, and
// where along it something is after a number of seconds. Plain data, so a
// walker's or cart's current path can be saved.

import type { TileCoordinate, WorldPosition } from '../world/worldState';

export interface TimedPath {
  /** From the start tile to the end tile inclusive; consecutive tiles are neighbours. */
  readonly tiles: readonly TileCoordinate[];
  /** Seconds from the start to each tile centre; the first is 0. */
  readonly secondsAtTile: readonly number[];
}

export interface PointOnPath {
  readonly position: WorldPosition;
  /** Unit vector on the map in the direction of travel (the last step's, at the end). */
  readonly heading: { readonly column: number; readonly row: number };
  /** Index of the tile most recently reached. */
  readonly tileIndex: number;
}

export function totalSeconds(path: TimedPath): number {
  return path.secondsAtTile[path.secondsAtTile.length - 1] ?? 0;
}

/** The same path walked the other way (step times are the same both ways). */
export function reversedPath(path: TimedPath): TimedPath {
  const total = totalSeconds(path);
  return { tiles: [...path.tiles].reverse(), secondsAtTile: [...path.secondsAtTile].reverse().map((seconds) => total - seconds) };
}

/** Where along the path one is `seconds` after setting off; held at the ends. */
export function pointAtSeconds(path: TimedPath, seconds: number): PointOnPath {
  const tiles = path.tiles;
  const times = path.secondsAtTile;
  let index = 0;
  while (index < tiles.length - 2 && (times[index + 1] ?? 0) <= seconds) {
    index += 1;
  }
  const from = tiles[index] ?? { column: 0, row: 0 };
  const to = tiles[index + 1] ?? from;
  const stepSeconds = (times[index + 1] ?? 0) - (times[index] ?? 0);
  const fraction = stepSeconds <= 0 ? 0 : Math.min(Math.max((seconds - (times[index] ?? 0)) / stepSeconds, 0), 1);
  const length = Math.hypot(to.column - from.column, to.row - from.row);
  const heading = length === 0 ? { column: 0, row: 1 } : { column: (to.column - from.column) / length, row: (to.row - from.row) / length };
  return {
    position: { column: from.column + (to.column - from.column) * fraction, row: from.row + (to.row - from.row) * fraction },
    heading,
    tileIndex: fraction >= 1 ? index + 1 : index,
  };
}
