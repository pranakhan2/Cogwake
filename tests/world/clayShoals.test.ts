// The clay shoals: a new game has them, low and reedy with clay to dig by a
// harbour and little to build with; they leave the older islands of the same
// seed exactly as they were; and a save from before them keeps its islands.

import { describe, expect, it } from 'vitest';
import { gameData, type IslandRole, type TerrainKind } from '../../src/game-data';
import { createNewGame, findPlacementRefusal, islandIdFor, type GameState } from '../../src/simulation';
import { loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { heightLevelAt } from '../../src/simulation/terrain/heightField';
import { allCoordinatesOf, tileAt } from '../../src/simulation/world/tileMap';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { generatedGame, seedsForThisRun, withEverythingUnlocked } from '../helpers/generatedWorlds';
import { threeIslandData } from '../helpers/twoIslandWorld';

const seeds = seedsForThisRun([1, 2, 3, 12, 42, 1234]);

function landOf(state: GameState, role: IslandRole): TileCoordinate[] {
  return allCoordinatesOf(state.map).filter((tile) => tileAt(state.map, tile)?.islandId === islandIdFor(role));
}

/** Every tile of the island with its terrain and height, for comparing two worlds. */
function surveyOf(state: GameState, role: IslandRole): string[] {
  return landOf(state, role).map((tile) => `${tile.column},${tile.row} ${tileAt(state.map, tile)?.terrain} ${heightLevelAt(state.heights, tile)}`);
}

describe('the clay shoals', () => {
  it.each(seeds)('are flats with clay to dig and little wood, stone or soil (seed %i)', (seed) => {
    const state = generatedGame(seed);
    const land = landOf(state, 'clay');
    const tilesOf = (terrain: TerrainKind) => land.filter((tile) => tileAt(state.map, tile)?.terrain === terrain);
    expect(tilesOf('clayBed').length).toBeGreaterThan(20);
    expect(tilesOf('fertileSoil')).toHaveLength(0);
    expect(tilesOf('forest').length + tilesOf('rock').length).toBeLessThan(tilesOf('clayBed').length);
    const lowTiles = land.filter((tile) => heightLevelAt(state.heights, tile) === 0);
    expect(lowTiles.length).toBeGreaterThan(land.length * 0.9);
  });

  it.each(seeds)('have beds a clay pit can stand on (seed %i)', (seed) => {
    const state = generatedGame(seed);
    const unlocked = withEverythingUnlocked(state);
    const beds = landOf(state, 'clay').filter((tile) => tileAt(state.map, tile)?.terrain === 'clayBed');
    const refusals = beds.map((tile) => findPlacementRefusal(unlocked, gameData, 'clayPit', tile)?.reason ?? null);
    // Nothing on the island can pay yet, but the ground itself is accepted.
    expect(refusals.some((reason) => reason === null || reason === 'cannotAfford')).toBe(true);
  });

  it.each(seeds)('leave the older islands as they are without them (seed %i)', (seed) => {
    const withShoals = generatedGame(seed);
    const without = createNewGame(seed, threeIslandData);
    for (const role of ['home', 'iron', 'coal'] as const) {
      expect(surveyOf(withShoals, role)).toEqual(surveyOf(without, role));
    }
  });

  it('a three-island save loads unchanged', () => {
    const state = createNewGame(1234, threeIslandData);
    const loaded = loadGameFromJson(saveGameToJson(state), gameData);
    expect(loaded).toEqual({ loaded: true, state });
  });
});
