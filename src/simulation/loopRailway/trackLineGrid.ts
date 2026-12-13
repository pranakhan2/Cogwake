// The island as the stretch router sees it: the hand-drawn railway's route
// grid (free land, roads to cross square-on, water to bridge, buildings and
// reserved tiles in the way) with the existing track on it, in service or
// dormant, which new track may only join at its ends.

import type { IslandId } from '../entityIds';
import { buildTrackRouteGrid } from '../railway/trackRouteGrid';
import type { TrackGround } from '../railway/trackGround';
import { indexOfTileIn, trackCell, type RouteGrid } from '../routing/routeGrid';
import type { TileCoordinate } from '../world/worldState';

export function buildTrackLineGrid(ground: TrackGround, existing: Iterable<{ readonly tile: TileCoordinate; readonly railLevel: number }>, islandId: IslandId): RouteGrid {
  const grid = buildTrackRouteGrid(ground, islandId);
  for (const trackTile of existing) {
    const index = indexOfTileIn(grid.widthTiles, grid.heightTiles, trackTile.tile);
    if (index !== null) {
      grid.cells[index] = trackCell;
      grid.levels[index] = trackTile.railLevel;
    }
  }
  return grid;
}
