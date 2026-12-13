// Loading a version 6 save, from when the game completed each circuit: a
// circuit still being built comes back as a stretch being built, its tiles
// dormant track, and its works carry on and wake it as before
// (docs/LOOP_RAILWAY.md, "Old saves").

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { executeCommand, findNetworkProblems, type GameState } from '../../src/simulation';
import { loadGameFromJson, saveGameToJson } from '../../src/simulation/saving/saveGame';
import { finishAllWorks, layLoopCommand, loopAlong } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';

const firstLoop = loopAlong({ column: 4, row: 10 }, { column: 18, row: 10 }, 3);

/** A game with the first loop under way, saved as version 6 would have it: the loop a circuit being built, its works naming the circuit. */
function versionSixSave(): string {
  const state = createSmallWorld();
  build(state, 'depot', 2, 2, { wood: 300, stone: 300 });
  executeCommand(state, gameData, layLoopCommand(state, firstLoop));
  const stretchId = requireValue(Object.values(state.works)[0]?.stretchId, 'stretch laid');
  const saved = JSON.parse(saveGameToJson(state)) as { saveFormatVersion: number; state: Record<string, unknown> };
  const railway = requireValue(state.railways[homeIslandId], 'home railway');
  const { dormantTrack, stretchesBeingBuilt: _stretches, closedStations: _closed, ...rest } = railway;
  const circuitTiles = firstLoop.map((tile) => {
    const dormant = requireValue(dormantTrack[`${tile.column},${tile.row}`], 'dormant tile');
    return { tile: dormant.tile, railLevel: dormant.railLevel, isBridge: dormant.isBridge, hasLevelCrossing: dormant.hasLevelCrossing };
  });
  const works = Object.fromEntries(
    Object.entries(state.works).map(([id, oldWorks]) => {
      const { stretchId: worksStretchId, ...worksRest } = oldWorks;
      return [id, worksStretchId === undefined ? oldWorks : { ...worksRest, circuitId: worksStretchId }];
    }),
  );
  saved.saveFormatVersion = 6;
  saved.state = {
    ...saved.state,
    railways: { [homeIslandId]: { ...rest, unfinishedCircuits: { [stretchId]: { id: stretchId, tiles: circuitTiles, leavesFrom: null, rejoinsAt: null } } } },
    works,
  };
  return JSON.stringify(saved);
}

function loaded(json: string): GameState {
  const result = loadGameFromJson(json, gameData);
  if (!result.loaded) {
    throw new Error(`load failed: ${result.problem}`);
  }
  return result.state;
}

describe('converting a version 6 save', () => {
  it('turns a circuit being built into a dormant stretch being built, its works carried on', () => {
    const state = loaded(versionSixSave());
    const railway = requireValue(state.railways[homeIslandId], 'converted railway');
    expect(Object.keys(railway.track)).toHaveLength(0);
    expect(Object.keys(railway.dormantTrack)).toHaveLength(firstLoop.length);
    expect(Object.values(railway.dormantTrack).every((tile) => tile.links.length === 2)).toBe(true);
    const stretches = Object.values(railway.stretchesBeingBuilt);
    expect(stretches).toHaveLength(1);
    expect(Object.values(state.works).filter((works) => works.stretchId === stretches[0]?.id)).toHaveLength(1);
  });

  it('wakes the loop once its works are finished', () => {
    const state = loaded(versionSixSave());
    finishAllWorks(state);
    const railway = requireValue(state.railways[homeIslandId], 'converted railway');
    expect(Object.keys(railway.track)).toHaveLength(firstLoop.length);
    expect(Object.keys(railway.dormantTrack)).toHaveLength(0);
    expect(findNetworkProblems(railway)).toEqual([]);
  });
});
