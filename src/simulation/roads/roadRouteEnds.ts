// Where a drawn road starts and ends. A road drawn from or to a building, or
// a station's track, starts or ends at a door: the open tile beside it (free
// land or road) nearest the other end; if none is beside it, the nearest
// open tile within the snap reach. Otherwise the road starts and ends where
// drawn: road tiles that share an edge are joined, so a road drawn to the
// tile beside a road already joins it.

import type { RouteDrawingSettings } from '../../game-data/routeDrawing';
import type { SearchStart } from '../routing/headingSearch';
import { noHeading } from '../routing/headingSearch';
import { freeCell, indexOfTileIn, neighbourIndex, roadCell, waterCell } from '../routing/routeGrid';
import type { TileCoordinate } from '../world/worldState';
import type { RoadRouteGrid } from './roadRouteGrid';

export interface RoadRouteEnds {
  readonly starts: readonly SearchStart[];
  readonly goals: ReadonlySet<number>;
  /** The tile the route aims for (a door when drawn to a building). */
  readonly target: TileCoordinate;
}

const allHeadings = [0, 1, 2, 3];

export function roadRouteEnds(grid: RoadRouteGrid, from: TileCoordinate, to: TileCoordinate, settings: RouteDrawingSettings): RoadRouteEnds {
  const startTiles = endTilesAt(grid, from, to, settings.snapReachTiles);
  const goalTiles = endTilesAt(grid, to, from, settings.snapReachTiles);
  const firstGoal = goalTiles[0];
  return {
    starts: startTiles.map((tileIndex) => ({ tileIndex, heading: noHeading, cost: 0 })),
    goals: new Set(goalTiles),
    target: firstGoal === undefined ? to : { column: firstGoal % grid.widthTiles, row: Math.floor(firstGoal / grid.widthTiles) },
  };
}

/**
 * The tiles a road may start or end on for a drawn end: the tile itself when
 * a road may go there, else its doors, nearest the other end first. Water
 * stays as drawn, so the route stops at the shore and says why.
 */
function endTilesAt(grid: RoadRouteGrid, tile: TileCoordinate, otherEnd: TileCoordinate, reach: number): number[] {
  const index = indexOfTileIn(grid.widthTiles, grid.heightTiles, tile);
  if (index === null) {
    return [];
  }
  const isOpen = (cellIndex: number) => grid.cells[cellIndex] === freeCell || grid.cells[cellIndex] === roadCell;
  if (isOpen(index) || grid.cells[index] === waterCell) {
    return [index];
  }
  const distanceToOtherEnd = (cellIndex: number) =>
    Math.abs((cellIndex % grid.widthTiles) - otherEnd.column) + Math.abs(Math.floor(cellIndex / grid.widthTiles) - otherEnd.row);
  const byNearness = (first: number, second: number) => distanceToOtherEnd(first) - distanceToOtherEnd(second) || first - second;
  const doors = allHeadings
    .map((heading) => neighbourIndex(grid.widthTiles, grid.heightTiles, index, heading))
    .filter((next): next is number => next !== null && isOpen(next));
  if (doors.length > 0) {
    return doors.sort(byNearness);
  }
  const nearest = openTilesWithin(grid, tile, reach, isOpen);
  return nearest.length > 0 ? nearest.sort(byNearness).slice(0, 1) : [index];
}

function openTilesWithin(grid: RoadRouteGrid, tile: TileCoordinate, reach: number, isOpen: (index: number) => boolean): number[] {
  const found: number[] = [];
  for (let row = tile.row - reach; row <= tile.row + reach; row += 1) {
    for (let column = tile.column - reach; column <= tile.column + reach; column += 1) {
      const index = indexOfTileIn(grid.widthTiles, grid.heightTiles, { column, row });
      if (index !== null && isOpen(index)) {
        found.push(index);
      }
    }
  }
  return found;
}
