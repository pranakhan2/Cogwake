// The transport commands as the interface gives them: circuits of track,
// stations, trains, wagons and roads. Each pays from the island's storage or
// refuses with a reason; track, stations and roads go up as works, built
// piece by piece, and a cancelled works refunds what is not yet built.
// Taking anything up refunds it in full.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import {
  executeCommand,
  islandStorageTotals,
  loopTrainCost,
  planDrawnStretch,
  previewTrackRemovalAt,
  type GameState,
  type Refusal,
  type TileCoordinate,
} from '../../src/simulation';
import { addAmounts } from '../../src/simulation/economy/resourceAmounts';
import { Simulation } from '../../src/simulation/Simulation';
import { finishAllWorks, layLoopCommand, lineToDraw, loopAlong, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId } from '../helpers/smallWorld';

const plenty = { wood: 300, stone: 300 };
const row = 10;
/** The first loop: east along row 10, down to row 13, back west and up again. */
const loopTiles = loopAlong({ column: 4, row }, { column: 30, row }, 3);
/** A side loop off the south side (which runs west): out south at column 20 and back in at column 14. */
const sideLoopTiles: TileCoordinate[] = [
  ...straightRun({ column: 20, row: 13 }, { column: 20, row: 16 }),
  ...straightRun({ column: 19, row: 16 }, { column: 14, row: 16 }),
  ...straightRun({ column: 14, row: 15 }, { column: 14, row: 13 }),
];

function worldWithDepot(storage = plenty): GameState {
  const state = createSmallWorld();
  build(state, 'depot', 2, 2, { ...storage });
  return state;
}

function stock(state: GameState) {
  return islandStorageTotals(state, gameData, homeIslandId);
}

function submit(state: GameState, command: Parameters<typeof executeCommand>[2]) {
  return executeCommand(state, gameData, command);
}

function layLoopAlong(state: GameState, tiles: readonly TileCoordinate[]) {
  return submit(state, layLoopCommand(state, tiles));
}

function refusalOf(result: ReturnType<typeof submit>): Refusal['reason'] | null {
  return result.succeeded ? null : result.refusal.reason;
}

/** The stock less what was spent. */
function less(stockBefore: Record<string, number | undefined>, spent: Record<string, number | undefined>): Record<string, number> {
  return Object.fromEntries(Object.entries(stockBefore).map(([resource, amount]) => [resource, (amount ?? 0) - (spent[resource] ?? 0)]));
}

function trackTileCount(state: GameState): number {
  return Object.keys(state.railways[homeIslandId]?.track ?? {}).length;
}

/** The first loop finished, with stations on its north side; it brings the free first train. */
function railwayReady(): GameState {
  const state = worldWithDepot();
  expect(layLoopAlong(state, loopTiles).succeeded).toBe(true);
  finishAllWorks(state);
  for (const column of [8, 24]) {
    expect(submit(state, { kind: 'placeStation', tile: { column, row } }).succeeded).toBe(true);
  }
  finishAllWorks(state);
  return state;
}

