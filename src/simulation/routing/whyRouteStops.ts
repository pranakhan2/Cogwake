// Why a route search stopped short of its target: the first thing in the way
// on the straight line from where it stopped towards the target, in the
// player's terms (see routeStops).

import { tilesAlongLine } from '../railway/dragCleaning';
import type { TileCoordinate } from '../world/worldState';
import { blockedCell, indexOfTileIn, trackCell, waterCell, type RouteGrid } from './routeGrid';
import type { RouteStopReason } from './routeTypes';

export interface StopQuestion {
  readonly grid: RouteGrid;
  readonly stoppedAt: TileCoordinate;
  readonly target: TileCoordinate;
  /** The target is on another island or out at sea away from this one. */
  readonly targetIsElsewhere: boolean;
  readonly largestClimbLevels: number;
  /** Cells a route of this kind may pass over (free land, and existing road for roads). */
  readonly mayPass: (cell: number) => boolean;
}

export function whyRouteStops({ grid, stoppedAt, target, targetIsElsewhere, largestClimbLevels, mayPass }: StopQuestion): RouteStopReason {
  if (targetIsElsewhere) {
    return 'otherIsland';
  }
  const line = [stoppedAt, ...tilesAlongLine(stoppedAt, target, null), target];
  for (let step = 1; step < line.length; step += 1) {
    const before = line[step - 1];
    const tile = line[step];
    const index = tile === undefined ? null : indexOfTileIn(grid.widthTiles, grid.heightTiles, tile);
    const beforeIndex = before === undefined ? null : indexOfTileIn(grid.widthTiles, grid.heightTiles, before);
    if (index === null || beforeIndex === null) {
      return 'blocked';
    }
    const cell = grid.cells[index] ?? blockedCell;
    if (cell === waterCell) {
      return 'waterTooWide';
    }
    if (cell === trackCell) {
      return 'trackInTheWay';
    }
    if (!mayPass(cell)) {
      return 'blocked';
    }
    if (Math.abs((grid.levels[index] ?? 0) - (grid.levels[beforeIndex] ?? 0)) > largestClimbLevels) {
      return 'tooSteep';
    }
  }
  return 'blocked';
}

/** True for sea within a tile of the island's own land: its own waters rather than another island's. */
export function isBesideIsland(islandAt: (tile: TileCoordinate) => string | null, tile: TileCoordinate, islandId: string): boolean {
  for (let row = tile.row - 1; row <= tile.row + 1; row += 1) {
    for (let column = tile.column - 1; column <= tile.column + 1; column += 1) {
      if (islandAt({ column, row }) === islandId) {
        return true;
      }
    }
  }
  return false;
}
