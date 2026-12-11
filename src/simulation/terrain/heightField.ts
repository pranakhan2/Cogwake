// The height of every tile, as whole levels: 0 at the shore, rising inland
// to low hills. Plain data, so it can live in the GameState and be saved.
// The 3D world draws the same levels (times levelHeightWorldUnits) that the
// railway rules read.

import { isInsideMap } from '../world/tileMap';
import type { MapDimensions, TileCoordinate } from '../world/worldState';

export interface HeightField extends MapDimensions {
  /** Row-major, like TileMap.tiles: the level at (column, row) is `levels[row * widthTiles + column]`. */
  readonly levels: number[];
}

export function createLevelHeightField(dimensions: MapDimensions, level = 0): HeightField {
  return {
    widthTiles: dimensions.widthTiles,
    heightTiles: dimensions.heightTiles,
    levels: new Array<number>(dimensions.widthTiles * dimensions.heightTiles).fill(level),
  };
}

/** The level of a tile; tiles off the map count as sea level. */
export function heightLevelAt(field: HeightField, coordinate: TileCoordinate): number {
  if (!isInsideMap(field, coordinate)) {
    return 0;
  }
  return field.levels[coordinate.row * field.widthTiles + coordinate.column] ?? 0;
}

export function setHeightLevel(field: HeightField, coordinate: TileCoordinate, level: number): void {
  if (isInsideMap(field, coordinate)) {
    field.levels[coordinate.row * field.widthTiles + coordinate.column] = level;
  }
}
