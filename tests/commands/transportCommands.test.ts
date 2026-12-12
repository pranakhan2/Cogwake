// The transport commands as the interface gives them: track, stations,
// trains, wagons, overrides, loop direction and roads. Each pays from the
// island's storage or refuses with a reason; track, stations and roads go up
// as works, built piece by piece, and a cancelled works refunds what is not
// yet built.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { executeCommand, type GameState, islandStorageTotals, type Refusal, type TileCoordinate } from '../../src/simulation';
import { addAmounts } from '../../src/simulation/economy/resourceAmounts';
import { Simulation } from '../../src/simulation/Simulation';
import { finishAllWorks, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId } from '../helpers/smallWorld';

const plenty = { wood: 200, stone: 200 };
const row = 10;
const lineTiles = straightRun({ column: 4, row }, { column: 30, row });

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

function refusalOf(result: ReturnType<typeof submit>): Refusal['reason'] | null {
  return result.succeeded ? null : result.refusal.reason;
}

/** The stock less what was spent. */
function less(stockBefore: Record<string, number | undefined>, spent: Record<string, number | undefined>): Record<string, number> {
  return Object.fromEntries(Object.entries(stockBefore).map(([resource, amount]) => [resource, (amount ?? 0) - (spent[resource] ?? 0)]));
}

function trackCostOf(tiles: number) {
  return Object.fromEntries(Object.entries(gameData.railway.trackCostPerTile).map(([resource, perTile]) => [resource, (perTile ?? 0) * tiles]));
}

/** Finished track along the line with stations at both ends of the middle, ready for trains. */
function railwayReady(): GameState {
  const state = worldWithDepot();
  expect(submit(state, { kind: 'layTrack', drawnTiles: lineTiles }).succeeded).toBe(true);
  finishAllWorks(state);
  for (const column of [8, 24]) {
    expect(submit(state, { kind: 'placeStation', tile: { column, row } }).succeeded).toBe(true);
  }
  finishAllWorks(state);
  return state;
}

function onlyTrainId(state: GameState): string {
  const train = Object.values(state.railways[homeIslandId]?.trains ?? {})[0];
  if (train === undefined) {
    throw new Error('no train');
  }
  return train.id;
}

describe('laying and removing track', () => {
  it('pays for the whole drag, reserves its tiles and builds it as works', () => {
    const state = worldWithDepot();
    const before = stock(state);
    const result = submit(state, { kind: 'layTrack', drawnTiles: lineTiles });
    expect(result.succeeded).toBe(true);
    expect(stock(state)).toEqual(less(before, trackCostOf(lineTiles.length)));
    const works = Object.values(state.works);
    expect(works).toHaveLength(1);
    expect(works[0]?.kind).toBe('track');
    expect(state.railways[homeIslandId]?.mainLine.tiles.length ?? 0).toBe(0);
    expect(submit(state, { kind: 'placeBuilding', buildingKind: 'cottage', tile: { column: 12, row } })).toMatchObject({ succeeded: false });
  });

  it('adds track to the railway a piece at a time as the builders work', () => {
    const state = worldWithDepot();
    build(state, 'cottage', 6, 6);
    submit(state, { kind: 'layTrack', drawnTiles: lineTiles });
    const simulation = new Simulation(state);
    // One second at a time: a single advance runs at most maximumTicksPerAdvance ticks.
    for (let second = 0; second < gameData.railway.buildSecondsPerTile * 6; second += 1) {
      simulation.advance(1);
    }
    const built = state.railways[homeIslandId]?.mainLine.tiles.length ?? 0;
    expect(built).toBeGreaterThan(0);
    expect(built).toBeLessThan(lineTiles.length);
  });

  it('refunds what is not yet built when the works are cancelled', () => {
    const state = worldWithDepot();
    const before = stock(state);
    const result = submit(state, { kind: 'layTrack', drawnTiles: lineTiles });
    const worksId = result.succeeded ? result.createdId : null;
    expect(submit(state, { kind: 'cancelWorks', worksId: worksId ?? '' }).succeeded).toBe(true);
    expect(stock(state)).toEqual(before);
    expect(state.works).toEqual({});
  });

  it('refuses track the island cannot pay for, saying what is missing', () => {
    const state = worldWithDepot({ wood: 1, stone: 0 });
    expect(refusalOf(submit(state, { kind: 'layTrack', drawnTiles: lineTiles }))).toBe('cannotAfford');
  });

  it('gives back the refund share of the track taken up', () => {
    const state = railwayReady();
    const before = stock(state);
    const stretch = straightRun({ column: 27, row }, { column: 30, row });
    expect(submit(state, { kind: 'removeTrack', drawnTiles: stretch }).succeeded).toBe(true);
    const refund = Object.fromEntries(
      Object.entries(trackCostOf(stretch.length)).map(([resource, amount]) => [resource, Math.floor(amount * gameData.railway.trackRefundFraction + 1e-9)]),
    );
    expect(stock(state)).toEqual(addAmounts(before, refund));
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
    expect(stock(state)).toEqual(addAmounts(before, gameData.railway.stationCost));
  });

  it('refuses a station off the track', () => {
    const state = railwayReady();
    expect(refusalOf(submit(state, { kind: 'placeStation', tile: { column: 8, row: row + 3 } }))).toBe('stationNotPlaceable');
  });
});

