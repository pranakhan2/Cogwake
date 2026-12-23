// The copper island: a new game has it, red rock with copper to dig by a
// harbour and little to build with; it leaves the older islands of the same
// seed exactly as they were; and a save from before it keeps its islands.

import { describe, expect, it } from 'vitest';
import { gameData, type IslandRole, type TerrainKind } from '../../src/game-data';
import { createNewGame, findPlacementRefusal, islandIdFor, type GameState } from '../../src/simulation';
import { loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { heightLevelAt } from '../../src/simulation/terrain/heightField';
import { allCoordinatesOf, tileAt } from '../../src/simulation/world/tileMap';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { generatedGame, seedsForThisRun, withEverythingUnlocked } from '../helpers/generatedWorlds';
import { fourIslandData } from '../helpers/twoIslandWorld';

const seeds = seedsForThisRun([1, 2, 3, 12, 42, 1234]);

function landOf(state: GameState, role: IslandRole): TileCoordinate[] {
  return allCoordinatesOf(state.map).filter((tile) => tileAt(state.map, tile)?.islandId === islandIdFor(role));
}

/** Every tile of the island with its terrain and height, for comparing two worlds. */
function surveyOf(state: GameState, role: IslandRole): string[] {
  return landOf(state, role).map((tile) => `${tile.column},${tile.row} ${tileAt(state.map, tile)?.terrain} ${heightLevelAt(state.heights, tile)}`);
}

describe('the copper island', () => {
  it.each(seeds)('has copper to dig, crags, and little wood and no soil (seed %i)', (seed) => {
    const state = generatedGame(seed);
    const land = landOf(state, 'copper');
    const tilesOf = (terrain: TerrainKind) => land.filter((tile) => tileAt(state.map, tile)?.terrain === terrain);
    expect(tilesOf('copperLode').length).toBeGreaterThan(20);
    expect(tilesOf('fertileSoil')).toHaveLength(0);
    expect(tilesOf('forest').length).toBeLessThan(tilesOf('copperLode').length);
    expect(Math.max(...land.map((tile) => heightLevelAt(state.heights, tile)))).toBeGreaterThanOrEqual(3);
  });

  it.each(seeds)('has lodes a copper mine can stand on (seed %i)', (seed) => {
    const state = generatedGame(seed);
    const unlocked = withEverythingUnlocked(state);
    const lodes = landOf(state, 'copper').filter((tile) => tileAt(state.map, tile)?.terrain === 'copperLode');
    const refusals = lodes.map((tile) => findPlacementRefusal(unlocked, gameData, 'copperMine', tile)?.reason ?? null);
    // Nothing on the island can pay yet, but the ground itself is accepted.
    expect(refusals.some((reason) => reason === null || reason === 'cannotAfford')).toBe(true);
  });

  it.each(seeds)('leaves the older islands as they are without it (seed %i)', (seed) => {
    const withCopper = generatedGame(seed);
    const without = createNewGame(seed, fourIslandData);
    for (const role of ['home', 'iron', 'coal', 'clay'] as const) {
      expect(surveyOf(withCopper, role)).toEqual(surveyOf(without, role));
    }
  });

  it('a four-island save loads unchanged', () => {
    const state = createNewGame(1234, fourIslandData);
    const loaded = loadGameFromJson(saveGameToJson(state), gameData);
    expect(loaded).toEqual({ loaded: true, state });
  });
});
