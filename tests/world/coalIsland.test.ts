// The coal island: a new game has one, with seams to mine by a harbour; it
// leaves the home and iron islands of the same seed exactly as they were;
// and a save from before it keeps its two islands.

import { describe, expect, it } from 'vitest';
import { gameData, type IslandRole } from '../../src/game-data';
import { createNewGame, findPlacementRefusal, islandIdFor, type GameState } from '../../src/simulation';
import { loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { allCoordinatesOf, tileAt } from '../../src/simulation/world/tileMap';
import { generatedGame, seedsForThisRun, withEverythingUnlocked } from '../helpers/generatedWorlds';
import { twoIslandData } from '../helpers/twoIslandWorld';

const seeds = seedsForThisRun([1, 2, 3, 12, 42, 1234]);

function landOf(state: GameState, role: IslandRole): string[] {
  return allCoordinatesOf(state.map)
    .filter((tile) => tileAt(state.map, tile)?.islandId === islandIdFor(role))
    .map((tile) => `${tile.column},${tile.row} ${tileAt(state.map, tile)?.terrain}`);
}

describe('the coal island', () => {
  it.each(seeds)('has seams a coal mine can stand on, and no soil (seed %i)', (seed) => {
    const state = generatedGame(seed);
    const land = allCoordinatesOf(state.map).filter((tile) => tileAt(state.map, tile)?.islandId === islandIdFor('coal'));
    const seams = land.filter((tile) => tileAt(state.map, tile)?.terrain === 'coalSeam');
    expect(seams.length).toBeGreaterThan(20);
    expect(land.some((tile) => tileAt(state.map, tile)?.terrain === 'fertileSoil')).toBe(false);
    const unlocked = withEverythingUnlocked(state);
    const refusals = seams.map((tile) => findPlacementRefusal(unlocked, gameData, 'coalMine', tile)?.reason ?? null);
    // Nothing on the island can pay yet, but the ground itself is accepted.
    expect(refusals.some((reason) => reason === null || reason === 'cannotAfford')).toBe(true);
  });

  it.each(seeds)('leaves the home and iron islands as they are without it (seed %i)', (seed) => {
    const withCoal = generatedGame(seed);
    const without = createNewGame(seed, twoIslandData);
    expect(landOf(withCoal, 'home')).toEqual(landOf(without, 'home'));
    expect(landOf(withCoal, 'iron')).toEqual(landOf(without, 'iron'));
  });

  it('a two-island save loads unchanged', () => {
    const state = createNewGame(1234, twoIslandData);
    const loaded = loadGameFromJson(saveGameToJson(state), gameData);
    expect(loaded).toEqual({ loaded: true, state });
  });
});
