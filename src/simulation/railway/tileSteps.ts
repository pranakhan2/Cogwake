// Small helpers for stepping between tiles across their edges, which is the
// only way track runs.

import type { TileCoordinate } from '../world/worldState';

export type TileEdge = 'north' | 'east' | 'south' | 'west';

const stepByEdge: Readonly<Record<TileEdge, TileCoordinate>> = {
  north: { column: 0, row: -1 },
  east: { column: 1, row: 0 },
  south: { column: 0, row: 1 },
  west: { column: -1, row: 0 },
};

const oppositeEdges: Readonly<Record<TileEdge, TileEdge>> = { north: 'south', east: 'west', south: 'north', west: 'east' };

export const allTileEdges: readonly TileEdge[] = ['north', 'east', 'south', 'west'];

/** A stable string for a tile, for maps and sets: "column,row". */
export function tileKey(tile: TileCoordinate): string {
  return `${tile.column},${tile.row}`;
}

export function sameTile(first: TileCoordinate | undefined, second: TileCoordinate | undefined): boolean {
  return first !== undefined && second !== undefined && first.column === second.column && first.row === second.row;
}

export function areEdgeNeighbours(first: TileCoordinate, second: TileCoordinate): boolean {
  return Math.abs(first.column - second.column) + Math.abs(first.row - second.row) === 1;
}

/** The edge of `from` that `to` lies across, or null if they are not edge neighbours. */
export function edgeTowards(from: TileCoordinate, to: TileCoordinate): TileEdge | null {
  return allTileEdges.find((edge) => sameTile(stepFrom(from, edge), to)) ?? null;
}

export function stepFrom(tile: TileCoordinate, edge: TileEdge): TileCoordinate {
  return { column: tile.column + stepByEdge[edge].column, row: tile.row + stepByEdge[edge].row };
}

export function oppositeEdge(edge: TileEdge): TileEdge {
  return oppositeEdges[edge];
}

export function stepVector(edge: TileEdge): TileCoordinate {
  return stepByEdge[edge];
}

/** True if three tiles in a row lie on one straight line. */
export function areInStraightLine(before: TileCoordinate, middle: TileCoordinate, after: TileCoordinate): boolean {
  return (before.column === middle.column && middle.column === after.column) || (before.row === middle.row && middle.row === after.row);
}

export function copyTile(tile: TileCoordinate): TileCoordinate {
  return { column: tile.column, row: tile.row };
}
