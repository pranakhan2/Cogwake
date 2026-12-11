// Seeded, deterministic generation of the vertical-slice world: a home island
// and an iron island separated by open ocean. Generation checks its own
// guarantees (terrain amounts, the terrain the first depot needs within its
// reach, harbour sites, the ocean gap) and, if one is missed, tries again
// with a seed derived from the original.

import type { GameData, IslandGenerationSettings, IslandRole, WorldGenerationSettings } from '../../game-data';
import type { IslandId } from '../entityIds';
import { fillEnclosedLakes, markShores, raiseIsland } from './coastline';
import { coordinatesOfIsland, createOceanGrid, type GenerationGrid, terrainAt } from './generationGrid';
import { harbourSitesFacing } from './harbourSites';
import { SeededRandom } from './SeededRandom';
import { growTerrainPatches } from './terrainPatches';
import { chebyshevDistanceTiles } from './tileMap';
import type { Island, Tile, TileCoordinate, TileMap } from './worldState';

export interface GeneratedWorld {
  readonly map: TileMap;
  readonly islands: Record<IslandId, Island>;
}

interface PlacedIsland {
  readonly settings: IslandGenerationSettings;
  readonly centre: TileCoordinate;
}

/** There is one island per role in the slice, so the role makes a readable, stable id. */
export function islandIdFor(role: IslandRole): IslandId {
  return `island-${role}`;
}

export function generateWorld(seed: number, data: GameData): GeneratedWorld {
  const settings = data.worldGeneration;
  for (let attempt = 0; attempt < settings.maximumGenerationAttempts; attempt += 1) {
    const random = new SeededRandom(seedForAttempt(seed, attempt));
    const grid = createOceanGrid({ widthTiles: settings.mapWidthTiles, heightTiles: settings.mapHeightTiles });
    const placedIslands = settings.islands.map((islandSettings) => ({
      settings: islandSettings,
      centre: chooseIslandCentre(islandSettings, settings, random),
    }));
    paintIslands(grid, placedIslands, random);
    if (meetsAllGuarantees(grid, placedIslands, settings)) {
      return toGeneratedWorld(grid, placedIslands, data);
    }
  }
  throw new Error(`World generation failed for seed ${seed}; loosen worldGenerationSettings.`);
}

/** Attempt 0 uses the seed itself, so a seed that works is never altered. */
function seedForAttempt(seed: number, attempt: number): number {
  const goldenRatioStep = 0x9e3779b9;
  return (seed + Math.imul(attempt, goldenRatioStep)) >>> 0;
}

function chooseIslandCentre(
  islandSettings: IslandGenerationSettings,
  worldSettings: WorldGenerationSettings,
  random: SeededRandom,
): TileCoordinate {
  const jitter = () => random.nextBetween(-islandSettings.centreJitterTiles, islandSettings.centreJitterTiles);
  return {
    column: Math.round(worldSettings.mapWidthTiles * islandSettings.centreFractionOfMapWidth + jitter()),
    row: Math.round(worldSettings.mapHeightTiles * islandSettings.centreFractionOfMapHeight + jitter()),
  };
}

function paintIslands(grid: GenerationGrid, placedIslands: readonly PlacedIsland[], random: SeededRandom): void {
  for (const island of placedIslands) {
    raiseIsland(grid, island.settings, island.centre, random);
  }
  fillEnclosedLakes(grid);
  markShores(grid);
  for (const island of placedIslands) {
    growTerrainPatches(grid, island.settings, island.centre, random);
  }
}

function meetsAllGuarantees(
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
  return placedIslands
    .filter((other) => other !== island)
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
  const tilesByIsland = placedIslands.map((island) => coordinatesOfIsland(grid, island.settings.role));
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

function toGeneratedWorld(
  grid: GenerationGrid,
  placedIslands: readonly PlacedIsland[],
  data: GameData,
): GeneratedWorld {
  const tiles: Tile[] = grid.terrain.map((terrain, index) => {
    const role = grid.islandRole[index] ?? null;
    return { terrain, islandId: role === null ? null : islandIdFor(role), buildingId: null };
  });
  const islands: Record<IslandId, Island> = {};
  for (const island of placedIslands) {
    const id = islandIdFor(island.settings.role);
    islands[id] = {
      id,
      role: island.settings.role,
      name: data.islands[island.settings.role].displayName,
      centreTile: island.centre,
      settlerArrivalProgress: 0,
    };
  }
  return { map: { widthTiles: grid.widthTiles, heightTiles: grid.heightTiles, tiles }, islands };
}
