// Drawing on from works still being built: the new stretch is planned on the
// world as it will be, queued behind the works it joins, branches from or
// crosses, built once they are finished, and cancelled with them
// (docs/GAME_DESIGN.md section 8, "Built over time").

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { executeCommand, roadAt, type GameState } from '../../src/simulation';
import { islandStorageTotals } from '../../src/simulation/economy/islandStorage';
import { advanceWorks } from '../../src/simulation/works/worksSystem';
import { finishAllWorks, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId } from '../helpers/smallWorld';

const row = 10;

function stateWithStorage(): GameState {
  const state = createSmallWorld();
  build(state, 'depot', 2, 2, { wood: 150, stone: 150 });
  return state;
}

function lay(state: GameState, kind: 'layTrack' | 'layRoad', drawnTiles: ReturnType<typeof straightRun>): string {
  const result = executeCommand(state, gameData, { kind, drawnTiles });
  if (!result.succeeded || result.createdId === null) {
    throw new Error(`refused: ${JSON.stringify(result)}`);
  }
  return result.createdId;
}

describe('drawing on from unfinished works', () => {
  it('extends track still being built, and builds the extension once the first stretch is done', () => {
    const state = stateWithStorage();
    const first = lay(state, 'layTrack', straightRun({ column: 4, row }, { column: 10, row }));
    const second = lay(state, 'layTrack', straightRun({ column: 10, row }, { column: 16, row }));
    expect(state.works[second]?.waitsForWorksIds).toEqual([first]);
    advanceWorks(state, gameData);
    expect(state.works[second]?.workDoneOnStepSeconds).toBe(0);
    finishAllWorks(state);
    expect(state.railways[homeIslandId]?.mainLine.tiles).toHaveLength(13);
  });

  it('branches from unfinished main line and crosses an unfinished road', () => {
    const state = stateWithStorage();
    const road = lay(state, 'layRoad', straightRun({ column: 12, row: row - 4 }, { column: 12, row: row + 4 }));
    const main = lay(state, 'layTrack', straightRun({ column: 4, row }, { column: 18, row }));
    expect(state.works[main]?.waitsForWorksIds).toEqual([road]);
    const branch = lay(state, 'layTrack', straightRun({ column: 7, row }, { column: 7, row: row + 6 }));
    expect(state.works[branch]?.waitsForWorksIds).toEqual([main]);
    finishAllWorks(state);
    const railway = state.railways[homeIslandId];
    expect(Object.keys(railway?.branches ?? {})).toHaveLength(1);
    expect(railway?.mainLine.tiles.find((trackTile) => trackTile.tile.column === 12)?.hasLevelCrossing).toBe(true);
    expect(roadAt(state.roads, { column: 12, row })).not.toBeNull();
  });

  it('cancels, with a full refund, everything queued behind cancelled works', () => {
    const state = stateWithStorage();
    const before = islandStorageTotals(state, gameData, homeIslandId);
    const first = lay(state, 'layTrack', straightRun({ column: 4, row }, { column: 10, row }));
    const second = lay(state, 'layTrack', straightRun({ column: 10, row }, { column: 16, row }));
    expect(executeCommand(state, gameData, { kind: 'cancelWorks', worksId: first }).succeeded).toBe(true);
    expect(state.works[second]).toBeUndefined();
    expect(islandStorageTotals(state, gameData, homeIslandId)).toEqual(before);
  });
});
