// Saves and the land's own resources: what each tile holds survives a save,
// and saves from before the land was counted load with every tile full.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { GameState } from '../../src/simulation';
import { createUntouchedNaturalResources } from '../../src/simulation/naturalResources/naturalResourceState';
import { currentSaveFormatVersion, loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { Simulation } from '../../src/simulation/Simulation';
import { createGameWithEverythingUnlocked, testSeed } from '../helpers/testWorld';
import { twoIslandData } from '../helpers/twoIslandWorld';
import { versionThreeSave } from './versionThreeSaves';

function loadedState(json: string): GameState {
  const loaded = loadGameFromJson(json, gameData);
  if (!loaded.loaded) {
    throw new Error(`load failed: ${loaded.problem}`);
  }
  return loaded.state;
}

function forestTileIndex(state: GameState): number {
  return state.map.tiles.findIndex((tile) => tile.terrain === 'forest');
}

describe('saving what the land holds', () => {
  it('is format version 7', () => {
    expect(currentSaveFormatVersion).toBe(7);
  });

  it('keeps every tile\'s amount through a save', () => {
    const state = createGameWithEverythingUnlocked();
    state.naturalResources.amountByTileIndex[forestTileIndex(state)] = 7.25;
    const loaded = loadedState(saveGameToJson(state));
    expect(loaded.naturalResources).toEqual(state.naturalResources);
  });

  it('converts a version 4 save by giving every tile its full amount', () => {
    const state = createGameWithEverythingUnlocked();
    new Simulation(state).advance(2);
    const { naturalResources: _addedInVersionFive, ...versionFour } = structuredClone(state);
    const loaded = loadedState(JSON.stringify({ saveFormatVersion: 4, state: versionFour }));
    expect(loaded.naturalResources).toEqual(createUntouchedNaturalResources());
    expect(loaded.buildings).toEqual(state.buildings);
    new Simulation(loaded).advance(2);
  });

  it('converts a version 3 save with every tile full too', () => {
    const state = createGameWithEverythingUnlocked(testSeed, twoIslandData);
    const loaded = loadedState(JSON.stringify({ saveFormatVersion: 3, state: versionThreeSave(state) }));
    expect(loaded.naturalResources).toEqual(createUntouchedNaturalResources());
  });
});