describe('laying and removing track', () => {
  it('pays for the whole stretch, reserves its tiles and builds it as works', () => {
    const state = worldWithDepot();
    const before = stock(state);
    const plan = planDrawnStretch(state, gameData, lineToDraw(state, loopTiles));
    expect(plan.outlook).toMatchObject({ kind: 'wakes', isFirstLoop: true });
    expect(layLoopAlong(state, loopTiles).succeeded).toBe(true);
    expect(stock(state)).toEqual(less(before, plan.cost));
    const works = Object.values(state.works);
    expect(works).toHaveLength(1);
    expect(works[0]?.kind).toBe('track');
    expect(trackTileCount(state)).toBe(0);
    expect(submit(state, { kind: 'placeBuilding', buildingKind: 'cottage', tile: { column: 12, row } })).toMatchObject({ succeeded: false });
  });

  it('wakes the loop, whole, only when the builders finish it', () => {
    const state = worldWithDepot();
    build(state, 'cottage', 6, 6);
    layLoopAlong(state, loopTiles);
    const simulation = new Simulation(state);
    // One second at a time: a single advance runs at most maximumTicksPerAdvance ticks.
    for (let second = 0; second < gameData.railway.track.buildSecondsPerTile * 6; second += 1) {
      simulation.advance(1);
    }
    const dormant = Object.values(state.railways[homeIslandId]?.dormantTrack ?? {});
    expect(dormant.filter((trackTile) => trackTile.stretchId === null).length).toBeGreaterThan(0);
    expect(trackTileCount(state)).toBe(0);
    finishAllWorks(state);
    expect(trackTileCount(state)).toBe(loopTiles.length);
  });

  it('sends the island its first train free once the first loop is finished', () => {
    const state = railwayReady();
    expect(Object.keys(state.railways[homeIslandId]?.trains ?? {})).toHaveLength(1);
  });

  it('lays a side loop from track back to track', () => {
    const state = railwayReady();
    const plan = planDrawnStretch(state, gameData, sideLoopTiles);
    expect(plan.outlook).toMatchObject({ kind: 'wakes', isFirstLoop: false });
    expect(plan.refusals).toEqual([]);
    expect(layLoopAlong(state, sideLoopTiles).succeeded).toBe(true);
    finishAllWorks(state);
    expect(trackTileCount(state)).toBe(loopTiles.length + plan.newTiles.length);
  });

  it('refunds what is not yet built when the works are cancelled', () => {
    const state = worldWithDepot();
    const before = stock(state);
    const result = layLoopAlong(state, loopTiles);
    const worksId = result.succeeded ? result.createdId : null;
    expect(submit(state, { kind: 'cancelWorks', worksId: worksId ?? '' }).succeeded).toBe(true);
    expect(stock(state)).toEqual(before);
    expect(state.works).toEqual({});
  });

  it('refuses track the island cannot pay for, saying what is missing', () => {
    const state = worldWithDepot({ wood: 1, stone: 0 });
    expect(refusalOf(layLoopAlong(state, loopTiles))).toBe('cannotAfford');
  });

  it('takes up a stretch of a side loop and gives back everything it cost', () => {
    const state = railwayReady();
    layLoopAlong(state, sideLoopTiles);
    finishAllWorks(state);
    const before = stock(state);
    const tracksBefore = trackTileCount(state);
    const tile = { column: 17, row: 16 };
    const preview = previewTrackRemovalAt(state, gameData, tile);
    expect(preview?.removesEverything).toBe(false);
    expect(submit(state, { kind: 'removeTrack', tile }).succeeded).toBe(true);
    expect(stock(state)).toEqual(addAmounts(before, preview?.refund ?? {}));
    expect(trackTileCount(state)).toBeLessThan(tracksBefore);
  });

  it('refuses to take up track where there is none', () => {
    const state = railwayReady();
    expect(refusalOf(submit(state, { kind: 'removeTrack', tile: { column: 15, row: 5 } }))).toBe('noTrackHere');
  });
});

describe('stations', () => {
  it('builds a station as works on the track and refunds it in full when removed', () => {
    const state = railwayReady();
    const stations = Object.values(state.railways[homeIslandId]?.stations ?? {});
    expect(stations).toHaveLength(2);
    const before = stock(state);
    const [first] = stations;
    expect(submit(state, { kind: 'removeStation', stationId: first?.id ?? '' }).succeeded).toBe(true);
    expect(stock(state)).toEqual(addAmounts(before, gameData.railway.track.stationCost));
  });

  it('refuses a station off the track', () => {
    const state = railwayReady();
    expect(refusalOf(submit(state, { kind: 'placeStation', tile: { column: 8, row: row + 5 } }))).toBe('stationNotPlaceable');
  });
});

