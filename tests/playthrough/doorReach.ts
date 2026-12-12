// How the scripted player judges trips to and from a building that is not
// built yet: as the travel grid will treat it once it stands. A building is
// left and entered only across an edge from open ground that is not track,
// so a site is judged through its doors rather than as open ground.

import type { TravelPace } from '../../src/game-data';
import { edgeNeighboursOf, secondsTo, stepSeconds, type TileCoordinate, type TileMap, type TravelReach } from '../../src/simulation';
import type { TravelGrid } from '../../src/simulation/roads/travelGrid';

/** The grid with a building standing on the tile, so a trip from it starts through its doors. */
export function withPlaceAt(grid: TravelGrid, tile: TileCoordinate): TravelGrid {
  const index = tile.row * grid.widthTiles + tile.column;
  return grid.cells[index] === 'place' ? grid : { ...grid, cells: grid.cells.map((cell, at) => (at === index ? 'place' : cell)) };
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
