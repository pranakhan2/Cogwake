import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { placeBuilding } from '../../src/simulation/commands/placeBuilding';
import { currentSaveFormatVersion, loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { Simulation } from '../../src/simulation/Simulation';
import { createGameWithEverythingUnlocked, findFreeTileOfTerrain, homeIsland } from '../helpers/testWorld';

function gameInProgress() {
  const state = createGameWithEverythingUnlocked();
  placeBuilding(state, gameData, {
    kind: 'placeBuilding',
    buildingKind: 'cottage',
    tile: findFreeTileOfTerrain(state, homeIsland(state), 'grass'),
  });
  new Simulation(state).advance(2.5);
  return state;
}

describe('saving and loading', () => {
  it('gives back an identical game state after a round trip', () => {
    const state = gameInProgress();
    const loaded = loadGameFromJson(saveGameToJson(state));
    expect(loaded).toEqual({ loaded: true, state });
  });

  it('records the save format version', () => {
    const saved = JSON.parse(saveGameToJson(gameInProgress())) as { saveFormatVersion: number };
    expect(saved.saveFormatVersion).toBe(currentSaveFormatVersion);
  });

  it('lets a loaded game carry on exactly like the original', () => {
    const original = gameInProgress();
    const loaded = loadGameFromJson(saveGameToJson(original));
    if (!loaded.loaded) {
      throw new Error('load failed');
    }
    new Simulation(original).advance(3);
    new Simulation(loaded.state).advance(3);
    expect(loaded.state).toEqual(original);
  });

  it('refuses text that is not JSON', () => {
    expect(loadGameFromJson('not a save {')).toEqual({ loaded: false, problem: 'notJson' });
  });

  it('refuses JSON that is not a save file', () => {
    expect(loadGameFromJson('{"hello": "world"}')).toEqual({ loaded: false, problem: 'notASaveFile' });
    expect(loadGameFromJson('[1, 2, 3]')).toEqual({ loaded: false, problem: 'notASaveFile' });
  });

  it('upgrades a version 1 save, counting the current milestone from the moment it is loaded', () => {
    const state = gameInProgress();
    state.progression.completedMilestoneIds = ['firstTimber'];
    state.statistics.resourcesDeliveredToStorehouses = { wood: 31 };
    const { countsWhenMilestoneBegan: _droppedInVersionTwo, ...versionOneProgression } = state.progression;
    const { mealsEatenInCottages: _alsoAddedInVersionTwo, ...versionOneStatistics } = state.statistics;
    const versionOneState = { ...state, progression: versionOneProgression, statistics: versionOneStatistics };
    const versionOneSave = JSON.stringify({ saveFormatVersion: 1, state: versionOneState });
    const loaded = loadGameFromJson(versionOneSave);
    if (!loaded.loaded) {
      throw new Error('load failed');
    }
    expect(loaded.state.progression.countsWhenMilestoneBegan).toEqual({
      resourcesDeliveredToStorehouses: { wood: 31 },
      cargoUnitsDeliveredByTrain: 0,
      mealsEatenInCottages: 0,
    });
  });

  it('upgrades a version 2 save, where every building already stands complete', () => {
    const state = gameInProgress();
    const versionTwoBuildings = Object.fromEntries(
      Object.entries(state.buildings).map(([buildingId, { construction: _addedInVersionThree, ...building }]) => [buildingId, building]),
    );
    const versionTwoSave = JSON.stringify({ saveFormatVersion: 2, state: { ...state, buildings: versionTwoBuildings } });
    const loaded = loadGameFromJson(versionTwoSave);
    if (!loaded.loaded) {
      throw new Error('load failed');
    }
    expect(Object.values(loaded.state.buildings).map((building) => building.construction)).toEqual(
      Object.values(state.buildings).map(() => null),
    );
  });

  it('refuses a save from an unknown format version', () => {
    const saved = JSON.parse(saveGameToJson(gameInProgress())) as Record<string, unknown>;
    saved.saveFormatVersion = currentSaveFormatVersion + 1;
    expect(loadGameFromJson(JSON.stringify(saved))).toEqual({ loaded: false, problem: 'unsupportedVersion' });
  });
});
