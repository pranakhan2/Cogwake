// "The land" in docs/GAME_DESIGN.md section 8: the home island is cut by a river
// from sea to sea, the iron island has a narrow inlet; both are narrow enough
// to bridge, keep clear of the island centre and leave the terrain the first
// buildings need.

import { describe, expect, it } from 'vitest';
import { terrainHeightSettings } from '../../src/game-data/terrainHeights';
import type { TerrainKind } from '../../src/game-data';
import { carveWaterways } from '../../src/simulation/terrain/waterways';
import { isWaterTile, stepsToWater } from '../../src/simulation/terrain/waterDistance';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { allCoordinatesOf, edgeNeighboursOf, tileAt } from '../../src/simulation/world/tileMap';
import type { TileCoordinate, TileMap } from '../../src/simulation/world/worldState';
import { generatedLand, homeIslandId, ironIslandId, testSeeds } from './generatedLand';

const seeds = testSeeds.slice(0, 20);
/** The land the river cuts off must be enough to build on, not a sliver. */
const smallestCutOffLandTiles = 20;

/** Sizes of the edge-connected pieces of an island's land, largest first. */
function landPieceSizes(map: TileMap, islandId: string): number[] {
  const key = (tile: TileCoordinate) => tile.row * map.widthTiles + tile.column;
  const land = allCoordinatesOf(map).filter((tile) => tileAt(map, tile)?.islandId === islandId);
  const seen = new Set<number>();
  const sizes: number[] = [];
  for (const start of land) {
    if (seen.has(key(start))) continue;
    seen.add(key(start));
    const queue = [start];
    for (let index = 0; index < queue.length; index += 1) {
      for (const neighbour of edgeNeighboursOf(map, queue[index] ?? start)) {
        if (!seen.has(key(neighbour)) && tileAt(map, neighbour)?.islandId === islandId) {
          seen.add(key(neighbour));
          queue.push(neighbour);
        }
      }
    }
    sizes.push(queue.length);
  }
  return sizes.sort((first, second) => second - first);
}

function touchesSeaBefore(uncarved: TileMap, tile: TileCoordinate): boolean {
  return edgeNeighboursOf(uncarved, tile).some((neighbour) => isWaterTile(uncarved, neighbour));
}

describe('waterways', () => {
  it('are carved the same way for the same seed', () => {
    const land = generatedLand(seeds[0] ?? 1);
    expect(carveWaterways(land.uncarvedMap, land.game.islands, land.landSeed).waterways).toEqual(land.waterways);
  });

  it.each(seeds)('a river crosses the home island from sea to sea and splits its land in two (seed %i)', (seed) => {
    const { map, uncarvedMap, waterways } = generatedLand(seed);
    const river = waterways.find((waterway) => waterway.islandId === homeIslandId);
    expect(river?.settings.kind).toBe('river');
    const tiles = river?.waterTiles ?? [];
    expect(touchesSeaBefore(uncarvedMap, tiles[0] ?? { column: 0, row: 0 })).toBe(true);
    expect(touchesSeaBefore(uncarvedMap, tiles[tiles.length - 1] ?? { column: 0, row: 0 })).toBe(true);
    const [, second = 0] = landPieceSizes(map, homeIslandId);
    expect(second).toBeGreaterThanOrEqual(smallestCutOffLandTiles);
  });

  it.each(seeds)('the iron island has an inlet from the sea reaching inland (seed %i)', (seed) => {
    const { uncarvedMap, waterways } = generatedLand(seed);
    const inlet = waterways.find((waterway) => waterway.islandId === ironIslandId);
    expect(inlet?.settings.kind).toBe('inlet');
    const tiles = inlet?.waterTiles ?? [];
    expect(touchesSeaBefore(uncarvedMap, tiles[0] ?? { column: 0, row: 0 })).toBe(true);
    const stepsInland = stepsToWater(uncarvedMap);
    expect(Math.max(...tiles.map((tile) => stepsInland[tile.row * uncarvedMap.widthTiles + tile.column] ?? 0))).toBeGreaterThanOrEqual(3);
  });

  it.each(seeds)('stay clear of island centres and the depot, are one tile wide, and leave the terrain buildings need (seed %i)', (seed) => {
    const { game, map, waterways } = generatedLand(seed);
    for (const waterway of waterways) {
      const centre = game.islands[waterway.islandId]?.centreTile ?? { column: 0, row: 0 };
      for (const tile of waterway.waterTiles) {
        expect(Math.hypot(tile.column - centre.column, tile.row - centre.row)).toBeGreaterThan(waterway.settings.clearanceFromCentreTiles);
        expect(tileAt(map, tile)).toEqual({ terrain: 'ocean', islandId: null, buildingId: null });
      }
      expect(waterway.settings.widthTiles).toBe(1);
    }
    const depot = Object.values(game.buildings)[0];
    expect(depot).toBeDefined();
    expect(tileAt(map, depot?.tile ?? { column: 0, row: 0 })?.buildingId).toBe(depot?.id);
    const terrainOn = (islandId: string) => new Set(allCoordinatesOf(map).map((tile) => tileAt(map, tile)).filter((tile) => tile?.islandId === islandId).map((tile) => tile?.terrain));
    const needed: Record<string, TerrainKind[]> = { [homeIslandId]: ['forest', 'rock', 'fertileSoil', 'grass'], [ironIslandId]: ['ironOreDeposit', 'rock', 'forest'], [islandIdFor('coal')]: ['coalSeam', 'rock', 'forest'] };
    for (const [islandId, kinds] of Object.entries(needed)) {
      kinds.forEach((kind) => expect(terrainOn(islandId).has(kind)).toBe(true));
    }
    // The sky island, on its cliffs, has none.
    expect(terrainHeightSettings.islands.map((island) => island.waterway?.widthTiles ?? null)).toEqual([1, 1, 1, 1, 1, null]);
  });
});
