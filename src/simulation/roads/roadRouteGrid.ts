// The island as the road router sees it (see routing/routeGrid): free land a
// new road may take, existing road it may run along for nothing, water it may
// bridge, and track it may cross only where planRoad allows a level crossing:
// on a plain straight piece (no station, bridge, junction or end) with no road
// beside it along the rails. `trackRuns` says which way such a piece runs.
// An existing road bridge is marked as such: a road may follow it end to end.

import type { IslandId } from '../entityIds';
import { describeLayout, allTrackTiles } from '../railway/railwayLayout';
import { trackPieceAt } from '../railway/trackPieces';
import { stepFrom, tileKey } from '../railway/tileSteps';
import { blockedCell, bridgeRoadCell, freeCell, indexOfKey, indexOfTileIn, roadAlongColumn, roadAlongRow, roadCell, trackCell, waterCell, type RouteGrid } from '../routing/routeGrid';
import type { RoadGround } from './roadPlan';
import { hasRoad, type RoadNetwork } from './roadState';

export interface RoadRouteGrid extends RouteGrid {
  /** For crossable track: roadAlongRow if the rails run along the row, roadAlongColumn if along the column; 0 otherwise. */
  readonly trackRuns: Uint8Array;
}

export function buildRoadRouteGrid(ground: RoadGround, roads: RoadNetwork, islandId: IslandId): RoadRouteGrid {
  const { map, heights } = ground;
  const widthTiles = map.widthTiles;
  const cells = new Uint8Array(widthTiles * map.heightTiles);
  const levels = new Int16Array(widthTiles * map.heightTiles);
  const trackRuns = new Uint8Array(widthTiles * map.heightTiles);
  map.tiles.forEach((tile, index) => {
    levels[index] = heights.levels[index] ?? 0;
    cells[index] = tile.terrain === 'ocean' ? waterCell : tile.islandId === islandId && tile.buildingId === null ? freeCell : blockedCell;
  });
  for (const key of ground.reservedTileKeys ?? []) {
    const index = indexOfKey(key, widthTiles, map.heightTiles);
    if (index !== null) {
      cells[index] = blockedCell;
    }
  }
  const railway = ground.railways[islandId];
  if (railway !== undefined) {
    const layout = describeLayout(railway);
    for (const trackTile of allTrackTiles(railway)) {
      const index = indexOfTileIn(widthTiles, map.heightTiles, trackTile.tile);
      const piece = trackPieceAt(layout, trackTile.tile);
      if (index === null || piece === null) {
        continue;
      }
      cells[index] = trackCell;
      const isPlain = piece.shape === 'straight' && piece.stationId === null && !piece.isBridge;
      const roadBesideAlongRails = piece.connectedEdges.some((edge) => hasRoad(roads, stepFrom(trackTile.tile, edge)));
      if (isPlain && !roadBesideAlongRails) {
        trackRuns[index] = piece.connectedEdges.includes('east') ? roadAlongRow : roadAlongColumn;
      }
    }
  }
  for (const road of Object.values(roads.tilesByKey)) {
    const index = indexOfTileIn(widthTiles, map.heightTiles, road.tile);
    if (index !== null && road.islandId === islandId && !(ground.reservedTileKeys?.has(tileKey(road.tile)) ?? false)) {
      cells[index] = road.isBridge ? bridgeRoadCell : roadCell;
      levels[index] = road.level;
    }
  }
  return { widthTiles, heightTiles: map.heightTiles, islandId, cells, levels, roadRuns: new Uint8Array(0), trackRuns };
}
