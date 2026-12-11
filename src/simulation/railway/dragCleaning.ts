// Turns the tiles a finger or mouse passed over into a clean tile-to-tile
// route, forgiving the usual imprecision of a drag without ever sending the
// track somewhere the player did not go:
// - the same tile reported twice in a row counts once;
// - tiles skipped by a quick drag are filled in along the straight line
//   between the two tiles reported, the way the pointer actually went
//   (an exact diagonal carries on the way the drag was already heading);
// - a short wiggle that doubles back to a tile left a moment ago is cut out,
//   as if the player had never wavered. A longer detour back onto the drag is
//   kept, and planning refuses it as track crossing itself.
// A drag that ends on the tile it began from is kept closed: that is a loop.

import type { TileCoordinate } from '../world/worldState';
import { areEdgeNeighbours, copyTile, sameTile, tileKey } from './tileSteps';

export function cleanDrag(drawnTiles: readonly TileCoordinate[], longestWiggleTiles: number): TileCoordinate[] {
  const withoutRepeats = drawnTiles.filter((tile, index) => !sameTile(tile, drawnTiles[index - 1]));
  return removeWiggles(fillSkippedTiles(withoutRepeats), longestWiggleTiles);
}

function fillSkippedTiles(tiles: readonly TileCoordinate[]): TileCoordinate[] {
  const filled: TileCoordinate[] = [];
  for (const tile of tiles) {
    const previous = filled[filled.length - 1];
    if (previous !== undefined && !areEdgeNeighbours(previous, tile)) {
      const heading = previous === undefined ? null : headingOfLastStep(filled);
      filled.push(...tilesAlongLine(previous, tile, heading));
    }
    filled.push(copyTile(tile));
  }
  return filled;
}

/** The tiles strictly between `from` and `to` along the straight line joining them, in edge steps. */
export function tilesAlongLine(
  from: TileCoordinate,
  to: TileCoordinate,
  heading: 'alongRow' | 'alongColumn' | null,
): TileCoordinate[] {
  const columnSign = Math.sign(to.column - from.column);
  const rowSign = Math.sign(to.row - from.row);
  const between: TileCoordinate[] = [];
  let current = from;
  let lastStep = heading;
  while (Math.abs(to.column - current.column) + Math.abs(to.row - current.row) > 1) {
    const byColumn = { column: current.column + columnSign, row: current.row };
    const byRow = { column: current.column, row: current.row + rowSign };
    const columnMiss = columnSign === 0 ? Number.POSITIVE_INFINITY : distanceFromLine(from, to, byColumn);
    const rowMiss = rowSign === 0 ? Number.POSITIVE_INFINITY : distanceFromLine(from, to, byRow);
    const stepAlongRow = columnMiss < rowMiss || (columnMiss === rowMiss && lastStep !== 'alongColumn');
    current = stepAlongRow ? byColumn : byRow;
    lastStep = stepAlongRow ? 'alongRow' : 'alongColumn';
    between.push(current);
  }
  return between;
}

function distanceFromLine(from: TileCoordinate, to: TileCoordinate, point: TileCoordinate): number {
  return Math.abs((to.column - from.column) * (point.row - from.row) - (to.row - from.row) * (point.column - from.column));
}

function headingOfLastStep(tiles: readonly TileCoordinate[]): 'alongRow' | 'alongColumn' | null {
  const last = tiles[tiles.length - 1];
  const beforeLast = tiles[tiles.length - 2];
  if (last === undefined || beforeLast === undefined) {
    return null;
  }
  return last.row === beforeLast.row ? 'alongRow' : 'alongColumn';
}

function removeWiggles(tiles: readonly TileCoordinate[], longestWiggleTiles: number): TileCoordinate[] {
  const kept: TileCoordinate[] = [];
  tiles.forEach((tile, index) => {
    const earlierIndex = kept.findIndex((keptTile) => sameTile(keptTile, tile));
    const closesLoop = earlierIndex === 0 && index === tiles.length - 1 && kept.length >= 4;
    const isShortWiggle = earlierIndex >= 0 && kept.length - 1 - earlierIndex <= longestWiggleTiles;
    if (isShortWiggle && !closesLoop) {
      kept.length = earlierIndex + 1;
      return;
    }
    kept.push(tile);
  });
  return kept;
}

/** The first tile a cleaned drag visits a second time (other than closing a loop on its first tile), if any. */
export function firstRevisitedTile(tiles: readonly TileCoordinate[]): TileCoordinate | null {
  const seen = new Set<string>();
  for (const [index, tile] of tiles.entries()) {
    const closesLoop = index === tiles.length - 1 && sameTile(tile, tiles[0]);
    if (seen.has(tileKey(tile)) && !closesLoop) {
      return tile;
    }
    seen.add(tileKey(tile));
  }
  return null;
}
