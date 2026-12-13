// Drawing on from works still being built: a side loop may leave and rejoin
// a circuit the builders have not finished, and track may cross a road
// still being built. Each circuit joins the railway, whole, once it and the
// track it hangs from are finished; cancelling a circuit cancels, with a full
// refund, every circuit drawn off it (docs/LOOP_RAILWAY.md).

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { executeCommand, layCircuitCommandFor, planDrawnCircuit, roadAt, type GameState, type TileCoordinate } from '../../src/simulation';
import { islandStorageTotals } from '../../src/simulation/economy/islandStorage';
import { finishAllWorks, loopAlong, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId } from '../helpers/smallWorld';

const row = 10;
/** East along row 10, down to row 13, back west and up again. */
const firstLoop = loopAlong({ column: 4, row }, { column: 18, row }, 3);
/** Off the south side, which runs west: out at column 14, back in at column 8. */
const sideLoop: TileCoordinate[] = [
  ...straightRun({ column: 14, row: row + 3 }, { column: 14, row: row + 6 }),
  ...straightRun({ column: 13, row: row + 6 }, { column: 8, row: row + 6 }),
  ...straightRun({ column: 8, row: row + 5 }, { column: 8, row: row + 3 }),
];

function stateWithStorage(): GameState {
  const state = createSmallWorld();
  build(state, 'depot', 2, 2, { wood: 300, stone: 300 });
  return state;
}

function layCircuit(state: GameState, drawnTiles: readonly TileCoordinate[]): string {
  return createdIdOf(executeCommand(state, gameData, layCircuitCommandFor(planDrawnCircuit(state, gameData, drawnTiles))));
}

function layRoad(state: GameState, drawnTiles: readonly TileCoordinate[]): string {
  return createdIdOf(executeCommand(state, gameData, { kind: 'layRoad', drawnTiles }));
}

function createdIdOf(result: ReturnType<typeof executeCommand>): string {
  if (!result.succeeded || result.createdId === null) {
    throw new Error(`refused: ${JSON.stringify(result)}`);
  }
  return result.createdId;
}

function trackTileCount(state: GameState): number {
  return Object.keys(state.railways[homeIslandId]?.track ?? {}).length;
}

describe('drawing on from unfinished works', () => {
  it('lays a side loop off a first loop still being built, and puts both in service once built', () => {
    const state = stateWithStorage();
    layCircuit(state, firstLoop);
    const sideLoopPlan = planDrawnCircuit(state, gameData, sideLoop);
    expect(sideLoopPlan.kind).toBe('sideLoop');
    layCircuit(state, sideLoop);
    expect(trackTileCount(state)).toBe(0);
    finishAllWorks(state);
    expect(trackTileCount(state)).toBe(firstLoop.length + sideLoopPlan.pieces.length);
  });

  it('crosses a road still being built, finishing with level crossings', () => {
    const state = stateWithStorage();
    layRoad(state, straightRun({ column: 16, row: row - 4 }, { column: 16, row: row + 5 }));
    layCircuit(state, firstLoop);
    finishAllWorks(state);
    const railway = state.railways[homeIslandId];
    for (const crossingRow of [row, row + 3]) {
      expect(railway?.track[`16,${crossingRow}`]?.hasLevelCrossing).toBe(true);
      expect(roadAt(state.roads, { column: 16, row: crossingRow })).not.toBeNull();
    }
  });

  it('cancels, with a full refund, every circuit drawn off a cancelled one', () => {
    const state = stateWithStorage();
    const before = islandStorageTotals(state, gameData, homeIslandId);
    const first = layCircuit(state, firstLoop);
    const second = layCircuit(state, sideLoop);
    expect(executeCommand(state, gameData, { kind: 'cancelWorks', worksId: first }).succeeded).toBe(true);
    expect(state.works[second]).toBeUndefined();
    expect(islandStorageTotals(state, gameData, homeIslandId)).toEqual(before);
  });
});
