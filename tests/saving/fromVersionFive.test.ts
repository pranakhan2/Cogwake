// Loading a version 5 save, from before every railway was a loop: a closed
// main line comes back as the island's first loop, its station and train
// carried over, track works under way are refunded, and the old Close the
// loop goal drops off the records (docs/LOOP_RAILWAY.md, "Old saves").

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { findLoopNearSites, findNetworkProblems, islandStorageTotals, type GameState } from '../../src/simulation';
import { createEmptyRailway, type Railway } from '../../src/simulation/loopRailway/oldRailwayState';
import { loadGameFromJson } from '../../src/simulation/saving/saveGame';
import { trackGroundOf } from '../../src/simulation/works/worksGround';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { requireValue } from '../helpers/testWorld';

const seed = 11;

/** A fresh game saved as version 5 would have it, with a closed main line round the home island. */
function versionFiveSave(): { readonly json: string; readonly loopTileCount: number; readonly homeIslandId: string; readonly before: GameState } {
  const state = createNewGame(seed, gameData);
  const depot = requireValue(Object.values(state.buildings).find((building) => building.kind === 'depot'), 'home depot');
  const closed = requireValue(findLoopNearSites(trackGroundOf(state), depot.islandId, [{ name: 'depot', tiles: [depot.tile] }], gameData.railway), 'a loop');
  const tiles = closed.slice(0, -1);
  const old: Railway = createEmptyRailway(depot.islandId);
  old.mainLine = { tiles: tiles.map((tile) => ({ tile, railLevel: state.heights.levels[tile.row * state.heights.widthTiles + tile.column] ?? 0, isBridge: false, hasLevelCrossing: false })), isLoop: true };
  const oldState = {
    ...structuredClone(state),
    railways: { [depot.islandId]: old },
    progression: { ...state.progression, completedMilestoneIds: ['firstLine', 'ironHorse', 'closeTheLoop'] },
  };
  return { json: JSON.stringify({ saveFormatVersion: 5, state: oldState }), loopTileCount: tiles.length, homeIslandId: depot.islandId, before: state };
}

function loaded(json: string): GameState {
  const result = loadGameFromJson(json, gameData);
  if (!result.loaded) {
    throw new Error(`load failed: ${result.problem}`);
  }
  return result.state;
}

describe('converting a version 5 save', () => {
  it('lays a closed main line out again as the first loop, with nothing wrong with the network', () => {
    const { json, loopTileCount, homeIslandId } = versionFiveSave();
    const railway = requireValue(loaded(json).railways[homeIslandId], 'converted railway');
    expect(Object.keys(railway.track)).toHaveLength(loopTileCount);
    expect(findNetworkProblems(railway)).toEqual([]);
  });

  it('drops the old Close the loop goal and keeps the rest', () => {
    const state = loaded(versionFiveSave().json);
    expect(state.progression.completedMilestoneIds).toEqual(['firstLine', 'ironHorse']);
  });

  it('keeps the stores as they were when nothing had to come up', () => {
    const { json, homeIslandId, before } = versionFiveSave();
    expect(islandStorageTotals(loaded(json), gameData, homeIslandId)).toEqual(islandStorageTotals(before, gameData, homeIslandId));
  });
});
