// Trips to and from a building that is not built yet, judged as the travel
// grid will treat it once it stands. A building is left and entered only
// across an edge from open ground that is not track, so a site is judged
// through its doors rather than as open ground. The goal card and the
// scripted test player both choose sites this way.

import type { TravelPace } from '../../game-data/roads';
import { edgeNeighboursOf } from '../world/tileMap';
import type { TileCoordinate, TileMap } from '../world/worldState';
import { stepSeconds, type TravelGrid } from './travelGrid';
import { secondsTo, type TravelReach } from './travelSearch';

/** The grid with a building standing on the tile, so a trip from it starts through its doors. */
export function withPlaceAt(grid: TravelGrid, tile: TileCoordinate): TravelGrid {
  const index = tile.row * grid.widthTiles + tile.column;
  if (grid.cells[index] === 'place') {
    return grid;
  }
  // Copied whole, then changed: the goal card asks for a great many sites, on a large map.
  const cells = grid.cells.slice();
  cells[index] = 'place';
  return { ...grid, cells };
}

/** Seconds from the reach's start to the tile, through a door if nothing stands there yet; null beyond the range. */
export function secondsThroughDoors(map: TileMap, grid: TravelGrid, reach: TravelReach, pace: TravelPace, to: TileCoordinate, rangeSeconds: number): number | null {
  const toIndex = to.row * grid.widthTiles + to.column;
  if (grid.cells[toIndex] === 'place') {
    return secondsTo(reach, to);
  }
  const viaDoor = edgeNeighboursOf(map, to).map((door) => {
    const doorIndex = door.row * grid.widthTiles + door.column;
    const toDoor = secondsTo(reach, door);
    const isOpen = grid.cells[doorIndex] === 'ground' || grid.cells[doorIndex] === 'road';
    const lastStep = isOpen && grid.isTrack[doorIndex] !== true ? stepSeconds(grid, pace, doorIndex, toIndex) : null;
    return toDoor === null || lastStep === null ? Number.POSITIVE_INFINITY : toDoor + lastStep;
  });
  const quickest = Math.min(...viaDoor);
  return quickest <= rangeSeconds ? quickest : null;
}
