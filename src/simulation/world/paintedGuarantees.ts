// The coarse guarantees painted islands must meet before waterways and
// heights are added (see generateWorld): each island has its minimum
// terrain, the terrain the first depot needs near its centre, and harbour
// sites facing the other islands; islands are kept apart by open ocean and
// land stays off the map edge.

import type { IslandGenerationSettings, WorldGenerationSettings } from '../../game-data';
import { coordinatesOfIsland, type GenerationGrid, terrainAt } from './generationGrid';
import { harbourSitesFacing } from './harbourSites';
import { chebyshevDistanceTiles } from './tileMap';
import type { TileCoordinate } from './worldState';

export interface PlacedIsland {
  readonly settings: IslandGenerationSettings;
  readonly centre: TileCoordinate;
}

export function meetsPaintedGuarantees(
  grid: GenerationGrid,
  placedIslands: readonly PlacedIsland[],
  settings: WorldGenerationSettings,
): boolean {
  return (
    placedIslands.every((island) => hasMinimumTerrain(grid, island)) &&
    placedIslands.every((island) => hasTerrainNeededNearCentre(grid, island)) &&
    placedIslands.every((island) => hasHarbourSitesFacingOthers(grid, island, placedIslands)) &&
    islandsAreSeparatedByOcean(grid, placedIslands, settings.minimumOceanGapTiles) &&
    landStaysOffMapEdge(grid)
  );
}

function hasMinimumTerrain(grid: GenerationGrid, island: PlacedIsland): boolean {
  const islandTiles = coordinatesOfIsland(grid, island.settings.role);
  return island.settings.terrainPatches.every(
    (patch) => islandTiles.filter((coordinate) => terrainAt(grid, coordinate) === patch.terrain).length >= patch.minimumTiles,
  );
}

/** Each terrain whose first patch must start near the centre has a tile there. */
function hasTerrainNeededNearCentre(grid: GenerationGrid, island: PlacedIsland): boolean {
  const islandTiles = coordinatesOfIsland(grid, island.settings.role);
  return island.settings.terrainPatches.every((patch) => {
    const nearCentreTiles = patch.firstPatchWithinTilesOfCentre;
    return (
      nearCentreTiles === null ||
      islandTiles.some(
        (coordinate) =>
          terrainAt(grid, coordinate) === patch.terrain &&
          chebyshevDistanceTiles(coordinate, island.centre) <= nearCentreTiles,
      )
    );
  });
}

function hasHarbourSitesFacingOthers(
  grid: GenerationGrid,
  island: PlacedIsland,
  placedIslands: readonly PlacedIsland[],
): boolean {
  const islandTiles = coordinatesOfIsland(grid, island.settings.role);
  return island.settings.coast === 'cliff' || placedIslands
    .filter((other) => other !== island && other.settings.coast === 'shore')
    .every(
      (other) =>
        harbourSitesFacing(grid, islandTiles, island.centre, other.centre, (coordinate) => terrainAt(grid, coordinate))
          .length >= island.settings.minimumHarbourSitesFacingOtherIsland,
    );
}

/** Closest land of two different islands must have at least `minimumGapTiles` ocean tiles between. */
function islandsAreSeparatedByOcean(
  grid: GenerationGrid,
  placedIslands: readonly PlacedIsland[],
  minimumGapTiles: number,
): boolean {
  // The closest points of two islands always lie on their coasts, so only coast tiles need comparing.
  const tilesByIsland = placedIslands.map((island) => coordinatesOfIsland(grid, island.settings.role).filter((tile) => terrainAt(grid, tile) === island.settings.coast));
  return tilesByIsland.every((tiles, index) =>
    tilesByIsland.slice(index + 1).every((otherTiles) =>
      tiles.every((tile) => otherTiles.every((otherTile) => chebyshevDistanceTiles(tile, otherTile) > minimumGapTiles)),
    ),
  );
}

function landStaysOffMapEdge(grid: GenerationGrid): boolean {
  const lastColumn = grid.widthTiles - 1;
  const lastRow = grid.heightTiles - 1;
  for (let column = 0; column <= lastColumn; column += 1) {
    for (let row = 0; row <= lastRow; row += 1) {
      const onEdge = column === 0 || row === 0 || column === lastColumn || row === lastRow;
      if (onEdge && terrainAt(grid, { column, row }) !== 'ocean') {
        return false;
      }
    }
  }
  return true;
}
