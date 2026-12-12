// The shape of the leg the player drew, as the way back needs it: the
// straight line between its ends, how far the leg bulges to one side of
// that line, and how wide the finished circuit should be, so the way back
// can make it round-ish and long enough.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { tileOfIndexIn, type RouteGrid } from '../routing/routeGrid';

export interface DrawnLegShape {
  readonly start: { readonly column: number; readonly row: number };
  /** A unit step along the line from the drawn leg's start to its end, and that line's length. */
  readonly along: { readonly column: number; readonly row: number };
  readonly lineLengthTiles: number;
  /** A unit step square to the line between the ends; side +1 lies this way. */
  readonly sideways: { readonly column: number; readonly row: number };
  /** How far the drawn leg strays from the line between its ends, and to which side (+1, −1, or 0 if straight). */
  readonly bulgeTiles: number;
  readonly bulgeSide: number;
  /** How wide the circuit should be across the line between the ends. */
  readonly wantedWidthTiles: number;
}

export function drawnLegShape(grid: RouteGrid, drawn: readonly number[], settings: LoopRailwaySettings): DrawnLegShape {
  const tiles = drawn.map((index) => tileOfIndexIn(grid.widthTiles, index));
  const first = tiles[0] ?? { column: 0, row: 0 };
  const last = tiles[tiles.length - 1] ?? first;
  const along = { column: last.column - first.column, row: last.row - first.row };
  const lineLength = Math.hypot(along.column, along.row);
  const sideways = lineLength === 0 ? { column: 0, row: 1 } : { column: -along.row / lineLength, row: along.column / lineLength };
  let bulge = 0;
  for (const tile of tiles) {
    const across = (tile.column - first.column) * sideways.column + (tile.row - first.row) * sideways.row;
    if (Math.abs(across) > Math.abs(bulge)) {
      bulge = across;
    }
  }
  const circuits = settings.circuits;
  const byShare = Math.round(Math.max(lineLength, tiles.length / 2) * circuits.returnLegApartShare);
  // A loop round a straight leg is about twice its length plus twice its width: wide enough to reach the shortest loop.
  const forShortestLoop = Math.ceil((circuits.shortestFirstLoopTiles - 2 * (lineLength + 1)) / 2);
  const byShareWithinBounds = Math.min(Math.max(byShare, circuits.returnLegApartLeastTiles), circuits.returnLegApartMostTiles);
  const wantedWidthTiles = Math.max(byShareWithinBounds, forShortestLoop);
  return {
    start: first,
    along: lineLength === 0 ? { column: 1, row: 0 } : { column: along.column / lineLength, row: along.row / lineLength },
    lineLengthTiles: lineLength,
    sideways,
    bulgeTiles: Math.abs(bulge),
    bulgeSide: Math.abs(bulge) < 0.5 ? 0 : Math.sign(bulge),
    wantedWidthTiles,
  };
}

/**
 * The point the way back passes, `offsetTiles` to one side of the line
 * between the drawn leg's ends: beside its middle, or for a leg shorter than
 * the circuit is to be wide, beyond its end, so a short drag makes a square.
 */
export function farPointOf(shape: DrawnLegShape, side: number, offsetTiles: number): { column: number; row: number } {
  const alongTiles = shape.lineLengthTiles >= shape.wantedWidthTiles ? shape.lineLengthTiles / 2 : shape.wantedWidthTiles;
  return {
    column: Math.round(shape.start.column + shape.along.column * alongTiles + shape.sideways.column * side * offsetTiles),
    row: Math.round(shape.start.row + shape.along.row * alongTiles + shape.sideways.row * side * offsetTiles),
  };
}
