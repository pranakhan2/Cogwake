// The shortest way between two tiles over tiles that join one another (track
// along its rails, or road to road), for drag-to-erase: the player marks
// where to start and stop, and the stretch between is what comes up.

import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';

/** The tiles from `from` to `to`, both included, or null if they are not joined. */
export function stretchBetween(
  from: TileCoordinate,
  to: TileCoordinate,
  neighboursOf: (tile: TileCoordinate) => readonly TileCoordinate[],
): TileCoordinate[] | null {
  const cameFrom = new Map<string, TileCoordinate | null>([[tileKey(from), null]]);
  const queue: TileCoordinate[] = [from];
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    if (current === undefined) {
      break;
    }
    if (current.column === to.column && current.row === to.row) {
      return walkBack(cameFrom, current);
    }
    for (const next of neighboursOf(current)) {
      if (!cameFrom.has(tileKey(next))) {
        cameFrom.set(tileKey(next), current);
        queue.push(next);
      }
    }
  }
  return null;
}

function walkBack(cameFrom: ReadonlyMap<string, TileCoordinate | null>, end: TileCoordinate): TileCoordinate[] {
  const path: TileCoordinate[] = [];
  let tile: TileCoordinate | null = end;
  while (tile !== null) {
    path.push(tile);
    tile = cameFrom.get(tileKey(tile)) ?? null;
  }
  return path.reverse();
}
