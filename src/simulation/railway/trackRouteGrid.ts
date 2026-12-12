// The island as the track router sees it (see routing/routeGrid): free
// land new track may take, roads it may cross, water it may bridge and
// existing track it may only join, each at its level.

import type { IslandId } from '../entityIds';
import { allTrackTiles, type RailwayLayout } from './railwayLayout';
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
  trackCell,
  waterCell,
  type RouteGrid,
} from '../routing/routeGrid';

export type TrackRouteGrid = RouteGrid;

export function buildTrackRouteGrid(ground: TrackGround, layout: RailwayLayout | null, islandId: IslandId): TrackRouteGrid {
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
  for (const trackTile of layout === null ? [] : allTrackTiles(layout.railway)) {
    const index = indexOfTileIn(widthTiles, map.heightTiles, trackTile.tile);
    if (index !== null) {
      cells[index] = trackCell;
      levels[index] = trackTile.railLevel;
    }
  }
  return { widthTiles, heightTiles: map.heightTiles, islandId, cells, levels, roadRuns };
}

