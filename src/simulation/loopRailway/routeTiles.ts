// Small helpers for routes held as grid tile indices (see routing/routeGrid):
// the heading of a step, and turning indices back into tiles and edges.

import { noHeading } from '../routing/headingSearch';
import { tileOfIndexIn } from '../routing/routeGrid';
import { allTileEdges, edgeTowards, type TileEdge } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';

/** The heading of the step from one tile index to its edge neighbour, or noHeading if there is no such step. */
export function headingBetween(widthTiles: number, from: number | undefined, to: number): number {
  if (from === undefined) {
    return noHeading;
  }
  const step = to - from;
  if (step === -widthTiles) {
    return 0;
  }
  if (step === 1) {
    return 1;
  }
  if (step === widthTiles) {
    return 2;
  }
  return step === -1 ? 3 : noHeading;
}

export function tilesOfIndices(widthTiles: number, indices: readonly number[]): TileCoordinate[] {
  return indices.map((index) => tileOfIndexIn(widthTiles, index));
}

/** The edge of `from` that `to` lies across; the tiles must be edge neighbours. */
export function edgeBetween(from: TileCoordinate, to: TileCoordinate): TileEdge {
  return edgeTowards(from, to) ?? allTileEdges[0] ?? 'north';
}
