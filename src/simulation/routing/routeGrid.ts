// The island as a route search sees it, worked out once per search: for
// each tile whether a new route may go there (free), what is there already
// (a road, water, track) and at what level. Track and roads each fill it in
// by their own rules (trackRouteGrid, roadRouteGrid); reading typed arrays
// keeps the search fast enough to run on every finger move.

import type { IslandId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';
import { allTileEdges, type TileEdge } from '../railway/tileSteps';

export const blockedCell = 0;
export const freeCell = 1;
export const roadCell = 2;
export const waterCell = 3;
export const trackCell = 4;
/** An existing road bridge's deck: a road may run along it, end to end. */
export const bridgeRoadCell = 5;

/** Which way a road runs over a tile, as far as track crossing it cares. */
export const noRoad = 0;
export const roadAlongRow = 1;
export const roadAlongColumn = 2;
export const roadBendOrJunction = 3;

export interface RouteGrid {
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly islandId: IslandId;
  /** One of the cell constants above, per tile, row by row. */
  readonly cells: Uint8Array;
  /** Ground level, or the level of existing track or road there. */
  readonly levels: Int16Array;
  readonly roadRuns: Uint8Array;
}

export function indexOfTileIn(widthTiles: number, heightTiles: number, tile: TileCoordinate): number | null {
  const inside = tile.column >= 0 && tile.row >= 0 && tile.column < widthTiles && tile.row < heightTiles;
  return inside ? tile.row * widthTiles + tile.column : null;
}

export function tileOfIndexIn(widthTiles: number, index: number): TileCoordinate {
  return { column: index % widthTiles, row: Math.floor(index / widthTiles) };
}

/** The neighbour across the edge (by its index in allTileEdges), or null off the map. */
export function neighbourIndex(widthTiles: number, heightTiles: number, index: number, heading: number): number | null {
  const column = index % widthTiles;
  const row = Math.floor(index / widthTiles);
  switch (allTileEdges[heading]) {
    case 'north':
      return row > 0 ? index - widthTiles : null;
    case 'south':
      return row < heightTiles - 1 ? index + widthTiles : null;
    case 'east':
      return column < widthTiles - 1 ? index + 1 : null;
    case 'west':
      return column > 0 ? index - 1 : null;
    default:
      return null;
  }
}

export function headingOf(edge: TileEdge): number {
  return allTileEdges.indexOf(edge);
}

/** The heading straight back the way a heading came. */
export function reverseHeading(heading: number): number {
  return (heading + 2) % allTileEdges.length;
}

/** True for east and west, along a row of tiles. */
export function runsAlongRow(heading: number): boolean {
  return allTileEdges[heading] === 'east' || allTileEdges[heading] === 'west';
}

export function indexOfKey(key: string, widthTiles: number, heightTiles: number): number | null {
  const [column, row] = key.split(',').map(Number);
  return column === undefined || row === undefined ? null : indexOfTileIn(widthTiles, heightTiles, { column, row });
}
