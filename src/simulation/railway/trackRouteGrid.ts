// The island as the track router sees it (see routing/routeGrid): free
// land new track may take, roads it may cross and water it may bridge, each
// at its level. The loop railway marks its own track on the grid afterwards
// (loopRailway/circuitRouteGrid).

import type { IslandId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';
import type { TrackGround } from './trackGround';
import {
  blockedCell,
  freeCell,
  indexOfKey,
  indexOfTileIn,
  noRoad,
  roadAlongColumn,
  roadAlongRow,
  roadBendOrJunction,
  roadCell,
  waterCell,
  type RouteGrid,
} from '../routing/routeGrid';

export type TrackRouteGrid = RouteGrid;

export function buildTrackRouteGrid(ground: TrackGround, islandId: IslandId): TrackRouteGrid {
  const { map, heights } = ground;
  const widthTiles = map.widthTiles;
  const cells = new Uint8Array(widthTiles * map.heightTiles);
  const levels = new Int16Array(widthTiles * map.heightTiles);
  const roadRuns = new Uint8Array(widthTiles * map.heightTiles);
  map.tiles.forEach((tile, index) => {
    levels[index] = heights.levels[index] ?? 0;
    if (tile.terrain === 'ocean') {
      cells[index] = waterCell;
    } else if (tile.islandId === islandId && tile.buildingId === null) {
      const road = ground.roadAt?.({ column: index % widthTiles, row: Math.floor(index / widthTiles) }) ?? null;
      cells[index] = road === null ? freeCell : roadCell;
      roadRuns[index] = road === null ? noRoad : road === 'straightAlongRow' ? roadAlongRow : road === 'straightAlongColumn' ? roadAlongColumn : roadBendOrJunction;
    }
  });
  for (const key of ground.reservedTileKeys ?? []) {
    const index = indexOfKey(key, widthTiles, map.heightTiles);
    if (index !== null) {
      cells[index] = blockedCell;
    }
  }
  return { widthTiles, heightTiles: map.heightTiles, islandId, cells, levels, roadRuns };
}

/** The tile itself if new track may go there, else the nearest such tile within reach, else null. */
export function freeTileNear(grid: TrackRouteGrid, tile: TileCoordinate, reach: number): number | null {
  let best: { index: number; distance: number } | null = null;
  for (let row = tile.row - reach; row <= tile.row + reach; row += 1) {
    for (let column = tile.column - reach; column <= tile.column + reach; column += 1) {
      const index = indexOfTileIn(grid.widthTiles, grid.heightTiles, { column, row });
      const distance = Math.hypot(column - tile.column, row - tile.row);
      if (index !== null && grid.cells[index] === freeCell && (best === null || distance < best.distance)) {
        best = { index, distance };
      }
    }
  }
  return best?.index ?? null;
}

