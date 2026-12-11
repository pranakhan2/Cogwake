// Grows patches of forest, rock, fertile soil and ore inland on an island.
// Each patch starts from a random grass tile and spreads to random
// neighbouring grass tiles until it is big enough.

import type { IslandGenerationSettings, TerrainKind, TerrainPatchSettings } from '../../game-data';
import { coordinatesOfIsland, type GenerationGrid, islandRoleAt, setTile, terrainAt } from './generationGrid';
import type { SeededRandom } from './SeededRandom';
import { chebyshevDistanceTiles, edgeNeighboursOf } from './tileMap';
import type { TileCoordinate } from './worldState';

/** A patch boxed in by other terrain stops early; this many fresh starts are allowed per planned patch. */
const patchStartsAllowedPerPlannedPatch = 3;

export function growTerrainPatches(
  grid: GenerationGrid,
  settings: IslandGenerationSettings,
  centre: TileCoordinate,
  random: SeededRandom,
): void {
  const canBecomePatch = (coordinate: TileCoordinate): boolean =>
    islandRoleAt(grid, coordinate) === settings.role &&
    terrainAt(grid, coordinate) === 'grass' &&
    chebyshevDistanceTiles(coordinate, centre) > settings.clearRadiusAroundCentreTiles;

  for (const patchSettings of settings.terrainPatches) {
    growPatchesOfOneTerrain(grid, patchSettings, canBecomePatch, settings, random);
  }
}

function growPatchesOfOneTerrain(
  grid: GenerationGrid,
  patchSettings: TerrainPatchSettings,
  canBecomePatch: (coordinate: TileCoordinate) => boolean,
  islandSettings: IslandGenerationSettings,
  random: SeededRandom,
): void {
  const tilesPerPatch = Math.ceil(patchSettings.minimumTiles / patchSettings.patchCount);
  const patchStartsAllowed = patchSettings.patchCount * patchStartsAllowedPerPlannedPatch;
  let tilesPlaced = 0;
  for (let patchStarts = 0; tilesPlaced < patchSettings.minimumTiles && patchStarts < patchStartsAllowed; patchStarts += 1) {
    const candidates = coordinatesOfIsland(grid, islandSettings.role).filter(canBecomePatch);
    if (candidates.length === 0) {
      return;
    }
    const patchSize = Math.min(tilesPerPatch, patchSettings.minimumTiles - tilesPlaced);
    tilesPlaced += growPatch(grid, random.pickFrom(candidates), patchSize, patchSettings.terrain, canBecomePatch, random);
  }
}

/** Spreads `terrain` from `start`; returns how many tiles it covered. */
function growPatch(
  grid: GenerationGrid,
  start: TileCoordinate,
  targetSize: number,
  terrain: TerrainKind,
  canBecomePatch: (coordinate: TileCoordinate) => boolean,
  random: SeededRandom,
): number {
  const frontier: TileCoordinate[] = [start];
  let grown = 0;
  while (frontier.length > 0 && grown < targetSize) {
    const [next] = frontier.splice(random.nextIntegerBelow(frontier.length), 1);
    if (next !== undefined && canBecomePatch(next)) {
      setTile(grid, next, terrain, islandRoleAt(grid, next));
      grown += 1;
      frontier.push(...edgeNeighboursOf(grid, next));
    }
  }
  return grown;
}
