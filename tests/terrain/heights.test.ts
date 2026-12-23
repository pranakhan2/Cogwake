// "The land" in docs/GAME_DESIGN.md section 8: islands rise from level 0 at the
// shore to gentle plains with a few hills reaching the top level, rock stands
// higher, and neighbouring tiles never jump more than the largest step. The
// heights are seeded and deterministic.

import { describe, expect, it } from 'vitest';
import { terrainHeightSettings } from '../../src/game-data/terrainHeights';
import { generateHeightField } from '../../src/simulation/terrain/generateHeightField';
import { heightLevelAt } from '../../src/simulation/terrain/heightField';
import { isWaterTile } from '../../src/simulation/terrain/waterDistance';
import { allCoordinatesOf, allNeighboursOf, edgeNeighboursOf, tileAt } from '../../src/simulation/world/tileMap';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import type { TileCoordinate, TileMap } from '../../src/simulation/world/worldState';
import { generatedLand, homeIslandId, ironIslandId, testSeeds } from './generatedLand';

const seeds = testSeeds.slice(0, 12);

describe('land heights', () => {
  it('are the same for the same seed and differ between seeds', () => {
    const land = generatedLand(seeds[0] ?? 1);
    expect(generateHeightField(land.map, land.game.islands, land.landSeed).levels).toEqual(land.heights.levels);
    expect(generatedLand(seeds[1] ?? 2).heights.levels).not.toEqual(land.heights.levels);
  });

  /** What the land of a tile's island is lifted by: nothing, but for the sky island on its cliffs. */
  function standsOn(map: TileMap, tile: TileCoordinate): number {
    const islandId = tileAt(map, tile)?.islandId;
    return terrainHeightSettings.islands.find((island) => islandIdFor(island.role) === islandId)?.standsOnLevels ?? 0;
  }

  it.each(seeds)('keep water and the tiles beside it at level 0, or at the top of the cliffs, and stay within the top level (seed %i)', (seed) => {
    const { map, heights } = generatedLand(seed);
    // Gathered and checked once: an expectation for every tile of the map is slow.
    const wrong = allCoordinatesOf(map).filter((coordinate) => {
      const level = heightLevelAt(heights, coordinate) - standsOn(map, coordinate);
      const besideWater = [coordinate, ...edgeNeighboursOf(map, coordinate)].some((tile) => isWaterTile(map, tile));
      const isWithinLevels = level >= 0 && level <= terrainHeightSettings.highestLevel;
      return !isWithinLevels || (besideWater && level !== 0);
    });
    expect(wrong).toEqual([]);
  });

  it.each(seeds)('never step more than two levels between neighbours, diagonals included, but for the cliffs down to the sea (seed %i)', (seed) => {
    const { map, heights } = generatedLand(seed);
    const tooSteep = allCoordinatesOf(map).filter((coordinate) =>
      allNeighboursOf(map, coordinate).some(
        (neighbour) =>
          standsOn(map, coordinate) === standsOn(map, neighbour) &&
          Math.abs(heightLevelAt(heights, coordinate) - heightLevelAt(heights, neighbour)) > terrainHeightSettings.largestStepBetweenNeighboursLevels,
      ),
    );
    expect(tooSteep).toEqual([]);
  });

  it('give every island hills of level 3 or more, steep faces somewhere, and mostly gentle land', () => {
    let seedsWithSteepFaces = 0;
    for (const seed of seeds) {
      const { map, heights } = generatedLand(seed);
      for (const islandId of [homeIslandId, ironIslandId]) {
        const land = allCoordinatesOf(map).filter((coordinate) => tileAt(map, coordinate)?.islandId === islandId);
        expect(Math.max(...land.map((coordinate) => heightLevelAt(heights, coordinate)))).toBeGreaterThanOrEqual(3);
        const gentle = land.filter((coordinate) =>
          edgeNeighboursOf(map, coordinate).every((neighbour) => Math.abs(heightLevelAt(heights, coordinate) - heightLevelAt(heights, neighbour)) <= 1),
        );
        expect(gentle.length / land.length).toBeGreaterThan(0.6);
      }
      const hasSteepFace = allCoordinatesOf(map).some((coordinate) =>
        edgeNeighboursOf(map, coordinate).some((neighbour) => Math.abs(heightLevelAt(heights, coordinate) - heightLevelAt(heights, neighbour)) === 2),
      );
      seedsWithSteepFaces += hasSteepFace ? 1 : 0;
    }
    expect(seedsWithSteepFaces).toBeGreaterThanOrEqual(seeds.length / 2);
  });

  it('raise rock above the average land', () => {
    let rockLevels = 0;
    let rockTiles = 0;
    let landLevels = 0;
    let landTiles = 0;
    for (const seed of seeds) {
      const { map, heights } = generatedLand(seed);
      for (const coordinate of allCoordinatesOf(map)) {
        const tile = tileAt(map, coordinate);
        if (tile === null || tile.islandId === null) continue;
        landLevels += heightLevelAt(heights, coordinate);
        landTiles += 1;
        if (tile.terrain === 'rock') {
          rockLevels += heightLevelAt(heights, coordinate);
          rockTiles += 1;
        }
      }
    }
    expect(rockLevels / rockTiles).toBeGreaterThan(landLevels / landTiles + 0.5);
  });
});
