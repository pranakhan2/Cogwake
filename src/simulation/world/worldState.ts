// GameState types for the ground itself: the tile map and its islands.

import type { IslandRole, TerrainKind } from '../../game-data';
import type { BuildingId, IslandId } from '../entityIds';

/** A whole tile, by column (x, eastwards on the map) and row (y, southwards). */
export interface TileCoordinate {
  readonly column: number;
  readonly row: number;
}

/**
 * A point on the map in tile units, which may lie between tile centres.
 * (column, row) = (3, 4) is the centre of tile (3, 4); (3.5, 4) is the edge
 * between it and tile (4, 4). Moving things (workers, trains, ships) use this.
 */
export interface WorldPosition {
  readonly column: number;
  readonly row: number;
}

export interface Tile {
  readonly terrain: TerrainKind;
  /** The island this tile belongs to; null for ocean. Shore tiles belong to their island. */
  readonly islandId: IslandId | null;
  /** The building standing on this tile, if any. Buildings occupy exactly one tile. */
  buildingId: BuildingId | null;
}

export interface MapDimensions {
  readonly widthTiles: number;
  readonly heightTiles: number;
}

export interface TileMap extends MapDimensions {
  /** Row-major: the tile at (column, row) is `tiles[row * widthTiles + column]`. */
  readonly tiles: Tile[];
}

export interface Island {
  readonly id: IslandId;
  readonly role: IslandRole;
  readonly name: string;
  /** The tile nearest the island's middle; the home depot is placed close to it. */
  readonly centreTile: TileCoordinate;
  /**
   * How far the island is towards its next settler, from 0 to 1 (see
   * population/settlementSystem). Grows only while settlers may come.
   */
  settlerArrivalProgress: number;
}
