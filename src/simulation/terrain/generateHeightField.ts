// Seeded, deterministic heights for a generated tile map.
//
// 1. The land rises gently inland from every shore and riverbank, one level
//    every few tiles, up to a low plateau.
// 2. Each island gets a few broad hills (see hills), crested on rock where
//    there is some, and rock everywhere stands a level higher.
// 3. Levels are rounded to whole numbers; water and every land tile touching
//    water are level 0.
// 4. No two neighbouring land tiles (corners included) differ by more than
//    largestStepBetweenNeighboursLevels: higher tiles are lowered until that
//    holds. A step of two remains on steep hillsides, too steep for track.
// 5. An island on a mesa is lifted whole, rim and all.

import { terrainHeightSettings, type IslandHeightSettings, type TerrainHeightSettings } from '../../game-data/terrainHeights';
import type { IslandId } from '../entityIds';
import { SeededRandom } from '../world/SeededRandom';
import { allCoordinatesOf, allNeighboursOf, tileAt } from '../world/tileMap';
import type { Island, TileCoordinate, TileMap } from '../world/worldState';
import { createLevelHeightField, heightLevelAt, setHeightLevel, type HeightField } from './heightField';
import { chooseHills, hillRiseAt, type Hill } from './hills';
import { isWaterTile, stepsToWater } from './waterDistance';

/** Heights draw from their own random stream, so changing them never changes the coastline or terrain. */
const heightStreamMixer = 0x27d4eb2f;

export function generateHeightField(
  map: TileMap,
  islands: Readonly<Record<IslandId, Island>>,
  seed: number,
  settings: TerrainHeightSettings = terrainHeightSettings,
): HeightField {
  const waterSteps = stepsToWater(map);
  const hillsByIsland = chooseHillsForIslands(map, islands, waterSteps, seed, settings);
  const plainsLimits = plainsLimitByIsland(islands, settings);
  const field = createLevelHeightField(map);
  for (const coordinate of allCoordinatesOf(map)) {
    setHeightLevel(field, coordinate, roundedLevelAt(map, coordinate, waterSteps, hillsByIsland, plainsLimits, settings));
  }
  limitStepsBetweenNeighbours(map, field, settings.largestStepBetweenNeighboursLevels);
  standMesasUp(map, islands, field, settings);
  return field;
}

/** Lifts every land tile of an island that stands on a mesa, its rim included, so it meets the sea in cliffs. */
function standMesasUp(map: TileMap, islands: Readonly<Record<IslandId, Island>>, field: HeightField, settings: TerrainHeightSettings): void {
  const levelsByIsland = new Map(Object.values(islands).map((island) => [island.id, settingsForIsland(settings, island)?.standsOnLevels ?? 0]));
  for (const coordinate of allCoordinatesOf(map)) {
    const islandId = tileAt(map, coordinate)?.islandId ?? null;
    const standsOnLevels = islandId === null ? 0 : (levelsByIsland.get(islandId) ?? 0);
    if (standsOnLevels > 0) {
      setHeightLevel(field, coordinate, heightLevelAt(field, coordinate) + standsOnLevels);
    }
  }
}

function chooseHillsForIslands(
  map: TileMap,
  islands: Readonly<Record<IslandId, Island>>,
  waterSteps: readonly number[],
  seed: number,
  settings: TerrainHeightSettings,
): Map<IslandId, Hill[]> {
  const hillsByIsland = new Map<IslandId, Hill[]>();
  Object.values(islands).forEach((island, islandIndex) => {
    const islandSettings = settingsForIsland(settings, island);
    if (islandSettings === null) {
      return;
    }
    const random = new SeededRandom((seed ^ heightStreamMixer) + islandIndex * 0x9e3779b9);
    const crestCandidates = allCoordinatesOf(map).filter(
      (coordinate) =>
        tileAt(map, coordinate)?.islandId === island.id &&
        (waterSteps[coordinate.row * map.widthTiles + coordinate.column] ?? 0) >=
          islandSettings.hills.crestMinimumTilesFromWater,
    );
    const rockCandidates = crestCandidates.filter((coordinate) => tileAt(map, coordinate)?.terrain === 'rock');
    hillsByIsland.set(island.id, chooseHills(crestCandidates, rockCandidates, islandSettings.hills, random));
  });
  return hillsByIsland;
}

export function settingsForIsland(settings: TerrainHeightSettings, island: Island): IslandHeightSettings | null {
  return settings.islands.find((islandSettings) => islandSettings.role === island.role) ?? null;
}

/** How high each island's land rises away from its hills; low islands set a limit of their own. */
function plainsLimitByIsland(islands: Readonly<Record<IslandId, Island>>, settings: TerrainHeightSettings): Map<IslandId, number> {
  return new Map(
    Object.values(islands).map((island) => [island.id, settingsForIsland(settings, island)?.highestLevelAwayFromHills ?? settings.highestLevelAwayFromHills]),
  );
}

function roundedLevelAt(
  map: TileMap,
  coordinate: TileCoordinate,
  waterSteps: readonly number[],
  hillsByIsland: ReadonlyMap<IslandId, readonly Hill[]>,
  plainsLimits: ReadonlyMap<IslandId, number>,
  settings: TerrainHeightSettings,
): number {
  const tile = tileAt(map, coordinate);
  if (tile === null || isWaterTile(map, coordinate) || touchesWater(map, coordinate)) {
    return 0;
  }
  const stepsInland = (waterSteps[coordinate.row * map.widthTiles + coordinate.column] ?? 1) - 1;
  const plainsLimit = (tile.islandId === null ? undefined : plainsLimits.get(tile.islandId)) ?? settings.highestLevelAwayFromHills;
  const plainsLevel = Math.min(plainsLimit, stepsInland / settings.tilesInlandPerLevel);
  const hills = tile.islandId === null ? [] : (hillsByIsland.get(tile.islandId) ?? []);
  const hillLevels = hills.reduce((sum, hill) => sum + hillRiseAt(hill, coordinate), 0);
  const rockLevels = tile.terrain === 'rock' ? settings.rockRiseLevels : 0;
  return Math.min(settings.highestLevel, Math.max(0, Math.round(plainsLevel + hillLevels + rockLevels)));
}

function touchesWater(map: TileMap, coordinate: TileCoordinate): boolean {
  return allNeighboursOf(map, coordinate).some((neighbour) => isWaterTile(map, neighbour));
}

/** Lowers tiles until no land tile stands more than `largestStep` above a land neighbour. */
function limitStepsBetweenNeighbours(map: TileMap, field: HeightField, largestStep: number): void {
  const landTiles = allCoordinatesOf(map).filter((coordinate) => !isWaterTile(map, coordinate));
  for (let changed = true; changed; ) {
    changed = false;
    for (const coordinate of landTiles) {
      const lowestAllowed = Math.min(
        ...allNeighboursOf(map, coordinate)
          .filter((neighbour) => !isWaterTile(map, neighbour))
          .map((neighbour) => heightLevelAt(field, neighbour) + largestStep),
      );
      if (heightLevelAt(field, coordinate) > lowestAllowed) {
        setHeightLevel(field, coordinate, lowestAllowed);
        changed = true;
      }
    }
  }
}
