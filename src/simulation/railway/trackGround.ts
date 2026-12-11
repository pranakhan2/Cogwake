// The ground track is laid on: the tile map, its heights, and later the
// roads and tiles promised to building jobs. Planning reads only this and
// the railways, never the whole GameState.

import type { IslandId } from '../entityIds';
import { heightLevelAt, type HeightField } from '../terrain/heightField';
import { tileAt } from '../world/tileMap';
import type { TileCoordinate, TileMap } from '../world/worldState';

/** Which way a road runs over a tile, for level crossings. Roads come later. */
export type RoadAlignment = 'straightAlongRow' | 'straightAlongColumn' | 'bendOrJunction';

export interface TrackGround {
  readonly map: TileMap;
  readonly heights: HeightField;
  /** The road on a tile, if any. Leave out until roads exist. */
  readonly roadAt?: (tile: TileCoordinate) => RoadAlignment | null;
  /** Tiles already promised to building jobs (as tileKey strings), which new track may not take. */
  readonly reservedTileKeys?: ReadonlySet<string>;
}

export function isWater(ground: TrackGround, tile: TileCoordinate): boolean {
  const mapTile = tileAt(ground.map, tile);
  return mapTile !== null && mapTile.terrain === 'ocean';
}

/** The island a land tile belongs to; null for water and tiles off the map. */
export function islandOfLand(ground: TrackGround, tile: TileCoordinate): IslandId | null {
  const mapTile = tileAt(ground.map, tile);
  return mapTile === null || mapTile.terrain === 'ocean' ? null : mapTile.islandId;
}

export function hasBuilding(ground: TrackGround, tile: TileCoordinate): boolean {
  return (tileAt(ground.map, tile)?.buildingId ?? null) !== null;
}

export function groundLevel(ground: TrackGround, tile: TileCoordinate): number {
  return heightLevelAt(ground.heights, tile);
}
