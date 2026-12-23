// Saving and loading: a round trip gives back the same game, a game saved
// mid-build (track under construction, carts on the road) carries on exactly
// as if it had never stopped, and saves from older versions are upgraded.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import type { GameState, Worker } from '../../src/simulation';
import { constructBuilding } from '../../src/simulation/economy/constructBuilding';
import { placeBuilding } from '../../src/simulation/commands/placeBuilding';
import { currentSaveFormatVersion, loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { Simulation } from '../../src/simulation/Simulation';
import { PlaythroughGame } from '../playthrough/playthroughGame';
import { playThrough } from '../playthrough/scriptedPlayer';
import { shipOreHomePlan } from '../playthrough/verticalSlicePlans';
import { createGameWithEverythingUnlocked, findFreeTileOfTerrain, homeIsland, testSeed } from '../helpers/testWorld';
import { twoIslandData } from '../helpers/twoIslandWorld';
import { versionThreeSave } from './versionThreeSaves';

function gameInProgress(): GameState {
  const state = createGameWithEverythingUnlocked();
  placeBuilding(state, gameData, {
    kind: 'placeBuilding',
    buildingKind: 'cottage',
    tile: findFreeTileOfTerrain(state, homeIsland(state), 'grass'),
  });
  new Simulation(state).advance(2.5);
  return state;
}

function loadedState(json: string): GameState {
  const loaded = loadGameFromJson(json, gameData);
  if (!loaded.loaded) {
    throw new Error(`load failed: ${loaded.problem}`);
  }
  return loaded.state;
}

/** The scripted player's game, played on until track is being built and carts are out on their rounds. */
function gameMidBuild(): PlaythroughGame {
  // A seed the scripted player completes on the large islands, so it does reach the closing stretch.
  const game = new PlaythroughGame(3);
  let caught = false;
  playThrough(game, shipOreHomePlan(), {
    // On the large islands the loop is closed later in the game: allow time to reach that stretch.
    timeLimitSeconds: 40 * 60,
    afterEachSecond: (current) => {
      const trackUnderConstruction = Object.values(current.state.works).some((works) => works.kind === 'track');
      const cartsOut = Object.values(current.state.carts.carts).some((cart) => cart.leg !== null);
      caught = caught || (trackUnderConstruction && cartsOut);
      return caught ? 'stop' : 'continue';
    },
  });
  if (!caught) {
    throw new Error('the playthrough never had track under construction while carts were out');
  }
  return game;
}

describe('saving and loading', () => {
  it('sets settlers an older game left on the quay down at their own door', () => {
    const state = gameInProgress();
    const cottage = constructBuilding(state, gameData, 'cottage', findFreeTileOfTerrain(state, homeIsland(state), 'grass'));
    const quay = homeIsland(state).centreTile;
    const settler: Worker = {
      id: 'worker-stranded',
      homeId: cottage.id,
      workplaceId: null,
      islandId: cottage.islandId,
      activity: { kind: 'atHome', restSecondsRemaining: 0 },
      position: { ...quay },
      previousPosition: { ...quay },
    };
    const walker: Worker = { ...settler, id: 'worker-elsewhere', activity: { kind: 'atWork', shiftSecondsRemaining: 30 } };
    state.workers[settler.id] = settler;
    state.workers[walker.id] = walker;
    const loaded = loadedState(saveGameToJson(state));
    expect(loaded.workers[settler.id]).toMatchObject({ position: cottage.tile, previousPosition: cottage.tile });
    expect(loaded.workers[walker.id]).toEqual(walker);
  });

  it('gives back an identical game state after a round trip', () => {
    const state = gameInProgress();
    expect(loadGameFromJson(saveGameToJson(state), gameData)).toEqual({ loaded: true, state });
  });

  it('records the save format version', () => {
    const saved = JSON.parse(saveGameToJson(gameInProgress())) as { saveFormatVersion: number };
    expect(saved.saveFormatVersion).toBe(currentSaveFormatVersion);
  });

  it('lets a loaded game carry on exactly like the original', () => {
    const original = gameInProgress();
    const loaded = loadedState(saveGameToJson(original));
    new Simulation(original).advance(3);
    new Simulation(loaded).advance(3);
    expect(loaded).toEqual(original);
  });

  it('carries on exactly when saved with track under construction and carts on the move', () => {
    const original = gameMidBuild();
    const loaded = new Simulation(loadedState(saveGameToJson(original.state)));
    original.simulation.advance(120);
    loaded.advance(120);
    expect(loaded.state).toEqual(original.state);
  });

  it('refuses text that is not JSON', () => {
    expect(loadGameFromJson('not a save {', gameData)).toEqual({ loaded: false, problem: 'notJson' });
  });

  it('refuses JSON that is not a save file', () => {
    expect(loadGameFromJson('{"hello": "world"}', gameData)).toEqual({ loaded: false, problem: 'notASaveFile' });
    expect(loadGameFromJson('[1, 2, 3]', gameData)).toEqual({ loaded: false, problem: 'notASaveFile' });
  });

  it('refuses a save from an unknown format version', () => {
    const saved = JSON.parse(saveGameToJson(gameInProgress())) as Record<string, unknown>;
    saved.saveFormatVersion = currentSaveFormatVersion + 1;
    expect(loadGameFromJson(JSON.stringify(saved), gameData)).toEqual({ loaded: false, problem: 'unsupportedVersion' });
  });
});

/** A game a few seconds in, with nothing built yet: re-carving waterways on land already carved can flood a new building's tile, so these fixtures build nothing. Such old saves have two islands. */
function freshGameInProgress(): GameState {
  const state = createGameWithEverythingUnlocked(testSeed, twoIslandData);
  new Simulation(state).advance(2.5);
  return state;
}

describe('saves from before version 4', () => {
  it('upgrades a version 1 save through every step, counting the current milestone from the moment it is loaded', () => {
    const old = versionThreeSave(freshGameInProgress());
    const { countsWhenMilestoneBegan: _droppedInVersionTwo, ...versionOneProgression } = old.progression;
    const { mealsEatenInCottages: _alsoAddedInVersionTwo, ...versionOneStatistics } = old.statistics;
    const versionOne = { ...old, progression: { ...versionOneProgression, completedMilestoneIds: [] }, statistics: versionOneStatistics };
    const loaded = loadedState(JSON.stringify({ saveFormatVersion: 1, state: versionOne }));
    expect(loaded.progression.completedMilestoneIds).toEqual([]);
    expect(loaded.progression.countsWhenMilestoneBegan).toEqual(loaded.statistics);
    expect(loaded.railways).toEqual({});
  });

  it('upgrades a version 2 save, where every building already stands complete', () => {
    const old = versionThreeSave(freshGameInProgress());
    const versionTwoBuildings = Object.fromEntries(
      Object.entries(old.buildings).map(([buildingId, { construction: _addedInVersionThree, ...building }]) => [buildingId, building]),
    );
    const loaded = loadedState(JSON.stringify({ saveFormatVersion: 2, state: { ...old, buildings: versionTwoBuildings } }));
    expect(Object.values(loaded.buildings).every((building) => building.construction === null)).toBe(true);
  });
});