describe('trains', () => {
  function boughtTrainId(result: ReturnType<typeof submit>): string {
    if (!result.succeeded || result.createdId === null) {
      throw new Error('no train bought');
    }
    return result.createdId;
  }

  it('buys a train from island storage and refunds it when taken off', () => {
    const state = railwayReady();
    const before = stock(state);
    const trainId = boughtTrainId(submit(state, { kind: 'buyTrain', islandId: homeIslandId, wagons: ['goodsWagon'], nearTile: { column: 10, row } }));
    expect(stock(state)).toEqual(less(before, loopTrainCost(['goodsWagon'], gameData.railway)));
    expect(submit(state, { kind: 'removeTrain', trainId }).succeeded).toBe(true);
    expect(stock(state)).toEqual(before);
  });

  it('refuses a train on an island with no track', () => {
    const state = worldWithDepot();
    expect(submit(state, { kind: 'buyTrain', islandId: homeIslandId, wagons: [], nearTile: null }).succeeded).toBe(false);
  });

  it('changes the wagons, paying for the extra ones', () => {
    const state = railwayReady();
    const trainId = boughtTrainId(submit(state, { kind: 'buyTrain', islandId: homeIslandId, wagons: ['goodsWagon'], nearTile: { column: 10, row } }));
    const before = stock(state);
    expect(submit(state, { kind: 'setTrainWagons', trainId, wagons: ['goodsWagon', 'passengerCarriage'] }).succeeded).toBe(true);
    expect(state.railways[homeIslandId]?.trains[trainId]?.wagons).toEqual(['goodsWagon', 'passengerCarriage']);
    expect(stock(state)).toEqual(less(before, gameData.railway.track.wagons.passengerCarriage.cost));
  });

  it('fits a steel locomotive once, for steel, and gives the steel back with the train', () => {
    const state = railwayReady();
    const trainId = boughtTrainId(submit(state, { kind: 'buyTrain', islandId: homeIslandId, wagons: ['goodsWagon'], nearTile: { column: 10, row } }));
    expect(refusalOf(submit(state, { kind: 'fitSteelLocomotive', trainId }))).toBe('cannotAfford');
    const depot = Object.values(state.buildings)[0];
    if (depot !== undefined) {
      depot.storage.steel = 25;
    }
    expect(submit(state, { kind: 'fitSteelLocomotive', trainId }).succeeded).toBe(true);
    expect(stock(state).steel).toBe(25 - (gameData.railway.track.trains.steelLocomotive.extraCost.steel ?? 0));
    expect(refusalOf(submit(state, { kind: 'fitSteelLocomotive', trainId }))).toBe('alreadyASteelLocomotive');
    expect(submit(state, { kind: 'removeTrain', trainId }).succeeded).toBe(true);
    expect(stock(state).steel).toBe(25);
  });
});

describe('roads', () => {
  const roadTiles: TileCoordinate[] = straightRun({ column: 3, row: 4 }, { column: 3, row: 9 });

  it('lays a road as works and refunds it in full when taken up', () => {
    const state = worldWithDepot();
    const before = stock(state);
    expect(submit(state, { kind: 'layRoad', drawnTiles: roadTiles }).succeeded).toBe(true);
    expect(Object.values(state.works)[0]?.kind).toBe('road');
    finishAllWorks(state);
    expect(Object.keys(state.roads.tilesByKey)).toHaveLength(roadTiles.length);
    expect(submit(state, { kind: 'removeRoad', drawnTiles: roadTiles }).succeeded).toBe(true);
    expect(Object.keys(state.roads.tilesByKey)).toHaveLength(0);
    expect(stock(state)).toEqual(before);
  });

  it('refuses to take up a road that is not there', () => {
    const state = worldWithDepot();
    expect(refusalOf(submit(state, { kind: 'removeRoad', drawnTiles: roadTiles }))).toBe('noRoadHere');
  });
});
