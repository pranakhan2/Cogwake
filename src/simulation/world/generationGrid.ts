// The scratch grid world generation paints on before it becomes a TileMap.

import type { IslandRole, TerrainKind } from '../../game-data';
import { allCoordinatesOf } from './tileMap';
import type { MapDimensions, TileCoordinate } from './worldState';

export interface GenerationGrid extends MapDimensions {
  /** Row-major, like TileMap.tiles. */
  readonly terrain: TerrainKind[];
  /** Which island each tile belongs to; null for ocean. Row-major. */
  readonly islandRole: (IslandRole | null)[];
}

export function createOceanGrid(dimensions: MapDimensions): GenerationGrid {
  const tileCount = dimensions.widthTiles * dimensions.heightTiles;
  return {
    widthTiles: dimensions.widthTiles,
    heightTiles: dimensions.heightTiles,
    terrain: new Array<TerrainKind>(tileCount).fill('ocean'),
    islandRole: new Array<IslandRole | null>(tileCount).fill(null),
  };
}

export function gridIndexOf(grid: MapDimensions, coordinate: TileCoordinate): number {
  return coordinate.row * grid.widthTiles + coordinate.column;
}

export function terrainAt(grid: GenerationGrid, coordinate: TileCoordinate): TerrainKind {
  return grid.terrain[gridIndexOf(grid, coordinate)] ?? 'ocean';
}

export function islandRoleAt(grid: GenerationGrid, coordinate: TileCoordinate): IslandRole | null {
  return grid.islandRole[gridIndexOf(grid, coordinate)] ?? null;
}

export function setTile(
  grid: GenerationGrid,
  coordinate: TileCoordinate,
  terrain: TerrainKind,
  islandRole: IslandRole | null,
): void {
  const index = gridIndexOf(grid, coordinate);
  grid.terrain[index] = terrain;
  grid.islandRole[index] = islandRole;
}

export function coordinatesOfIsland(grid: GenerationGrid, role: IslandRole): TileCoordinate[] {
  return allCoordinatesOf(grid).filter((coordinate) => islandRoleAt(grid, coordinate) === role);
}
