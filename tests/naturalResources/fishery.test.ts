// Fishing (GAME_DESIGN section 5): a fishery takes its catch from the sea in
// reach of its nets by the same rule as every producer takes from the land.
// One on open coast can fish for ever, a crowd empties the bay, and a narrow
// river holds too little to fish.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { Simulation } from '../../src/simulation/Simulation';
import type { GameState } from '../../src/simulation/GameState';
import { findPlacementRefusal } from '../../src/simulation/commands/placementRules';
import { groundHarvestedBy } from '../../src/simulation/naturalResources/groundRules';
import { landInReachOfSite, workedTilesOf } from '../../src/simulation/naturalResources/workingArea';
import { allCoordinatesOf, tileAt } from '../../src/simulation/world/tileMap';
import { loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { createSmallWorld, homeIslandId } from '../helpers/smallWorld';
import { createGameWithEverythingUnlocked, findFreeTile, ironIsland, isNextTo, placeFinished, requireValue, setStorage, terrainAt, touchesOceanAlongAnEdge } from '../helpers/testWorld';
import { averageShare, runMinutes, staffedProducer } from './landTestGround';

const coastColumn = 6;

/** Home island up to the coast, and open sea from there on. */
function worldWithOpenSea(): GameState {
  const oceanTiles = Array.from({ length: 12 * 20 }, (_, index) => `${coastColumn + (index % 12)},${Math.floor(index / 12)}`);
  return createSmallWorld({ oceanTiles });
}

function catchesPerHour(state: GameState): number {
  return Object.values(state.buildings).reduce((total, building) => total + (building.production?.completedCycles ?? 0), 0);
}

describe('fishing', () => {
  it('lets one fishery on open coast fish for ever at full speed, the shoals settling below full', () => {
    const state = worldWithOpenSea();
    const fishery = staffedProducer(state, 'fishery', coastColumn - 1, 8);
    const ground = requireValue(groundHarvestedBy(gameData, 'fishery'), 'fishing ground');
    const worked = workedTilesOf(state, ground, fishery).map((tile) => tile.tileIndex);
    runMinutes(state, 60);
    const share = averageShare(state, 'ocean', worked);
    expect(share).toBeGreaterThan(0.6);
    expect(share).toBeLessThan(0.95);
    expect(state.naturalResources.producers[fishery.id]?.pace).toBe(1);
    const fullSpeedCatches = 3600 / (gameData.buildings.fishery.production?.cycleSeconds ?? 1);
    expect(catchesPerHour(state)).toBeGreaterThanOrEqual(fullSpeedCatches - 2);
  });

  it('lets a crowd of fisheries on one bay overfish it, and the shoals gather again once they stop', () => {
    const state = worldWithOpenSea();
    const fisheries = [6, 7, 8, 9].map((row) => staffedProducer(state, 'fishery', coastColumn - 1, row));
    const ground = requireValue(groundHarvestedBy(gameData, 'fishery'), 'fishing ground');
    const worked = workedTilesOf(state, ground, requireValue(fisheries[1], 'fishery')).map((tile) => tile.tileIndex);
    runMinutes(state, 30);
    const overfished = averageShare(state, 'ocean', worked);
    expect(overfished).toBeLessThan(0.3);
    for (const workerId of Object.keys(state.workers)) {
      delete state.workers[workerId];
    }
    runMinutes(state, 20);
    expect(averageShare(state, 'ocean', worked)).toBeGreaterThan(overfished + 0.4);
  });

  it('finds far fewer fish in a river one tile wide than on open coast', () => {
    const river = createSmallWorld({ oceanTiles: Array.from({ length: 20 }, (_, row) => `${coastColumn},${row}`) });
    const site = { column: coastColumn - 1, row: 8 };
    const inRiver = landInReachOfSite(river, gameData, 'fishery', site, homeIslandId) ?? 0;
    const inSea = landInReachOfSite(worldWithOpenSea(), gameData, 'fishery', site, homeIslandId) ?? 0;
    expect(inRiver).toBeGreaterThan(0);
    expect(inRiver).toBeLessThan(inSea / 2);
  });

  it('goes on the shore beside the sea and nowhere else', () => {
    const state = createGameWithEverythingUnlocked();
    for (const building of Object.values(state.buildings)) {
      setStorage(building, { wood: 100, stone: 100 });
    }
    const allowed = allCoordinatesOf(state.map).filter((tile) => findPlacementRefusal(state, gameData, 'fishery', tile) === null);
    expect(allowed.length).toBeGreaterThan(0);
    for (const tile of allowed) {
      expect(tileAt(state.map, tile)?.terrain).toBe('shore');
      expect(touchesOceanAlongAnEdge(state, tile)).toBe(true);
    }
  });

  it('feeds an island with no soil, in a save from before there were fish', () => {
    const before = createGameWithEverythingUnlocked();
    const loaded = loadGameFromJson(saveGameToJson(before), gameData);
    if (!loaded.loaded) {
      throw new Error(`load failed: ${loaded.problem}`);
    }
    const state = loaded.state;
    const island = ironIsland(state);
    const onOpenShore = findFreeTile(state, island, (tile) => terrainAt(state, tile) === 'shore' && touchesOceanAlongAnEdge(state, tile) && (landInReachOfSite(state, gameData, 'fishery', tile, island.id) ?? 0) > 150);
    for (const building of Object.values(state.buildings)) {
      setStorage(building, { wood: 200, stone: 200 });
    }
    const harbour = placeFinished(state, 'harbour', onOpenShore);
    setStorage(harbour, { wood: 100, stone: 100 });
    const nearHarbour = (tile: { column: number; row: number }) => Math.hypot(tile.column - onOpenShore.column, tile.row - onOpenShore.row) <= 4;
    placeFinished(state, 'fishery', findFreeTile(state, island, (tile) => nearHarbour(tile) && terrainAt(state, tile) === 'shore' && touchesOceanAlongAnEdge(state, tile)));
    const cottage = placeFinished(state, 'cottage', findFreeTile(state, island, (tile) => nearHarbour(tile) && terrainAt(state, tile) !== 'shore' && !isNextTo(state, tile, 'ocean')));
    const simulation = new Simulation(state);
    for (let second = 0; second < 600; second += 1) {
      simulation.advance(1);
    }
    expect(cottage.housing?.residentsAreFed).toBe(true);
    expect(harbour.storage.fish ?? 0).toBeGreaterThan(0);
  });
});
