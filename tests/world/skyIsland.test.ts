// The sky island: a new game has it, high ground ringed with cliff where no
// ship can ever call, with crystal to dig; its first airship dock can be put
// up from home with nobody there; it leaves the older islands of the same
// seed exactly as they were; and a save from before it keeps its islands.

import { describe, expect, it } from 'vitest';
import { gameData, type IslandRole, type TerrainKind } from '../../src/game-data';
import { createNewGame, findPlacementRefusal, islandIdFor, type GameState } from '../../src/simulation';
import { placeBuilding } from '../../src/simulation/commands/placeBuilding';
import { loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { heightLevelAt } from '../../src/simulation/terrain/heightField';
import { allCoordinatesOf, tileAt } from '../../src/simulation/world/tileMap';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { generatedGame, seedsForThisRun, withEverythingUnlocked } from '../helpers/generatedWorlds';
import { homeDepot } from '../helpers/testWorld';
import { fiveIslandData } from '../helpers/twoIslandWorld';

const seeds = seedsForThisRun([1, 2, 3, 12, 42, 1234]);
const olderIslands = ['home', 'iron', 'coal', 'clay', 'copper'] as const;

function landOf(state: GameState, role: IslandRole): TileCoordinate[] {
  return allCoordinatesOf(state.map).filter((tile) => tileAt(state.map, tile)?.islandId === islandIdFor(role));
}

/** Every tile of the island with its terrain and height, for comparing two worlds. */
function surveyOf(state: GameState, role: IslandRole): string[] {
  return landOf(state, role).map((tile) => `${tile.column},${tile.row} ${tileAt(state.map, tile)?.terrain} ${heightLevelAt(state.heights, tile)}`);
}

function highestOf(state: GameState, role: IslandRole): number {
  return Math.max(...landOf(state, role).map((tile) => heightLevelAt(state.heights, tile)));
}

describe('the sky island', () => {
  it.each(seeds)('has crystal, stone and a little wood, no soil, and stands above every other island (seed %i)', (seed) => {
    const state = generatedGame(seed);
    const land = landOf(state, 'sky');
    const tilesOf = (terrain: TerrainKind) => land.filter((tile) => tileAt(state.map, tile)?.terrain === terrain);
    expect(tilesOf('aetherVein').length).toBeGreaterThan(20);
    expect(tilesOf('rock').length).toBeGreaterThan(0);
    expect(tilesOf('forest').length).toBeGreaterThan(0);
    expect(tilesOf('fertileSoil')).toHaveLength(0);
    const lowest = Math.min(...land.map((tile) => heightLevelAt(state.heights, tile)));
    expect(lowest).toBeGreaterThan(Math.max(...olderIslands.map((role) => highestOf(state, role))));
    expect(olderIslands.flatMap((role) => landOf(state, role)).some((tile) => tileAt(state.map, tile)?.terrain === 'aetherVein')).toBe(false);
  });

  it.each(seeds)('has nowhere for a harbour or a fishery, however rich the player (seed %i)', (seed) => {
    const state = withEverythingUnlocked(generatedGame(seed));
    for (const kind of ['harbour', 'fishery'] as const) {
      const reasons = new Set(landOf(state, 'sky').map((tile) => findPlacementRefusal(state, gameData, kind, tile)?.reason ?? 'accepted'));
      expect([...reasons]).not.toContain('accepted');
      expect([...reasons]).not.toContain('cannotAfford');
    }
  });

  it.each(seeds)('has veins a crystal mine can stand on (seed %i)', (seed) => {
    const state = withEverythingUnlocked(generatedGame(seed));
    const veins = landOf(state, 'sky').filter((tile) => tileAt(state.map, tile)?.terrain === 'aetherVein');
    const refusals = veins.map((tile) => findPlacementRefusal(state, gameData, 'crystalMine', tile)?.reason ?? null);
    // Nothing on the island can pay yet, but the ground itself is accepted.
    expect(refusals.some((reason) => reason === null || reason === 'cannotAfford')).toBe(true);
  });

  it('takes its first airship dock with nobody there, and home pays the whole of it', () => {
    const state = withEverythingUnlocked(generatedGame(1234));
    const cost = gameData.buildings.airshipDock.constructionCost;
    homeDepot(state).storage = { ...cost };
    const site = landOf(state, 'sky').find((tile) => findPlacementRefusal(state, gameData, 'airshipDock', tile) === null);
    expect(site).toBeDefined();
    const result = placeBuilding(state, gameData, { kind: 'placeBuilding', buildingKind: 'airshipDock', tile: site ?? { column: 0, row: 0 } });
    expect(result.succeeded).toBe(true);
    expect(Object.values(homeDepot(state).storage).every((amount) => amount === 0)).toBe(true);
  });

  it.each(seeds)('leaves the older islands as they are without it (seed %i)', (seed) => {
    const withSky = generatedGame(seed);
    const without = createNewGame(seed, fiveIslandData);
    for (const role of olderIslands) {
      expect(surveyOf(withSky, role)).toEqual(surveyOf(without, role));
    }
  });

  it('a five-island save loads unchanged', () => {
    const state = createNewGame(1234, fiveIslandData);
    const loaded = loadGameFromJson(saveGameToJson(state), gameData);
    expect(loaded).toEqual({ loaded: true, state });
  });
});
