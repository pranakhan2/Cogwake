// The island as the circuit router sees it: the hand-drawn railway's route
// grid (free land, roads to cross square-on, water to bridge, buildings and
// reserved tiles in the way) with the loop railway's track on it, which new
// track may only join at a junction. Also small grid helpers the router
// shares.

import type { IslandId } from '../entityIds';
import { buildTrackRouteGrid } from '../railway/trackRouteGrid';
import type { TrackGround } from '../railway/trackGround';
import { blockedCell, freeCell, indexOfTileIn, trackCell, type RouteGrid } from '../routing/routeGrid';
import type { LoopTrackTile } from './loopRailwayState';

export function buildCircuitRouteGrid(ground: TrackGround, track: Readonly<Record<string, LoopTrackTile>>, islandId: IslandId): RouteGrid {
  const grid = buildTrackRouteGrid(ground, null, islandId);
  for (const trackTile of Object.values(track)) {
    const index = indexOfTileIn(grid.widthTiles, grid.heightTiles, trackTile.tile);
    if (index !== null) {
      grid.cells[index] = trackCell;
      grid.levels[index] = trackTile.railLevel;
    }
  }
  return grid;
}

/**
 * The same grid with these tiles blocked (free land, roads and water alike,
 * so no route may cross track still to be laid there), for a search that
 * must keep off them. Track already there stays track.
 */
export function withTilesBlocked(grid: RouteGrid, tileIndices: Iterable<number>): RouteGrid {
  const cells = new Uint8Array(grid.cells);
  for (const index of tileIndices) {
    if (cells[index] !== trackCell) {
      cells[index] = blockedCell;
    }
  }
  return { ...grid, cells };
}

/** The same grid with one tile marked as track, so a route may end on it (closing the first loop on its start). */
export function withTrackAt(grid: RouteGrid, tileIndex: number): RouteGrid {
  const cells = new Uint8Array(grid.cells);
  cells[tileIndex] = trackCell;
  return { ...grid, cells };
}

/** Free tiles next to (edge or corner) any of the given tiles. */
export function tilesAround(grid: RouteGrid, tileIndices: Iterable<number>): Set<number> {
  const around = new Set<number>();
  for (const index of tileIndices) {
    const column = index % grid.widthTiles;
    const row = Math.floor(index / grid.widthTiles);
    for (let rowStep = -1; rowStep <= 1; rowStep += 1) {
      for (let columnStep = -1; columnStep <= 1; columnStep += 1) {
        const neighbour = indexOfTileIn(grid.widthTiles, grid.heightTiles, { column: column + columnStep, row: row + rowStep });
        if (neighbour !== null && grid.cells[neighbour] === freeCell) {
          around.add(neighbour);
        }
      }
    }
  }
  return around;
}
