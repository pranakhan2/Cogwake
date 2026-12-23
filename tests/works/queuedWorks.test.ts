// Drawing on from works still being built: a line may be carried on from
// the open end of a stretch the builders have not finished, and track may
// cross a road still being built. A line wakes once it is closed and every
// stretch of it is built; cancelling a stretch refunds it in full and leaves
// the stretch drawn on from it dormant (docs/LOOP_RAILWAY.md).

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { executeCommand, layStretchCommandFor, planDrawnStretch, roadAt, type GameState, type TileCoordinate } from '../../src/simulation';
import { islandStorageTotals } from '../../src/simulation/economy/islandStorage';
import { finishAllWorks, layLoopCommand, loopAlong, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId } from '../helpers/smallWorld';

const row = 10;
/** East along row 10, down to row 13, back west and up again. */
const firstLoop = loopAlong({ column: 4, row }, { column: 18, row }, 3);
/** The loop drawn in two stretches: out along the top and down, then on round and back to the start. */
const outward = firstLoop.slice(0, 20);
const homeward: TileCoordinate[] = [firstLoop[19], ...firstLoop.slice(20), firstLoop[0]].filter((tile): tile is TileCoordinate => tile !== undefined);

function stateWithStorage(): GameState {
  const state = createSmallWorld();
  build(state, 'depot', 2, 2, { wood: 300, stone: 300 });
  return state;
}

function layStretch(state: GameState, lineTiles: readonly TileCoordinate[]): string {
  return createdIdOf(executeCommand(state, gameData, layStretchCommandFor(planDrawnStretch(state, gameData, lineTiles))));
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
  it('carries a line on from the open end of a stretch still being built, and wakes it once both are built', () => {
    const state = stateWithStorage();
    layStretch(state, outward);
    expect(planDrawnStretch(state, gameData, homeward).outlook).toMatchObject({ kind: 'wakes', isFirstLoop: true });
    layStretch(state, homeward);
    expect(trackTileCount(state)).toBe(0);
    finishAllWorks(state);
    expect(trackTileCount(state)).toBe(firstLoop.length);
    expect(Object.keys(state.railways[homeIslandId]?.dormantTrack ?? {})).toHaveLength(0);
  });

  it('crosses a road still being built, finishing with level crossings', () => {
    const state = stateWithStorage();
    layRoad(state, straightRun({ column: 16, row: row - 4 }, { column: 16, row: row + 5 }));
    createdIdOf(executeCommand(state, gameData, layLoopCommand(state, firstLoop)));
    finishAllWorks(state);
    const railway = state.railways[homeIslandId];
    for (const crossingRow of [row, row + 3]) {
      expect(railway?.track[`16,${crossingRow}`]?.hasLevelCrossing).toBe(true);
      expect(roadAt(state.roads, { column: 16, row: crossingRow })).not.toBeNull();
    }
  });

  it('looks ahead at the crossings of a road being built without marking them on the track', () => {
    const state = stateWithStorage();
    createdIdOf(executeCommand(state, gameData, layLoopCommand(state, firstLoop)));
    finishAllWorks(state);
    layRoad(state, straightRun({ column: 11, row: row - 3 }, { column: 11, row: row + 2 }));
    const before = structuredClone(state);
    const besideTheCrossing = straightRun({ column: 11, row: row + 1 }, { column: 11, row: row + 2 });
    planDrawnStretch(state, gameData, besideTheCrossing);
    planDrawnStretch(state, gameData, besideTheCrossing);
    expect(state).toEqual(before);
    finishAllWorks(state);
    expect(state.railways[homeIslandId]?.track[`11,${row}`]?.hasLevelCrossing).toBe(true);
  });

  it('refunds a cancelled stretch in full and leaves the stretch drawn on from it to be built, dormant', () => {
    const state = stateWithStorage();
    const before = islandStorageTotals(state, gameData, homeIslandId);
    const first = layStretch(state, outward);
    const afterFirst = islandStorageTotals(state, gameData, homeIslandId);
    const second = layStretch(state, homeward);
    const secondCost = Object.fromEntries(Object.entries(afterFirst).map(([resource, amount]) => [resource, amount - (islandStorageTotals(state, gameData, homeIslandId)[resource as keyof typeof afterFirst] ?? 0)]));
    expect(executeCommand(state, gameData, { kind: 'cancelWorks', worksId: first }).succeeded).toBe(true);
    expect(state.works[second]).toBeDefined();
    const now = islandStorageTotals(state, gameData, homeIslandId);
    for (const [resource, amount] of Object.entries(before)) {
      expect(now[resource as keyof typeof now]).toBe(amount - (secondCost[resource] ?? 0));
    }
    finishAllWorks(state);
    expect(trackTileCount(state)).toBe(0);
    expect(Object.keys(state.railways[homeIslandId]?.dormantTrack ?? {})).toHaveLength(homeward.length - 2);
  });
});
