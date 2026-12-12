// Following the finger. A drawn route is steered by the points the finger
// passed: each tile costs a little more the further it lies from the line
// through them (up to a cap), so of two routes much alike the one nearer the
// drag wins, and the player chooses which side of a lake or hill to go by
// dragging that way. With no points between the ends there is no pull: the
// straight line between the ends would only tempt the route into a
// staircase.

import type { RouteDrawingSettings } from '../../game-data/routeDrawing';
import type { TileCoordinate } from '../world/worldState';

/** The extra cost of each tile (row by row), or null when there is nothing to follow. */
export function fingerPullOf(
  widthTiles: number,
  heightTiles: number,
  from: TileCoordinate,
  through: readonly TileCoordinate[],
  to: TileCoordinate,
  settings: RouteDrawingSettings,
): Float32Array | null {
  if (through.length === 0 || settings.fingerPullPerTileAway === 0) {
    return null;
  }
  const points = [from, ...through, to];
  const pull = new Float32Array(widthTiles * heightTiles);
  for (let row = 0; row < heightTiles; row += 1) {
    for (let column = 0; column < widthTiles; column += 1) {
      const away = Math.min(distanceToPolyline(points, column, row), settings.fingerPullFarthestTiles);
      pull[row * widthTiles + column] = away * settings.fingerPullPerTileAway;
    }
  }
  return pull;
}

function distanceToPolyline(points: readonly TileCoordinate[], column: number, row: number): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    if (start !== undefined && end !== undefined) {
      nearest = Math.min(nearest, distanceToSegment(start, end, column, row));
    }
  }
  return nearest;
}

function distanceToSegment(start: TileCoordinate, end: TileCoordinate, column: number, row: number): number {
  const alongColumn = end.column - start.column;
  const alongRow = end.row - start.row;
  const lengthSquared = alongColumn * alongColumn + alongRow * alongRow;
  const share = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((column - start.column) * alongColumn + (row - start.row) * alongRow) / lengthSquared));
  return Math.hypot(column - (start.column + share * alongColumn), row - (start.row + share * alongRow));
}