describe('trains', () => {
  it('buys a train from island storage and refunds it when taken off', () => {
    const state = railwayReady();
    const before = stock(state);
    const bought = submit(state, { kind: 'buyTrain', islandId: homeIslandId, wagons: ['goodsWagon'], nearTile: { column: 10, row } });
    expect(bought.succeeded).toBe(true);
    const spent = addAmounts(gameData.railway.trains.locomotiveCost, gameData.railway.wagons.goodsWagon.cost);
    expect(stock(state)).toEqual(less(before, spent));
    expect(submit(state, { kind: 'removeTrain', trainId: onlyTrainId(state) }).succeeded).toBe(true);
    expect(stock(state)).toEqual(before);
  });

  it('refuses a train on an island with no track', () => {
    const state = worldWithDepot();
    expect(submit(state, { kind: 'buyTrain', islandId: homeIslandId, wagons: [], nearTile: null }).succeeded).toBe(false);
  });

  it('changes the wagons, paying for the extra ones', () => {
    const state = railwayReady();
    submit(state, { kind: 'buyTrain', islandId: homeIslandId, wagons: ['goodsWagon'], nearTile: { column: 10, row } });
    const before = stock(state);
    expect(submit(state, { kind: 'setTrainWagons', trainId: onlyTrainId(state), wagons: ['goodsWagon', 'passengerCarriage'] }).succeeded).toBe(true);
    expect(state.railways[homeIslandId]?.trains[onlyTrainId(state)]?.wagons).toEqual(['goodsWagon', 'passengerCarriage']);
    const carriageCost = gameData.railway.wagons.passengerCarriage.cost;
    expect(stock(state)).toEqual(less(before, carriageCost));
  });

  it('keeps only overrides for stations that exist', () => {
    const state = railwayReady();
    submit(state, { kind: 'buyTrain', islandId: homeIslandId, wagons: ['goodsWagon'], nearTile: { column: 10, row } });
    const [station] = Object.values(state.railways[homeIslandId]?.stations ?? {});
    const trainId = onlyTrainId(state);
    const overrides = { skippedStationIds: [station?.id ?? '', 'no-such-station'], servesBranches: false, service: 'freightOnly' as const, stationCargoOrders: {} };
    expect(submit(state, { kind: 'setTrainOverrides', trainId, overrides }).succeeded).toBe(true);
    expect(state.railways[homeIslandId]?.trains[trainId]?.overrides.skippedStationIds).toEqual([station?.id]);
  });

  it('refuses to set the direction of a line that is not a loop', () => {
    const state = railwayReady();
    expect(refusalOf(submit(state, { kind: 'setLoopDirection', islandId: homeIslandId, circulation: 'clockwise' }))).toBe('notALoop');
  });
});

describe('roads', () => {
  const roadTiles: TileCoordinate[] = straightRun({ column: 3, row: 4 }, { column: 3, row: 9 });

  it('lays a road as works and refunds part of it when taken up', () => {
    const state = worldWithDepot();
    const before = stock(state);
    expect(submit(state, { kind: 'layRoad', drawnTiles: roadTiles }).succeeded).toBe(true);
    expect(Object.values(state.works)[0]?.kind).toBe('road');
    finishAllWorks(state);
    expect(Object.keys(state.roads.tilesByKey)).toHaveLength(roadTiles.length);
    const spent = stock(state);
    expect(submit(state, { kind: 'removeRoad', drawnTiles: roadTiles }).succeeded).toBe(true);
    expect(Object.keys(state.roads.tilesByKey)).toHaveLength(0);
    const refunded = stock(state);
    expect((refunded.stone ?? 0) + (refunded.wood ?? 0)).toBeGreaterThanOrEqual((spent.stone ?? 0) + (spent.wood ?? 0));
    expect((refunded.stone ?? 0) + (refunded.wood ?? 0)).toBeLessThanOrEqual((before.stone ?? 0) + (before.wood ?? 0));
  });

  it('refuses to take up a road that is not there', () => {
    const state = worldWithDepot();
    expect(refusalOf(submit(state, { kind: 'removeRoad', drawnTiles: roadTiles }))).toBe('noRoadHere');
  });
});
